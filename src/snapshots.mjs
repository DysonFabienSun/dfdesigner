import { lstat, mkdir, realpath } from 'node:fs/promises';
import path from 'node:path';
import { capture } from './capture.mjs';
import { BOARD_URL, readRoots } from './config.mjs';
import { inspectPass, passFileUrl } from './pass.mjs';
import { createQueue, writeAtomic } from './storage.mjs';

const enqueue = createQueue();

async function snapshotFolder(folder) {
  let parent = await realpath(folder);
  for (const segment of ['.dfd', 'snapshots']) {
    parent = path.join(parent, segment);
    try {
      await mkdir(parent);
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
    const entry = await lstat(parent);
    if (!entry.isDirectory()) throw new Error('Snapshot path is not a directory: ' + parent);
  }
  return parent;
}

export function capturePass(pass, shutdown) {
  return enqueue(async () => {
    if (shutdown.aborted) return false;
    const { items } = await inspectPass(pass.path);
    const boards = items.filter(item => item.kind === 'html');
    if (!boards.length) return false;
    const folder = await snapshotFolder(pass.path);
    const roots = await readRoots();
    let changed = false;
    for (const item of boards) {
      if (shutdown.aborted) break;
      try {
        const url = BOARD_URL + passFileUrl(pass, roots, item.file);
        const png = await capture(url, shutdown);
        await writeAtomic(path.join(folder, item.file + '.png'), png);
        changed = true;
      } catch (error) {
        if (!shutdown.aborted) console.error('Snapshot failed for ' + item.file + ':', error.message);
      }
    }
    return changed;
  });
}
