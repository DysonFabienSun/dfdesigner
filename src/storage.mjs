import { randomUUID } from 'node:crypto';
import { readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const retryableRenameErrors = new Set(['EPERM', 'EACCES', 'EBUSY']);
const renameAttempts = 5;

export async function readJson(file, fallback) {
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return fallback;
    throw error;
  }
}

export async function writeAtomic(file, contents, signal) {
  const temp = path.join(path.dirname(file), `.${path.basename(file)}-${randomUUID()}.tmp`);
  try {
    await writeFile(temp, contents, { flag: 'wx', signal });
    for (let attempt = 1; attempt <= renameAttempts; attempt++) {
      try {
        signal?.throwIfAborted();
        await rename(temp, file);
        return;
      } catch (error) {
        if (attempt === renameAttempts || !retryableRenameErrors.has(error.code)) throw error;
        // On Windows, a concurrent reader can briefly prevent replacement.
        await delay(10 * attempt, undefined, { signal });
      }
    }
  } finally {
    await rm(temp, { force: true });
  }
}

export function createQueue() {
  let pending = Promise.resolve();
  return operation => {
    const result = pending.then(operation);
    pending = result.catch(() => {});
    return result;
  };
}
