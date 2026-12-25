import path from 'node:path';
import { createQueue, readJson, writeAtomic } from './storage.mjs';

const languageSettings = ['system', 'en', 'zh-CN'];
const fields = ['starred', 'hidden', 'expanded', 'collapsed'];

function validName(name) {
  if (typeof name !== 'string' || /[\p{Cc}\u2028\u2029]/u.test(name)) return false;
  const length = name.trim().length;
  return length > 0 && length <= 200;
}

export function createState(dataDir) {
  const file = path.join(dataDir, 'state.json');
  const read = async () => {
    const state = {
      starred: [], hidden: [], expanded: [], collapsed: [], order: [],
      ...await readJson(file, {}),
    };
    if (state.header !== 'compact') state.header = 'expanded';
    if (!languageSettings.includes(state.language)) state.language = 'system';
    return state;
  };
  const enqueue = createQueue();
  const save = mutate => enqueue(async () => {
    const state = await read();
    mutate(state);
    await writeAtomic(file, JSON.stringify(state, null, 2) + '\n');
    return state;
  });

  return {
    read,
    set(field, key, enabled) {
      if (!fields.includes(field) || typeof key !== 'string' || typeof enabled !== 'boolean') return Promise.resolve(null);
      return save(state => {
        const keys = new Set(state[field]);
        if (enabled) keys.add(key);
        else keys.delete(key);
        state[field] = [...keys];
      });
    },
    setOrder(value) {
      if (!Array.isArray(value) || value.length > 1000 || !Array.from(value).every(validName)) return Promise.resolve(null);
      const order = [...new Set(value.map(name => name.trim()))];
      return save(state => { state.order = order; });
    },
    setHeader(value) {
      if (value !== 'expanded' && value !== 'compact') return Promise.resolve(null);
      return save(state => { state.header = value; });
    },
    setLanguage(value) {
      if (!languageSettings.includes(value)) return Promise.resolve(null);
      return save(state => { state.language = value; });
    },
  };
}
