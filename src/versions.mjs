import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readdir, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { createQueue, readJson, writeAtomic } from './storage.mjs';

export const MAX_VERSION_FILE = 5 * 1024 * 1024;
const idPattern = /^[a-f0-9]{12}$/;
const hashPattern = /^[a-f0-9]{64}$/;
const versionId = /^[a-f0-9-]{36}$/;
const tagPattern = /^[A-Za-z]?\d+[a-z]?$/;
const sameTag = (a, b) => a.toLowerCase() === b.toLowerCase();

function tagRefusal(page, tag) {
  const latest = page?.versions.at(-1);
  if (!tag || !latest || sameTag(latest.tag, tag) || !page.tags.some(previous => sameTag(previous, tag))) return;
  const next = nextTag(latest.tag, page.tags);
  return next ? `Tag ${tag} is already used. Use ${next}.` : `Tag ${tag} is already used. Supply a new tag with --tag.`;
}

export function versionTag(value) {
  return typeof value === 'string' && tagPattern.test(value) ? value : undefined;
}

function nextTag(last, tags) {
  const used = tag => tags.some(previous => sameTag(previous, tag));
  if (/^v\d+$/.test(last)) {
    let number = BigInt(last.slice(1)) + 1n;
    while (used('v' + number)) number++;
    return 'v' + number;
  }
  const [, base, suffix] = /^([A-Za-z]?\d+)([a-z]?)$/.exec(last);
  const first = suffix ? suffix.charCodeAt(0) + 1 : 98;
  for (let code = first; code <= 122; code++) {
    const candidate = base + String.fromCharCode(code);
    if (!used(candidate)) return candidate;
  }
}

const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const record = value => value && typeof value === 'object' && !Array.isArray(value);

function validIndex(index) {
  return record(index?.pages) && Object.entries(index.pages).every(([id, page]) =>
    idPattern.test(id) && record(page) && Array.isArray(page.tags) && page.tags.every(versionTag) &&
    Array.isArray(page.versions) && page.versions.every(version =>
      versionId.test(version?.id) && versionTag(version.tag) && typeof version.savedAt === 'string' &&
      typeof version.item === 'string' && record(version.files) && Object.values(version.files).every(file =>
        file && (file.hash === null || hashPattern.test(file.hash)) && Number.isSafeInteger(file.size) && file.size >= 0)));
}

function usedBlobs(pages) {
  const blobs = new Map();
  for (const { versions } of Object.values(pages)) {
    for (const { files } of versions) {
      for (const { hash, size } of Object.values(files)) if (hash) blobs.set(hash, size);
    }
  }
  return blobs;
}

function prune(pages, limit) {
  let blobs = usedBlobs(pages);
  const size = () => [...blobs.values()].reduce((total, bytes) => total + bytes, 0);
  while (size() > limit) {
    const oldest = Object.values(pages).filter(page => page.versions.length > 2)
      .sort((a, b) => a.versions[0].savedAt.localeCompare(b.versions[0].savedAt))[0];
    if (!oldest) throw new Error('Version storage is full');
    oldest.versions.shift();
    blobs = usedBlobs(pages);
  }
  return blobs;
}

export function createVersions(dataDir, { limit = 500 * 1024 * 1024, log = console.warn } = {}) {
  const folder = path.join(dataDir, 'versions');
  const indexFile = path.join(folder, 'index.json');
  const blobDir = path.join(folder, 'blobs');
  const enqueue = createQueue();
  let reported;

  async function read() {
    try {
      const index = await readJson(indexFile, null);
      if (index && validIndex(index)) { reported = undefined; return index; }
      if (!index && !(await readdir(blobDir).catch(error => {
        if (error.code === 'ENOENT') return [];
        throw error;
      })).length) return { pages: {} };
      throw new Error(index ? 'invalid index' : 'missing index');
    } catch (error) {
      if (reported !== error.message) log('Version history: ' + error.message);
      reported = error.message;
      return null;
    }
  }

  const write = index => writeAtomic(indexFile, JSON.stringify(index) + '\n');
  const blobPath = hash => path.join(blobDir, hash);

  return {
    async list(id) { return (await read())?.pages[id]?.versions ?? []; },
    async tagRefusal(id, tag) { return tagRefusal((await read())?.pages[id], tag); },
    blobPath,
    markOpened(id, version) {
      return enqueue(async () => {
        const index = await read();
        const latest = index?.pages[id]?.versions.at(-1);
        if (!latest || latest.id !== version || latest.opened) return;
        latest.opened = true;
        await write(index);
      });
    },
    save(id, { item, paths, tag, initialTag, picks, resetPicks, now = new Date(), signal }) {
      return enqueue(async () => {
        signal?.throwIfAborted();
        if (!idPattern.test(id) || (tag !== undefined && !versionTag(tag))) throw new Error('Invalid version tag');
        const index = await read();
        if (!index) throw new Error('Version index is unavailable');
        const before = tag && resetPicks ? structuredClone(index) : undefined;
        const page = index.pages[id] ??= { tags: [], versions: [] };
        const latest = page.versions.at(-1);
        const same = latest && tag && sameTag(latest.tag, tag);
        const refused = tagRefusal(page, tag);
        if (refused) return { refused };
        const buffers = new Map();
        const files = Object.fromEntries([...paths].sort(([a], [b]) => a.localeCompare(b)).map(([file, source]) => {
          if (!Buffer.isBuffer(source) || source.length > MAX_VERSION_FILE) {
            return [file, { hash: null, size: source.length ?? source.size,
              omittedHash: Buffer.isBuffer(source) ? digest(source) : source.hash }];
          }
          const hash = digest(source);
          buffers.set(hash, source);
          return [file, { hash, size: source.length }];
        }));
        if (!tag && latest?.item === item && JSON.stringify(latest.files) === JSON.stringify(files)) {
          return { action: 'unchanged', version: latest };
        }
        const replace = latest && (same || (!tag && !latest.opened));
        const chosen = replace ? latest.tag : tag ?? (latest ? nextTag(latest.tag, page.tags) : versionTag(initialTag) ?? 'v1');
        if (!chosen) return { refused: 'No revision tags are free. Supply a new tag with --tag.' };
        const clearPicks = Boolean(latest && tag && !replace);
        if (latest && !replace) latest.picks = picks ?? {};
        const version = { id: randomUUID(), tag: chosen, item, savedAt: now.toISOString(), opened: false, files, picks: clearPicks ? {} : picks ?? {} };
        if (replace) page.versions.pop();
        else page.tags.push(chosen);
        page.versions.push(version);
        const keep = prune(index.pages, limit);

        await mkdir(blobDir, { recursive: true });
        const created = [];
        try {
          for (const [hash, buffer] of buffers) {
            signal?.throwIfAborted();
            if (await stat(blobPath(hash)).catch(error => {
              if (error.code !== 'ENOENT') throw error;
            })) continue;
            await writeAtomic(blobPath(hash), buffer);
            created.push(hash);
          }
          signal?.throwIfAborted();
          await write(index);
          if (clearPicks && resetPicks) {
            try {
              await resetPicks();
            } catch (error) {
              await write(before);
              throw error;
            }
          }
        } catch (error) {
          await Promise.all(created.map(hash => rm(blobPath(hash), { force: true })));
          throw error;
        }
        try {
          for (const hash of await readdir(blobDir)) {
            if (hashPattern.test(hash) && !keep.has(hash)) await rm(blobPath(hash), { force: true });
          }
        } catch (error) { log('Version storage cleanup: ' + error.message); }
        return { action: replace ? 'updated' : 'saved', version, clearPicks };
      });
    },
  };
}
