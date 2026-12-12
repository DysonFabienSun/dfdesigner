import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BOARD_PORT, BOARD_URL, DATA_DIR, ensureDataDir, HOST, PORT, readRoots, URL_BASE } from './config.mjs';
import { createRegistry } from './registry.mjs';
import { createProjects, iconFilename } from './projects.mjs';
import { inspectPass, itemKind, passFileUrl, safePassFile, servePassFile } from './pass.mjs';
import { servingRoot } from './infer.mjs';
import { createState } from './state.mjs';
import { createItemTimes } from './items.mjs';
import { activateEgo, ensureIconKeeper, launchEgo } from './ego.mjs';
import { externalUrl, openExternal } from './external.mjs';
import { createEvents } from './events.mjs';
import { capturePass } from './snapshots.mjs';
import { getSelections, toggleSelection } from './selections.mjs';
import { createPassWatcher } from './watch.mjs';
import { sourceVersion } from './version.mjs';

const root = fileURLToPath(new URL('./', import.meta.url));
const version = sourceVersion(root);
const registry = createRegistry(DATA_DIR);
const projects = createProjects(DATA_DIR);
const state = createState(DATA_DIR);
const itemTimes = createItemTimes(DATA_DIR);
const events = createEvents(version, () => {
  watchVersion++;
  watcher.close();
});
const watcher = createPassWatcher(id => events.send('reload', { id }));
const shutdown = new AbortController();
const waitingForWindow = new Set();
let pendingShow;
let launching;
let launchTimer;
let pendingFocus = false;
let watchVersion = 0;
const WINDOW_RECONNECT_MS = 650;

const uiFiles = new Map([
  ['/', ['./ui/index.html', 'text/html; charset=utf-8']],
  ['/favicon.ico', ['../assets/icon/dfdesigner.ico', 'image/vnd.microsoft.icon']],
  ['/favicon.svg', ['../assets/icon/dfdesigner-256.svg', 'image/svg+xml']],
  ['/dfdesigner-20.svg', ['../assets/icon/dfdesigner-20.svg', 'image/svg+xml']],
]);

async function passDetails(pass, roots) {
  const { title, ...details } = await inspectPass(pass.path);
  const times = await itemTimes.record(pass.id, pass.path, details.items.map(item => item.file));
  for (const item of details.items) {
    item.firstSeenAt = times[item.file];
    item.url = passFileUrl(pass, roots, item.file);
    if (item.kind !== 'html') continue;
    item.url = BOARD_URL + item.url;
    const file = item.file + '.png';
    const snapshot = await safePassFile(pass.path, '.dfd/snapshots/' + encodeURIComponent(file));
    if (snapshot.status === 200) item.snapshot = passFileUrl(pass, roots, '.dfd', 'snapshots', file);
  }
  return { ...pass, ...details };
}

function json(response, status, value) {
  response.writeHead(status, {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  response.end(JSON.stringify(value));
}

async function readBody(request, limit = 32768) {
  if (request.headers['content-type']?.split(';')[0] !== 'application/json') return null;
  let body = '';
  request.setEncoding('utf8');
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    body += chunk;
    if (body.length > limit) {
      request.resume();
      return null;
    }
  }
  try {
    const parsed = JSON.parse(body);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

async function show(request, response) {
  const body = await readBody(request);
  if (!body || typeof body.folder !== 'string' ||
      !(await stat(body.folder).catch(() => null))?.isDirectory()) {
    return json(response, 400, { error: 'Expected a pass folder.' });
  }
  const overrides = Object.fromEntries(['project', 'subject', 'title']
    .filter(key => typeof body[key] === 'string').map(key => [key, body[key]]));
  const { title, items } = await inspectPass(body.folder);
  if (!items.length) return json(response, 400, { error: `No viewable files in ${body.folder}.` });
  if (title !== undefined && overrides.title === undefined) overrides.title = title;
  const pass = await registry.register(body.folder, await readRoots(), overrides);
  await itemTimes.record(pass.id, pass.path, items.map(item => item.file));
  if (!body.noWindow) showWindow({ id: pass.id, item: typeof body.item === 'string' ? body.item : undefined });
  json(response, 200, { pass });
  scheduleSnapshots(pass, body.noWindow || events.connected);
}

function scheduleSnapshots(pass, ready) {
  function capture() {
    waitingForWindow.delete(capture);
    clearTimeout(fallback);
    capturePass(pass, shutdown.signal).then(changed => {
      if (changed) events.send('snapshot', { id: pass.id });
    }).catch(error => console.error('Snapshots failed for ' + pass.path + ':', error.message));
  }
  let fallback;
  if (ready) setImmediate(capture);
  else {
    waitingForWindow.add(capture);
    fallback = setTimeout(capture, 5000).unref();
  }
}

function showWindow(show, { focus = false } = {}) {
  if (events.connected) {
    if (show) pendingShow = events.send('show', show) ? undefined : show;
    activateEgo(focus ? 'focus' : 'attention');
    return;
  }
  if (show) pendingShow = show;
  if (launching) return;
  pendingFocus ||= focus;
  if (launchTimer) return;
  // An open viewer can reconnect shortly after the server restarts.
  launchTimer = setTimeout(() => {
    launchTimer = undefined;
    pendingFocus = false;
    const child = launchEgo(pendingShow);
    launching = child;
    function clearLaunch() {
      if (launching !== child) return;
      launching = undefined;
      pendingShow = undefined;
    }
    child.on('error', error => {
      clearLaunch();
      console.error('Could not launch Ego:', error.message);
    });
    child.on('exit', clearLaunch);
    ensureIconKeeper();
  }, WINDOW_RECONNECT_MS);
}

async function selections(request, response, id) {
  const pass = await registry.get(id, await readRoots());
  if (!pass) return json(response, 404, { error: 'Unknown pass' });
  const body = request.method === 'POST' ? await readBody(request) : null;
  const item = body?.item ?? new URL(request.url, URL_BASE).searchParams.get('item');
  if (typeof item !== 'string' || /[\\/]/.test(item) || itemKind(item) !== 'html' ||
      (await safePassFile(pass.path, encodeURIComponent(item))).status !== 200) {
    return json(response, 400, { error: 'Expected a board file.' });
  }
  if (request.method === 'GET') {
    return json(response, 200, { selections: await getSelections(pass.path, item) });
  }
  if (typeof body?.question !== 'string' || typeof body?.option !== 'string') {
    return json(response, 400, { error: 'Expected a question and option.' });
  }
  return json(response, 200, { selections: await toggleSelection(pass.path, item, body.question, body.option) });
}

async function passFile(request, response, pathname, mediaOnly) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return false;
  const match = /^\/p\/([a-f0-9]{12})\/(.*)$/.exec(pathname);
  if (!match) return false;
  const roots = await readRoots();
  const pass = await registry.get(match[1], roots);
  if (!pass) json(response, 404, { error: 'Unknown pass' });
  else await servePassFile(request, response, servingRoot(pass.path, roots), match[2], mediaOnly);
  return true;
}

async function handleBoard(request, response, pathname) {
  if (!await passFile(request, response, pathname, false)) {
    json(response, 404, { error: 'Not found' });
  }
}

async function handle(request, response, pathname) {
  if (pathname.startsWith('/api/') &&
      request.headers.origin !== undefined && request.headers.origin !== URL_BASE) {
    return json(response, 403, { error: 'Forbidden' });
  }
  if (pathname === '/api/health' && request.method === 'GET') {
    const ok = boardServer.listening;
    return json(response, ok ? 200 : 503, { ok, app: 'dfdesigner', version, root });
  }
  if (!boardServer.listening) return json(response, 503, { error: 'DFDesigner is starting or stopping.' });
  const selectionPath = /^\/api\/pass\/([a-f0-9]{12})\/selections$/.exec(pathname);
  if (request.method === 'POST') {
    if (request.url === '/api/show') return show(request, response);
    if (request.url === '/api/open-external') {
      const body = await readBody(request);
      const href = externalUrl(body?.url);
      if (!href) return json(response, 400, { error: 'Expected an http(s) URL.' });
      try {
        await openExternal(href);
      } catch (error) {
        console.error('Could not open the external link:', error.code);
        return json(response, 500, { error: 'Could not open the link.' });
      }
      return json(response, 200, { ok: true });
    }
    if (pathname === '/api/projects') {
      const result = await projects.set(await readBody(request));
      if (result.error) return json(response, 400, result);
      events.send('projects', {});
      return json(response, 200, result);
    }
    if (request.url === '/api/open') {
      showWindow(undefined, { focus: true });
      return json(response, 200, { ok: true });
    }
    if (selectionPath) return selections(request, response, selectionPath[1]);
    if (request.url === '/api/watch') {
      const version = ++watchVersion;
      const body = await readBody(request);
      const pass = typeof body?.id === 'string' ? await registry.get(body.id, await readRoots()) : undefined;
      if (version === watchVersion) watcher.set(pass);
      return json(response, 200, { ok: true });
    }
    if (request.url === '/api/stop') {
      json(response, 200, { ok: true });
      clearTimeout(launchTimer);
      launchTimer = undefined;
      pendingFocus = false;
      shutdown.abort();
      watcher.close();
      events.close();
      server.close();
      boardServer.close();
      return;
    }
    if (request.url === '/api/state') {
      // A 1,000-name order can contain 200 UTF-16 code units per name, escaped as six characters each.
      const body = await readBody(request, 1_205_000);
      const saved = body && await (body.field === 'order'
        ? state.setOrder(body.value)
        : state.set(body.field, body.key, body.enabled));
      return saved ? json(response, 200, saved) : json(response, 400, { error: 'Invalid sidebar state change.' });
    }
  }
  if (await passFile(request, response, pathname, true)) return;
  if (request.method === 'GET') {
    if (selectionPath) return selections(request, response, selectionPath[1]);
    if (pathname === '/api/events') {
      const site = request.headers['sec-fetch-site'];
      if (site && site !== 'same-origin') return json(response, 403, { error: 'Forbidden' });
      if (launchTimer) {
        clearTimeout(launchTimer);
        launchTimer = undefined;
        const mode = pendingFocus ? 'focus' : 'attention';
        pendingFocus = false;
        activateEgo(mode);
      }
      if (events.connect(response, request.headers['last-event-id'], pendingShow)) pendingShow = undefined;
      ensureIconKeeper();
      for (const capture of waitingForWindow) capture();
      launching = undefined;
      return;
    }
    if (pathname === '/api/state') return json(response, 200, await state.read());
    if (pathname === '/api/projects') return json(response, 200, { projects: await projects.list() });
    if (pathname === '/api/passes') {
      const passes = await Promise.all((await registry.list(await readRoots())).map(async pass => {
        const { missing, items } = await inspectPass(pass.path).catch(() => ({ missing: true, items: [] }));
        return { ...pass, missing, empty: !missing && !items.length };
      }));
      return json(response, 200, { passes });
    }
    const details = /^\/api\/pass\/([a-f0-9]{12})$/.exec(pathname);
    if (details) {
      const roots = await readRoots();
      const pass = await registry.get(details[1], roots);
      return pass ? json(response, 200, await passDetails(pass, roots)) : json(response, 404, { error: 'Unknown pass' });
    }
    const iconPrefix = '/project-icons/';
    if (pathname.startsWith(iconPrefix)) {
      const name = pathname.slice(iconPrefix.length);
      if (!iconFilename.test(name)) return json(response, 404, { error: 'Not found' });
      const body = await readFile(path.join(DATA_DIR, 'project-icons', name)).catch(error => {
        if (error.code !== 'ENOENT' && error.code !== 'EISDIR') throw error;
      });
      if (!body) return json(response, 404, { error: 'Not found' });
      response.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'max-age=31536000, immutable' });
      return response.end(body);
    }
    const file = uiFiles.get(pathname);
    if (file) {
      const [name, type] = file;
      const body = await readFile(new URL(name, import.meta.url));
      const headers = { 'Content-Type': type, 'Cache-Control': 'no-store' };
      if (pathname === '/') {
        headers['Content-Security-Policy'] = `frame-src ${BOARD_URL}/p/; frame-ancestors 'none'; object-src 'none'`;
      }
      response.writeHead(200, headers);
      return response.end(body);
    }
    const module = /^\/[a-z0-9-]+\.(js|css)$/.exec(pathname);
    if (module) {
      const body = await readFile(new URL('./ui' + pathname, import.meta.url)).catch(error => {
        if (error.code !== 'ENOENT' && error.code !== 'EISDIR') throw error;
      });
      if (body !== undefined) {
        const type = module[1] === 'js' ? 'text/javascript' : 'text/css';
        response.writeHead(200, { 'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-store' });
        return response.end(body);
      }
    }
  }
  json(response, 404, { error: 'Not found' });
}

function loopbackServer(port, handler) {
  return createServer((request, response) => {
    if (request.headers.host !== `${HOST}:${port}`) return json(response, 403, { error: 'Forbidden' });
    handler(request, response, request.url.split('?')[0]).catch(error => {
      console.error(error);
      if (response.headersSent) response.destroy();
      else json(response, 500, { error: 'Internal server error' });
    });
  });
}

function listen(server, port) {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, HOST, () => {
      server.off('error', reject);
      resolve();
    });
  });
}

await ensureDataDir();
const server = loopbackServer(PORT, handle);
const boardServer = loopbackServer(BOARD_PORT, handleBoard);
try {
  await listen(server, PORT);
  await listen(boardServer, BOARD_PORT);
} catch (error) {
  server.close();
  boardServer.close();
  console.error(error.message);
  process.exitCode = 1;
}
