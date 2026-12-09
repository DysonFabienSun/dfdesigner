import { stat } from 'node:fs/promises';
import path from 'node:path';
import { createQueue, readJson, writeAtomic } from './storage.mjs';

// Earliest known moment the file existed: creation time unless it was modified earlier (e.g. copied).
export function generatedAt(info) {
  return new Date(Math.min(info.birthtimeMs || Infinity, info.mtimeMs)).toISOString();
}

export function createItemTimes(dataDir) {
  const file = path.join(dataDir, 'items.json');
  const read = () => readJson(file, { items: {} });
  const enqueue = createQueue();

  return {
    // Returns { [file name]: firstSeenAt } for the given items, storing any not yet recorded.
    // A stored time never changes, even when the file is rewritten later.
    record(passId, folder, names) {
      return enqueue(async () => {
        const store = await read();
        const times = {};
        let changed = false;
        for (const name of names) {
          const key = passId + '/' + name.toLowerCase();
          if (!store.items[key]) {
            const info = await stat(path.join(folder, name)).catch(() => null);
            if (!info) continue;
            store.items[key] = generatedAt(info);
            changed = true;
          }
          times[name] = store.items[key];
        }
        if (changed) await writeAtomic(file, JSON.stringify(store, null, 2) + '\n');
        return times;
      });
    },
  };
}
