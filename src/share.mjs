import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { BOARD_URL, DATA_DIR, URL_BASE } from './config.mjs';
import { inspectOffline } from './capture.mjs';
import { openExplorer } from './explorer.mjs';
import { copyShared } from './share-clipboard.mjs';
import { servingRoot } from './infer.mjs';
import { listPageFiles } from './page-files.mjs';
import { inspectPass, passFileType, passFileUrl, safePassFile } from './pass.mjs';
import { isPage } from './registry.mjs';
import { getSelections } from './selections.mjs';
import { namedShareFiles } from './share-assets.mjs';
import { jsValue, packPage, shareSize } from './share-pack.mjs';
import { applyPageState, ownPageState, readPageState } from './share-state.mjs';
import { writeAtomic } from './storage.mjs';
import { boardName } from './ui/names.js';
import { versionFile } from './version-file.mjs';

function fileName(project, board, tag, format) {
  const name = [project, board, tag].filter(Boolean).join(' - ');
  const safe = name.replace(/[<>:"/\\|?*\x00-\x1f]/g, '-').replace(/[. ]+$/, '');
  const stem = /^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i.test(safe) ? '-' + safe : safe;
  return (stem || 'Board').slice(0, 200) + ({ png: '.png', pdf: '.pdf' }[format] ?? '.html');
}

function inspectEvents(prefix, blockedImages = false, copyDirectory) {
  const errors = new Set(), internet = new Set(), missing = new Set(), unloadedImages = new Set(), fetched = new Set(), requests = new Map();
  return {
    errors, internet, missing, unloadedImages, fetched,
    onEvent({ method, params }) {
      if (method === 'Runtime.consoleAPICalled' && params.args[0]?.value === 'DFD missing resource') {
        if (typeof params.args[1]?.value === 'string') missing.add(params.args[1].value);
      } else if (method === 'Runtime.exceptionThrown') {
        const { text, exception } = params.exceptionDetails;
        errors.add((exception?.description ?? text).split('\n')[0]);
      } else if (method === 'Network.requestWillBeSent') {
        const { url } = params.request;
        requests.set(params.requestId, url);
        if (copyDirectory && url.startsWith('file:') && url !== prefix) {
          missing.add(url.startsWith(copyDirectory) ? url.slice(copyDirectory.length) : new URL(url).pathname);
        }
        if (['Fetch', 'XHR'].includes(params.type) && url.startsWith(prefix)) {
          fetched.add(new URL(url).pathname.slice(new URL(prefix).pathname.length));
        }
        if (/^https?:/.test(url) && !url.startsWith(BOARD_URL + '/') && !url.startsWith(URL_BASE + '/')) {
          internet.add(new URL(url).host);
        }
      } else if (method === 'Network.responseReceived' && params.response.status >= 400) {
        if (params.response.url.startsWith(prefix)) missing.add(params.response.url.slice(prefix.length));
      } else if (method === 'Network.loadingFailed' && !params.canceled) {
        const url = requests.get(params.requestId);
        if (url?.startsWith(prefix)) missing.add(url.slice(prefix.length));
        else if (url?.startsWith('data:application/x-dfd-missing,')) {
          missing.add(decodeURIComponent(url.slice('data:application/x-dfd-missing,'.length)));
        } else if (blockedImages && params.type === 'Image' && /^https?:/.test(url ?? '')) {
          const address = new URL(url);
          unloadedImages.add(address.host + address.pathname);
        }
      }
    },
  };
}

export function createSharing({ registry, versions, boardTheme, readRoots, signal: shutdown }) {
  const output = path.join(DATA_DIR, 'shared');
  let busy = false;
  async function share(id, body) {
    if (busy) return { error: 'share-busy' };
    busy = true;
    const signal = AbortSignal.any([shutdown, AbortSignal.timeout(30000)]);
    let copy;
    try {
      const roots = await readRoots();
      const pass = await registry.get(id, roots);
      if (!pass || typeof body?.item !== 'string') return { error: 'share-board' };
      const imageSize = ['png', 'pdf'].includes(body.format) && { width: body.width, height: body.height };
      if (imageSize && Object.values(imageSize).some(value => !Number.isInteger(value) || value < 1 || value > 7680)) {
        return { error: 'share-board' };
      }
      if (imageSize && body.position && Number.isFinite(body.position.x) && Number.isFinite(body.position.y) &&
          typeof body.position.target === 'string' && body.position.target.length <= 1024) {
        const { x, y, target } = body.position;
        imageSize.position = { x, y, target };
      }
      const items = (await inspectPass(pass.path)).items;
      if (!items.some(item => item.kind === 'html' && item.file === body.item)) return { error: 'share-board' };
      const history = isPage(pass) ? await versions.list(id) : [];
      const archive = body.version && history.find(version => version.id === body.version && version.item === body.item);
      if (body.version && !archive) return { error: 'share-board' };
      const livePrefix = '/p/' + id + '/';
      const prefix = BOARD_URL + (archive ? '/v/' + id + '/' + archive.id + '/' : livePrefix);
      const main = passFileUrl(pass, roots, body.item).slice(livePrefix.length);
      const folder = servingRoot(pass.path, roots);
      const original = inspectEvents(prefix);
      const state = readPageState(body.state);
      const once = 'dfd-copy-' + randomUUID();
      const listing = await listPageFiles(prefix + main, prefix, signal, signal, {
        requestAllowed: ({ url, method }) => ['GET', 'HEAD'].includes(method) &&
          (url.startsWith(prefix) || url === URL_BASE + '/inject.js' || url.startsWith('data:') || url.startsWith('blob:')),
        onEvent: original.onEvent.bind(original),
        initScript: `(${applyPageState})(${jsValue({ ...state, once })})`,
      });
      let bytes = 0;
      const files = new Map();
      const named = new Set();
      const queue = new Set(listing.files);
      for (const name of queue) {
        signal.throwIfAborted();
        const file = archive ? await versionFile(versions, archive, folder, name) : await safePassFile(folder, name);
        if (file.status !== 200) {
          if (listing.files.has(name)) original.missing.add(name);
          continue;
        }
        const source = file.archived ?? (archive ? await safePassFile(folder, name) : file);
        if (source.status !== 200) {
          if (listing.files.has(name)) original.missing.add(name);
          continue;
        }
        bytes += source.size;
        shareSize(bytes);
        const type = passFileType(name);
        const content = await readFile(source.path, { signal });
        files.set(name, { type, body: content });
        for (const candidate of namedShareFiles(name, type, content)) {
          if (candidate === main) continue;
          queue.add(candidate);
          if (/json|javascript/i.test(type)) named.add(candidate);
          const boardRelative = path.posix.join(path.posix.dirname(main), candidate);
          queue.add(boardRelative);
          if (/json|javascript/i.test(type)) named.add(boardRelative);
        }
      }
      if (!files.has(main)) return { error: 'share-board' };
      const picks = archive ? archive.picks ?? {} : await getSelections(pass.path, body.item);
      const html = await packPage({ main, files, prefix, picks, state: { ...ownPageState(state, files), once }, theme: await boardTheme(), signal, viewerOrigin: URL_BASE, runtimeFiles: [...new Set([...named, ...original.fetched])] });
      await mkdir(output, { recursive: true });
      copy = path.join(output, '.' + randomUUID() + '.html');
      await writeFile(copy, html, { signal, flag: 'wx' });
      if (imageSize) {
        imageSize.pdf = body.format === 'pdf';
        imageSize.initScript = `(${applyPageState})(${jsValue({ languages: state.languages, once: once + '-language' })})`;
      }
      const offline = inspectEvents(pathToFileURL(copy).href, Boolean(imageSize), pathToFileURL(output + path.sep).href);
      const image = await inspectOffline(pathToFileURL(copy).href, signal, offline.onEvent, imageSize);
      const contents = image?.data ?? html;
      shareSize(Buffer.byteLength(contents));
      const { text, tag } = boardName({ ...pass, pageTag: archive?.tag ?? history.at(-1)?.tag });
      const target = path.join(output, fileName(pass.project, text, tag, body.format));
      const notes = [];
      const add = (code, values) => {
        for (const detail of [...values].sort()) notes.push({ code, detail });
      };
      const display = name => {
        if (name.startsWith('data:') || name.startsWith('/')) return name;
        const relative = path.posix.relative(path.posix.dirname(main), name);
        try { return decodeURIComponent(relative); } catch { return relative; }
      };
      add('share-missing', new Set([...original.missing, ...offline.missing].filter(Boolean).map(display)));
      add('share-missing', offline.unloadedImages);
      add('share-script', [...offline.errors].filter(error => !original.errors.has(error)));
      if (!image) add('share-internet', new Set([...original.internet, ...offline.internet]));
      else if (image.partial) notes.push({ code: 'share-visible' });
      const paths = new Set();
      for (const [name, { body, type }] of files) {
        if (/^(?:text\/|application\/(?:json|javascript))/.test(type) &&
            /(?:\b[A-Z]:[\\/]|file:\/\/\/)[^"'<>\s]+/i.test(body.toString('utf8'))) paths.add(display(name));
      }
      add('share-path', paths);
      await writeAtomic(target, contents, signal);
      let copied = false;
      try {
        await copyShared(target, body.format === 'png' ? 'png' : 'html', signal);
        copied = true;
      } catch {
        notes.push({ code: 'share-clipboard' });
      }
      return { notes, copied, file: path.basename(target) };
    } catch (error) {
      if (signal.aborted || error.name === 'TimeoutError') return { error: 'share-timeout' };
      if (error.code === 'share-height') return { error: error.code };
      if (error.code === 'share-size') return { error: error.code, mb: error.mb };
      console.error('Could not share the board:', error.message);
      return { error: 'share-failed' };
    } finally {
      try {
        if (copy) await rm(copy, { force: true });
      } finally {
        busy = false;
      }
    }
  }
  share.explorer = async name => {
    if (typeof name !== 'string' || !/\.(?:html|png|pdf)$/i.test(name) || path.basename(name) !== name) return false;
    const file = await safePassFile(output, encodeURIComponent(name));
    if (file.status !== 200) return false;
    await openExplorer({ target: file.path, select: true });
    return true;
  };
  return share;
}
