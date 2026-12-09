import path from 'node:path';
import { createQueue, readJson, writeAtomic } from './storage.mjs';

const fields = ['starred', 'hidden', 'expanded', 'collapsed'];

export function createState(dataDir) {
  const file = path.join(dataDir, 'state.json');
  const read = () => readJson(file, { starred: [], hidden: [], expanded: [], collapsed: [] });
  const enqueue = createQueue();

  return {
    read,
    set(field, key, enabled) {
      return enqueue(async () => {
        const state = await read();
        if (!fields.includes(field) || typeof key !== 'string' || typeof enabled !== 'boolean') return null;
        const keys = new Set(state[field]);
        if (enabled) keys.add(key);
        else keys.delete(key);
        state[field] = [...keys];
        await writeAtomic(file, JSON.stringify(state, null, 2) + '\n');
        return state;
      });
    },
  };
}
