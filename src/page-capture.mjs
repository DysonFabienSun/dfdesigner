import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { BOARD_URL } from './config.mjs';
import { servingRoot } from './infer.mjs';
import { passFileUrl, safePassFile } from './pass.mjs';
import { clearSelections, getSelections } from './selections.mjs';
import { boardName } from './ui/names.js';
import { MAX_VERSION_FILE } from './versions.mjs';
import { listPageFiles } from './page-files.mjs';

async function fileSource(file, signal) {
  if (file.size <= MAX_VERSION_FILE) return readFile(file.path, { signal });
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file.path, { signal })) hash.update(chunk);
  return { size: file.size, hash: hash.digest('hex') };
}

export async function savePage(versions, pass, roots, item, tag, signal, deadline) {
  const prefix = '/p/' + pass.id + '/';
  const main = passFileUrl(pass, roots, item);
  const root = servingRoot(pass.path, roots);
  const budget = reserve => AbortSignal.any([
    signal, AbortSignal.timeout(Math.max(0, Math.floor(deadline - performance.now() - reserve))),
  ]);
  const listing = await listPageFiles(BOARD_URL + main, BOARD_URL + prefix, signal, budget(2000));
  const { mainFile, loaded, files, clipped } = listing;
  let { partial } = listing;
  const paths = new Map();
  const readSignal = budget(650);
  for (const relative of files) {
    try {
      readSignal.throwIfAborted();
      const file = await safePassFile(root, relative);
      if (file.status === 200) paths.set(relative, await fileSource(file, readSignal));
      else if (loaded.has(relative)) throw new Error('A loaded file changed during capture');
    } catch (error) {
      if (!readSignal.aborted || signal.aborted || !paths.has(mainFile)) throw error;
      partial = true;
      break;
    }
  }
  const picks = await getSelections(pass.path, item);
  const result = await versions.save(pass.id, {
    item, paths, picks, tag, initialTag: boardName(pass).tag, signal,
    resetPicks: () => clearSelections(pass.path, item),
  });
  return { ...result, clipped, partial };
}
