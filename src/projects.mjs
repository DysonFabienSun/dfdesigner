import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { mkdir, open, readdir, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { createQueue, readJson, writeAtomic } from './storage.mjs';
import { APPS } from './ui/names.js';

const builtIns = Object.entries(APPS);
const builtInKeys = new Map(builtIns.flatMap(([key, app]) => [[key, key], [app.name.toLowerCase(), key]]));
const appKey = name => builtInKeys.get(name) ?? name;
const isHex = value => typeof value === 'string' && /^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(value);
const isLabel = value => typeof value === 'string' && value.trim() !== '' && !/[\x00-\x1f\x7f\u2028\u2029]/u.test(value);
const readProjects = file => readJson(file, { projects: {} });
const iconLimit = 1024 * 1024;
const pngSignature = Buffer.from('89504e470d0a1a0a', 'hex');
const iconError = 'Expected a PNG file up to 1 MB.';
export const iconFilename = /^[a-f0-9]{16}\.png$/;
// Hex values of the built-in app tokens, so listings show real colours.
const tokenHex = new Map([...readFileSync(new URL('./ui/tokens.css', import.meta.url), 'utf8')
  .matchAll(/--dfs-app-([\w-]+)-(main|dark):\s*(#[\da-f]{3,6})/gi)].map(([, key, kind, hex]) => [`${key}-${kind}`, hex]));

export function projectError(change) {
  if (!isLabel(change?.name)) return 'Expected a project name.';
  const { clear, color, ground, aliases, icon, noIcon } = change;
  if (clear === true) {
    return Object.keys(change).some(key => key !== 'clear' && key !== 'name')
      ? '--clear cannot be combined with other flags.' : '';
  }
  if (clear !== undefined) return 'Expected --clear to be enabled.';
  if (ground !== undefined && color === undefined) return 'Expected --color with --ground.';
  if (icon !== undefined && noIcon === true) return '--icon cannot be combined with --no-icon.';
  if (icon !== undefined && (typeof icon !== 'string' || !path.isAbsolute(icon))) return iconError;
  if (noIcon !== undefined && noIcon !== true) return 'Expected --no-icon to be enabled.';
  if ([color, icon, noIcon, aliases].every(value => value === undefined)) {
    return 'Expected --color, --icon, --no-icon, --alias or --clear.';
  }
  if ((color !== undefined && !isHex(color)) || (ground !== undefined && !isHex(ground))) return 'Expected a colour like #E0A040.';
  if (aliases !== undefined && (!Array.isArray(aliases) || !aliases.every(isLabel))) return 'Expected folder aliases.';
  return '';
}

function effectiveApps(projects) {
  return Object.fromEntries([...builtIns, ...Object.entries(projects).map(([name, project]) => [appKey(name), project])]);
}

export function projectMatch(apps, name) {
  const label = name.toLowerCase();
  const entries = Object.entries(apps).filter(([, app]) => !app.mergedInto);
  return entries.find(([, app]) => app.name.toLowerCase() === label)
    ?? entries.find(([key, app]) => key === label || app.formerNames?.some(former => former.toLowerCase() === label));
}

export function validProjectName(name) {
  return typeof name === 'string' && name.trim().length >= 1 && name.trim().length <= 80 &&
    !/[\p{Cc}\u2028\u2029]/u.test(name);
}

export async function readApps(dataDir) {
  const { projects } = await readProjects(path.join(dataDir, 'projects.json'));
  return effectiveApps(projects);
}

export function projectColours(key, app) {
  if (!app?.color && !Object.hasOwn(APPS, key)) return { colour: '', ground: '' };
  return {
    colour: app.color ?? `var(--dfs-app-${key}-main)`,
    ground: app.ground ?? (app.color
      ? `color-mix(in srgb, ${app.color} 22%, var(--dfs-night-c0))`
      : `var(--dfs-app-${key}-dark)`),
  };
}

export function projectIcon(app) {
  return iconFilename.test(app?.icon) ? '/project-icons/' + app.icon : '';
}

function listEntry(key, app, iconDir) {
  const { colour, ground } = projectColours(key, app);
  return {
    name: app.name,
    color: app.color ?? tokenHex.get(key + '-main') ?? colour,
    ground: app.color ? app.ground ?? 'auto' : tokenHex.get(key + '-dark') ?? ground,
    aliases: app.aliases ?? [],
    source: app.color ? 'set' : 'built-in',
    icon: projectIcon(app) ? path.join(iconDir, app.icon) : null,
  };
}

async function readIcon(source) {
  try {
    const file = await open(source, 'r');
    try {
      const info = await file.stat();
      if (!info.isFile() || info.size > iconLimit) return;
      const chunks = [];
      for await (const chunk of file.createReadStream({ end: iconLimit, autoClose: false })) chunks.push(chunk);
      const bytes = Buffer.concat(chunks);
      if (bytes.length <= iconLimit && bytes.subarray(0, pngSignature.length).equals(pngSignature)) return bytes;
    } finally {
      await file.close();
    }
  } catch {
    return undefined;
  }
}

async function removeUnusedIcons(iconDir, projects) {
  const referenced = new Set([...projects.values()].map(project => project.icon));
  const entries = await readdir(iconDir, { withFileTypes: true }).catch(error => {
    if (error.code !== 'ENOENT') throw error;
    return [];
  });
  for (const entry of entries) {
    if (entry.isFile() && !referenced.has(entry.name)) await rm(path.join(iconDir, entry.name), { force: true });
  }
}

export function createProjects(dataDir) {
  const file = path.join(dataDir, 'projects.json');
  const iconDir = path.join(dataDir, 'project-icons');
  const enqueue = createQueue();
  return {
    async list() {
      const apps = await readApps(dataDir);
      return Object.entries(apps).filter(([, app]) => !app.mergedInto).map(([key, app]) => listEntry(key, app, iconDir));
    },
    rename(name, nextName) {
      if (!validProjectName(name) || !validProjectName(nextName)) return Promise.resolve({ error: 'Expected a name from 1 to 80 characters without control characters.' });
      return enqueue(async () => {
        const { projects } = await readProjects(file);
        const apps = effectiveApps(projects);
        const [sourceKey, source] = projectMatch(apps, name.trim()) ?? [name.trim().toLowerCase(), { name: name.trim(), aliases: [] }];
        const next = nextName.trim();
        const target = Object.entries(apps).find(([, app]) => !app.mergedInto && app.name.toLowerCase() === next.toLowerCase());
        const [targetKey, destination] = target && target[0] !== sourceKey
          ? target
          : target?.[0] === sourceKey ? [sourceKey, source]
            : Object.hasOwn(APPS, sourceKey) ? [sourceKey, source]
              : [next.toLowerCase(), source];
        const plainRename = !target && targetKey !== sourceKey;
        const formerNames = [...new Set([...(destination.formerNames ?? []), ...(source.formerNames ?? []), source.name])]
          .filter(former => former.toLowerCase() !== next.toLowerCase());
        const project = { ...destination, name: targetKey === sourceKey || plainRename ? next : destination.name,
          formerNames, aliases: [...new Set([...(destination.aliases ?? []), ...(source.aliases ?? [])])] };
        projects[targetKey] = project;
        if (targetKey !== sourceKey) projects[sourceKey] = { ...source, mergedInto: targetKey };
        await writeAtomic(file, JSON.stringify({ projects }, null, 2) + '\n');
        return { project: listEntry(targetKey, project, iconDir), previousName: source.name };
      });
    },
    set(change) {
      const error = projectError(change);
      if (error) return Promise.resolve({ error });
      return enqueue(async () => {
        const { projects } = await readProjects(file);
        const match = projectMatch(effectiveApps(projects), change.name.trim());
        const name = match?.[1].name ?? change.name.trim();
        const key = match?.[0] ?? appKey(name.toLowerCase());
        const stored = new Map(Object.entries(projects));
        let previous;
        for (const [entry, project] of stored) {
          if (appKey(entry) === key) {
            previous = project;
            stored.delete(entry);
          }
        }
        const builtIn = Object.hasOwn(APPS, key) ? APPS[key] : null;
        let project = builtIn;
        if (change.clear && previous?.formerNames?.length) {
          project = { name: previous.name, formerNames: previous.formerNames, aliases: previous.aliases ?? [] };
          stored.set(key, project);
        }
        if (!change.clear) {
          const { color, ground, aliases = previous?.aliases ?? builtIn?.aliases ?? [] } = change;
          project = { name, formerNames: previous?.formerNames, color: previous?.color, ground: previous?.ground, icon: previous?.icon,
            aliases: aliases.map(alias => alias.trim()) };
          if (color !== undefined) Object.assign(project, { color, ground });
          if (change.noIcon) delete project.icon;
          if (change.icon !== undefined) {
            const bytes = await readIcon(change.icon);
            if (!bytes) return { error: iconError };
            project.icon = createHash('sha256').update(bytes).digest('hex').slice(0, 16) + '.png';
            const copy = path.join(iconDir, project.icon);
            await mkdir(iconDir, { recursive: true });
            await stat(copy).catch(async error => {
              if (error.code !== 'ENOENT') throw error;
              await writeAtomic(copy, bytes);
            });
          }
          stored.set(key, project);
        }
        if (!change.clear || previous) {
          await writeAtomic(file, JSON.stringify({ projects: Object.fromEntries(stored) }, null, 2) + '\n');
          await removeUnusedIcons(iconDir, stored);
        }
        return { project: project && listEntry(key, project, iconDir) };
      });
    },
  };
}
