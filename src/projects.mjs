import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createQueue, readJson, writeAtomic } from './storage.mjs';
import { APPS } from './ui/names.js';

const builtIns = Object.entries(APPS);
const builtInKeys = new Map(builtIns.flatMap(([key, app]) => [[key, key], [app.name.toLowerCase(), key]]));
const appKey = name => builtInKeys.get(name) ?? name;
const isHex = value => typeof value === 'string' && /^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(value);
const isLabel = value => typeof value === 'string' && value.trim() !== '' && !/[\x00-\x1f\x7f\u2028\u2029]/u.test(value);
const readProjects = file => readJson(file, { projects: {} });
// Hex values of the built-in app tokens, so listings show real colours.
const tokenHex = new Map([...readFileSync(new URL('./ui/tokens.css', import.meta.url), 'utf8')
  .matchAll(/--dfs-app-([\w-]+)-(main|dark):\s*(#[\da-f]{3,6})/gi)].map(([, key, kind, hex]) => [`${key}-${kind}`, hex]));

export function projectError(change) {
  if (!isLabel(change?.name)) return 'Expected a project name.';
  const { clear, color, ground, aliases } = change;
  if (clear === true) {
    return Object.keys(change).some(key => key !== 'clear' && key !== 'name')
      ? '--clear cannot be combined with other flags.' : '';
  }
  if (clear !== undefined) return 'Expected --clear to be enabled.';
  if (color === undefined) return 'Expected --color or --clear.';
  if (!isHex(color) || (ground !== undefined && !isHex(ground))) return 'Expected a colour like #E0A040.';
  if (aliases !== undefined && (!Array.isArray(aliases) || !aliases.every(isLabel))) return 'Expected folder aliases.';
  return '';
}

function effectiveApps(projects) {
  return Object.fromEntries([...builtIns, ...Object.entries(projects).map(([name, project]) => [appKey(name), project])]);
}

export async function readApps(dataDir) {
  const { projects } = await readProjects(path.join(dataDir, 'projects.json'));
  return effectiveApps(projects);
}

export function projectColours(key, app) {
  if (!app) return { colour: '', ground: '' };
  return {
    colour: app.color ?? `var(--dfs-app-${key}-main)`,
    ground: app.ground ?? (app.color
      ? `color-mix(in srgb, ${app.color} 22%, var(--dfs-night-c0))`
      : `var(--dfs-app-${key}-dark)`),
  };
}

function listEntry(key, app) {
  if (app.color) return { name: app.name, color: app.color, ground: app.ground ?? 'auto', aliases: app.aliases ?? [], source: 'set' };
  const { colour, ground } = projectColours(key, app);
  return { name: app.name, color: tokenHex.get(`${key}-main`) ?? colour, ground: tokenHex.get(`${key}-dark`) ?? ground,
    aliases: app.aliases ?? [], source: 'built-in' };
}

export function createProjects(dataDir) {
  const file = path.join(dataDir, 'projects.json');
  const enqueue = createQueue();
  return {
    async list() {
      const apps = await readApps(dataDir);
      return Object.entries(apps).map(([key, app]) => listEntry(key, app));
    },
    set(change) {
      const error = projectError(change);
      if (error) return Promise.resolve({ error });
      return enqueue(async () => {
        const { projects } = await readProjects(file);
        const name = change.name.trim();
        const key = appKey(name.toLowerCase());
        const stored = new Map(Object.entries(projects));
        let previous;
        for (const [entry, project] of stored) {
          if (appKey(entry) === key) {
            previous = project;
            stored.delete(entry);
          }
        }
        let project = Object.hasOwn(APPS, key) ? APPS[key] : null;
        if (!change.clear) {
          // Without --alias, keep the stored aliases, else the built-in ones.
          const { color, ground, aliases = previous?.aliases ?? APPS[key]?.aliases ?? [] } = change;
          project = { name, color, ground, aliases: aliases.map(alias => alias.trim()) };
          stored.set(name.toLowerCase(), project);
        }
        if (!change.clear || previous) {
          await writeAtomic(file, JSON.stringify({ projects: Object.fromEntries(stored) }, null, 2) + '\n');
        }
        return { project: project && listEntry(key, project) };
      });
    },
  };
}
