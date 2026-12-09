import { createHash } from 'node:crypto';
import path from 'node:path';
import { inferGrouping, normalizePath } from './infer.mjs';
import { createQueue, readJson, writeAtomic } from './storage.mjs';

export function passId(folder) {
  return createHash('sha1').update(normalizePath(folder).toLowerCase()).digest('hex').slice(0, 12);
}

export function createRegistry(dataDir) {
  const file = path.join(dataDir, 'registry.json');
  const read = () => readJson(file, { passes: [] });
  const enqueue = createQueue();

  return {
    async list() { return (await read()).passes; },
    async get(id) { return (await read()).passes.find(pass => pass.id === id); },
    register(folder, roots, overrides = {}, now = new Date()) {
      return enqueue(async () => {
        const registry = await read();
        const absolute = normalizePath(folder);
        const id = passId(absolute);
        const existing = registry.passes.find(pass => pass.id === id);
        const timestamp = now.toISOString();
        const pass = {
          id,
          path: absolute,
          ...inferGrouping(absolute, roots),
          ...overrides,
          registeredAt: existing?.registeredAt ?? timestamp,
          lastShownAt: timestamp,
        };

        if (existing) Object.assign(existing, pass);
        else registry.passes.push(pass);
        await writeAtomic(file, JSON.stringify(registry, null, 2) + '\n');
        return pass;
      });
    },
  };
}
