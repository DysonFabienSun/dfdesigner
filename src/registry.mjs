import { createHash } from 'node:crypto';
import path from 'node:path';
import { inferGrouping, normalizePath } from './infer.mjs';
import { createQueue, readJson, writeAtomic } from './storage.mjs';

export function passId(folder) {
  return createHash('sha1').update(normalizePath(folder).toLowerCase()).digest('hex').slice(0, 12);
}

function storedPass({ project, subject, title, overrides = {}, ...pass }) {
  return { ...pass, overrides };
}

function resolvePasses(passes, roots) {
  const inferredProjects = new Map();
  const entries = passes.map(entry => {
    const { overrides, ...pass } = storedPass(entry);
    const grouping = inferGrouping(pass.path, roots);
    const key = grouping.project.toLowerCase();
    const first = inferredProjects.get(key);
    if (first) first.hasPeer = true;
    else inferredProjects.set(key, { id: pass.id, project: grouping.project });
    return { ...pass, ...grouping, ...overrides };
  });

  for (const pass of entries) {
    const match = inferredProjects.get(pass.project.toLowerCase());
    if (match && (match.id !== pass.id || match.hasPeer)) pass.project = match.project;
  }
  return entries;
}

export function createRegistry(dataDir) {
  const file = path.join(dataDir, 'registry.json');
  const read = () => readJson(file, { passes: [] });
  const enqueue = createQueue();

  const list = async roots => resolvePasses((await read()).passes, roots);

  return {
    list,
    async get(id, roots) { return (await list(roots)).find(pass => pass.id === id); },
    register(folder, roots, overrides = {}, now = new Date()) {
      return enqueue(async () => {
        const registry = await read();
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

        if (existing) Object.assign(existing, pass);
        else registry.passes.push(pass);
        await writeAtomic(file, JSON.stringify(registry, null, 2) + '\n');
        return resolvePasses(registry.passes, roots).find(entry => entry.id === id);
      });
    },
  };
}
