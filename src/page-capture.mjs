import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { capture } from './capture.mjs';
import { BOARD_URL } from './config.mjs';
import { servingRoot } from './infer.mjs';
import { passFileUrl, safePassFile } from './pass.mjs';
import { clearSelections, getSelections } from './selections.mjs';
import { clippedContent } from './ui/clipped-content.js';
import { boardName } from './ui/names.js';
import { MAX_VERSION_FILE } from './versions.mjs';
import { pageAssetUrls } from './page-assets.mjs';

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
  const loaded = new Set();
  const assets = new Set();
  const inFlight = new Set();
  const relativeUrl = value => {
    const url = URL.parse(value);
    if (url?.origin === BOARD_URL && url.pathname.startsWith(prefix)) return url.pathname.slice(prefix.length);
  };
  const mainFile = main.slice(prefix.length);
  let clipped = [];
  let partial = false;
  let lastRequest = performance.now();
  const budget = reserve => AbortSignal.any([
    signal, AbortSignal.timeout(Math.max(0, Math.floor(deadline - performance.now() - reserve))),
  ]);
  const browserSignal = budget(2000);
  try {
    await capture(BOARD_URL + main, browserSignal, `(${clippedContent})()`, {
      clipped: values => { clipped = values; },
      assetExpression: `(${pageAssetUrls})(${JSON.stringify(BOARD_URL + prefix)})`,
      assets: values => {
        for (const value of values) {
          const relative = relativeUrl(value);
          if (relative) assets.add(relative);
        }
      },
      onEvent({ method, params }) {
        if (browserSignal.aborted) return;
        if (method === 'Network.requestWillBeSent') {
          if (relativeUrl(params.request.url)) {
            inFlight.add(params.requestId);
            lastRequest = performance.now();
          } else inFlight.delete(params.requestId);
        } else if (method === 'Network.responseReceived' && params.response.status >= 200 && params.response.status < 300) {
          const relative = relativeUrl(params.response.url);
          if (relative) loaded.add(relative);
        } else if (method === 'Network.loadingFinished' || method === 'Network.loadingFailed') {
          if (inFlight.delete(params.requestId)) lastRequest = performance.now();
        }
      },
      async settle() {
        while (inFlight.size || performance.now() - lastRequest < 100) {
          await delay(40, undefined, { signal: browserSignal });
        }
      },
    });
  } catch (error) {
    if (!browserSignal.aborted || signal.aborted || !loaded.has(mainFile)) throw error;
    partial = true;
  }
  if (!loaded.has(mainFile)) throw new Error('Page could not be loaded');
  const paths = new Map();
  const readSignal = budget(650);
  for (const relative of new Set([mainFile, ...loaded, ...assets])) {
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
