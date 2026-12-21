import { createHash } from 'node:crypto';
import path from 'node:path';
import { inferGrouping, normalizePath } from './infer.mjs';
import { projectColours, projectIcon, readApps } from './projects.mjs';
import { createQueue, readJson, writeAtomic } from './storage.mjs';

export function passId(folder) {
  return createHash('sha1').update(normalizePath(folder).toLowerCase()).digest('hex').slice(0, 12);
}

function storedPass({ project, subject, title, app, colour, ground, icon, overrides = {}, ...pass }) {
  return { ...pass, overrides };
}

function resolvePasses(passes, roots, apps) {
  const projectApps = new Map(Object.entries(apps).flatMap(([key, { name }]) =>
    [[key, key], [name.toLowerCase(), key]]));
  const inferredProjects = new Map();
  const entries = passes.map(entry => {
    const { overrides, explorer, ...pass } = storedPass(entry);
    const grouping = inferGrouping(pass.path, roots, apps);
    const key = grouping.project.toLowerCase();
    const first = inferredProjects.get(key);
    if (first) first.hasPeer = true;
    else inferredProjects.set(key, { id: pass.id, project: grouping.project });
    return { pass: { ...pass, ...grouping, ...overrides }, projectOverridden: Object.hasOwn(overrides, 'project') };
  });

  return entries.map(({ pass, projectOverridden }) => {
    const key = pass.project.toLowerCase();
    const match = inferredProjects.get(key);
    if (match && (match.id !== pass.id || match.hasPeer)) pass.project = match.project;
    pass.app = projectApps.get(key) ?? (projectOverridden ? '' : pass.app);
    const app = Object.hasOwn(apps, pass.app) ? apps[pass.app] : undefined;
    return { ...pass, ...projectColours(pass.app, app), icon: projectIcon(app) };
  });
}

export function createRegistry(dataDir) {
  const file = path.join(dataDir, 'registry.json');
  const read = () => readJson(file, { passes: [] });
  const enqueue = createQueue();

  const list = async roots => {
    const [{ passes }, apps] = await Promise.all([read(), readApps(dataDir)]);
    return resolvePasses(passes, roots, apps);
  };

  return {
    list,
    async get(id, roots) { return (await list(roots)).find(pass => pass.id === id); },
    async explorer(id, item) {
      const { passes } = await read();
      const explorer = passes.find(pass => pass.id === id)?.explorer;
      return explorer?.item === item ? explorer : undefined;
    },
    register(folder, roots, overrides = {}, now = new Date(), explorer) {
      return enqueue(async () => {
        const [registry, apps] = await Promise.all([read(), readApps(dataDir)]);
        registry.passes = registry.passes.map(storedPass);
        const absolute = normalizePath(folder);
        const id = passId(absolute);
        const existing = registry.passes.find(pass => pass.id === id);
        const timestamp = now.toISOString();
        const pass = {
          id,
          path: absolute,
          overrides,
          registeredAt: existing?.registeredAt ?? timestamp,
          lastShownAt: timestamp,
        };

        if (explorer !== undefined) pass.explorer = explorer;
        if (existing) Object.assign(existing, pass);
        else registry.passes.push(pass);
        await writeAtomic(file, JSON.stringify(registry, null, 2) + '\n');
        return resolvePasses(registry.passes, roots, apps).find(entry => entry.id === id);
      });
    },
  };
}
