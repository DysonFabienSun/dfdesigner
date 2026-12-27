import { createHash, randomBytes } from 'node:crypto';
import { mkdir, readFile, rm, lstat } from 'node:fs/promises';
import path from 'node:path';
import { createQueue, readJson, writeAtomic } from './storage.mjs';

export const MAX_IMPORT_BYTES = 50 * 1024 * 1024;
const recentLimit = 20;
const validId = /^[a-f0-9]{12}$/;
const validHash = /^[a-f0-9]{64}$/;
const validName = value => typeof value === 'string' && value.length <= 255 &&
  !/[<>:"/\\|?*\p{Cc}\u2028\u2029]/u.test(value) && /\.html?$/i.test(value);

export function createImports(data, log = console.warn) {
  const folder = path.join(data, 'imports');
  const indexPath = path.join(folder, 'index.json');
  const enqueue = createQueue();
  let opened;
  const filename = id => path.join(folder, id + '.html');
  const save = async records => {
    await mkdir(folder, { recursive: true });
    await writeAtomic(indexPath, JSON.stringify(records, null, 2) + '\n');
  };
  async function load() {
    const records = await readJson(indexPath, []).catch(error => {
      if (!(error instanceof SyntaxError)) throw error;
      return null;
    });
    if (!Array.isArray(records)) {
      log('Dropped damaged import index.');
      await save([]);
      return [];
    }
    const valid = [];
    for (const record of records) {
      const info = record && validId.test(record.id) && await lstat(filename(record.id)).catch(error => {
        if (['ENOENT', 'ENOTDIR'].includes(error.code)) return null;
        throw error;
      });
      if (!info || !info.isFile() || !validName(record.name) || !validHash.test(record.hash) ||
          typeof record.lastShownAt !== 'string' || !Number.isFinite(Date.parse(record.lastShownAt))) {
        log('Dropped a missing or damaged import.');
        continue;
      }
      valid.push(record);
    }
    if (valid.length !== records.length) await save(valid);
    return valid;
  }
  async function discard(records, removed) {
    if (!removed.length) return records;
    const keep = records.filter(record => !removed.includes(record));
    await save(keep);
    await Promise.all(removed.map(record => rm(filename(record.id), { force: true })));
    return keep;
  }
  const result = record => ({ ...record, path: filename(record.id) });
  return {
    list: () => enqueue(async () => (await load()).map(result)),
    get: id => enqueue(async () => {
      const record = (await load()).find(entry => entry.id === id);
      return record && result(record);
    }),
    add: (name, content) => enqueue(async () => {
      if (!validName(name)) return { error: 'drop-html' };
      if (content.length > MAX_IMPORT_BYTES) return { error: 'drop-size' };
      const records = await load();
      const hash = createHash('sha256').update(content).digest('hex');
      const lastShownAt = new Date().toISOString();
      const previous = records.find(record => record.hash === hash);
      if (previous) {
        const updated = { ...previous, lastShownAt };
        await save([updated, ...records.filter(record => record !== previous)]);
        return result(updated);
      }
      let id;
      do { id = randomBytes(6).toString('hex'); } while (records.some(record => record.id === id));
      const record = { id, name, hash, lastShownAt };
      await mkdir(folder, { recursive: true });
      await writeAtomic(filename(id), content);
      try {
        await save([record, ...records]);
      } catch (error) {
        await rm(filename(id), { force: true });
        throw error;
      }
      return result(record);
    }),
    remove: id => enqueue(async () => {
      const records = await load();
      const removed = records.filter(record => record.id === id);
      await discard(records, removed);
      if (opened === id) opened = undefined;
      return removed.length > 0;
    }),
    prune: (visibleBoards, nextOpen) => enqueue(async () => {
      if (nextOpen !== undefined) opened = nextOpen;
      const records = await load();
      if (!records.length) return [];
      const boards = typeof visibleBoards === 'function' ? await visibleBoards() : visibleBoards;
      const newest = new Set([...records, ...boards].sort((a, b) => b.lastShownAt.localeCompare(a.lastShownAt))
        .slice(0, recentLimit).map(entry => entry.id));
      const kept = await discard(records, records.filter(record => record.id !== opened && !newest.has(record.id)));
      return kept.map(result);
    }),
    async content(record) {
      return readFile(filename(record.id));
    },
  };
}
