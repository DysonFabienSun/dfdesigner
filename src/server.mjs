import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { DATA_DIR, ensureDataDir, HOST, PORT, readRoots, URL_BASE } from './config.mjs';
import { createRegistry } from './registry.mjs';
import { inspectPass, itemKind, passFileUrl, safePassFile, servePassFile } from './pass.mjs';
import { servingRoot } from './infer.mjs';
import { createState } from './state.mjs';
import { activateEgo, launchEgo } from './ego.mjs';
import { createEvents } from './events.mjs';
import { capturePass } from './snapshots.mjs';
import { getSelections, toggleSelection } from './selections.mjs';
import { createPassWatcher } from './watch.mjs';

const registry = createRegistry(DATA_DIR);
const state = createState(DATA_DIR);
const events = createEvents(() => {
  watchVersion++;
  watcher.close();
});
const watcher = createPassWatcher(id => events.send('reload', { id }));
const shutdown = new AbortController();
const waitingForWindow = new Set();
let pendingShow;
let launching;
let launchTimer;
let watchVersion = 0;
const WINDOW_RECONNECT_MS = 650;

const uiFiles = new Map([
  ['/', ['index.html', 'text/html']],
  ['/app.css', ['app.css', 'text/css']],
  ['/app.js', ['app.js', 'text/javascript']],
  ['/dom.js', ['dom.js', 'text/javascript']],
  ['/sidebar.js', ['sidebar.js', 'text/javascript']],
  ['/viewer.js', ['viewer.js', 'text/javascript']],
  ['/inject.js', ['inject.js', 'text/javascript']],
  ['/tokens.css', ['tokens.css', 'text/css']],
]);

async function passDetails(pass) {
  const { title, ...details } = await inspectPass(pass.path);
  const roots = await readRoots();
  for (const item of details.items) {
    item.url = passFileUrl(pass, roots, item.file);
    if (item.kind !== 'html') continue;
    const file = item.file + '.png';
    const snapshot = await safePassFile(pass.path, '.dfd/snapshots/' + encodeURIComponent(file));
    if (snapshot.status === 200) item.snapshot = passFileUrl(pass, roots, '.dfd', 'snapshots', file);
  }
  return { ...pass, ...details };
}

function json(response, status, value) {
  response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(value));
}

async function readBody(request) {
  if (request.headers['content-type']?.split(';')[0] !== 'application/json') return null;
  let body = '';
  request.setEncoding('utf8');
  for await (const chunk of request) {
    body += chunk;
    if (body.length > 32768) return null;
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
  const { title } = await inspectPass(body.folder);
  if (title !== undefined && overrides.title === undefined) overrides.title = title;
  const pass = await registry.register(body.folder, await readRoots(), overrides);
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

function showWindow(show) {
  if (events.connected) {
    events.send('show', show);
    activateEgo();
    return;
  }
  pendingShow = show;
  if (launching || launchTimer) return;
  // An open viewer can reconnect shortly after the server restarts.
  launchTimer = setTimeout(() => {
    launchTimer = undefined;
    const child = launchEgo(pendingShow);
    launching = child;
    child.on('error', error => {
      if (launching === child) launching = undefined;
      console.error('Could not launch Ego:', error.message);
    });
    child.on('exit', () => {
      if (launching === child) launching = undefined;
    });
  }, WINDOW_RECONNECT_MS);
}

async function selections(request, response, id) {
  const pass = await registry.get(id);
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

async function handle(request, response) {
  if (request.headers.host !== new URL(URL_BASE).host) {
    return json(response, 403, { error: 'Forbidden' });
  }
  const pathname = request.url.split('?')[0];
  const selectionPath = /^\/api\/pass\/([a-f0-9]{12})\/selections$/.exec(pathname);
  if (request.method === 'POST') {
    if (request.headers.origin && request.headers.origin !== URL_BASE) {
      return json(response, 403, { error: 'Forbidden' });
    }
    if (request.url === '/api/show') return show(request, response);
    if (selectionPath) return selections(request, response, selectionPath[1]);
    if (request.url === '/api/watch') {
      const version = ++watchVersion;
      const body = await readBody(request);
      const pass = typeof body?.id === 'string' ? await registry.get(body.id) : undefined;
      if (version === watchVersion) watcher.set(pass);
      return json(response, 200, { ok: true });
    }
    if (request.url === '/api/stop') {
      json(response, 200, { ok: true });
      clearTimeout(launchTimer);
      shutdown.abort();
      watcher.close();
      events.close();
      server.close();
      return;
    }
    if (request.url === '/api/state') {
      const body = await readBody(request);
      const saved = body && await state.set(body.field, body.key, body.enabled);
      return saved ? json(response, 200, saved) : json(response, 400, { error: 'Invalid sidebar state change.' });
    }
  }
  if (request.method === 'GET' || request.method === 'HEAD') {
    const passFile = /^\/p\/([a-f0-9]{12})\/(.*)$/.exec(pathname);
    if (passFile) {
      const pass = await registry.get(passFile[1]);
      if (!pass) return json(response, 404, { error: 'Unknown pass' });
      return servePassFile(request, response, servingRoot(pass.path, await readRoots()), passFile[2]);
    }
  }
  if (request.method === 'GET') {
    if (selectionPath) return selections(request, response, selectionPath[1]);
    if (pathname === '/api/health') return json(response, 200, { ok: true, app: 'dfdesigner' });
    if (pathname === '/api/events') {
      if (request.headers['sec-fetch-site'] === 'cross-site') return json(response, 403, { error: 'Forbidden' });
      if (launchTimer) {
        clearTimeout(launchTimer);
        launchTimer = undefined;
        activateEgo();
      }
      events.connect(response, pendingShow);
      for (const capture of waitingForWindow) capture();
      pendingShow = undefined;
      launching = undefined;
      return;
    }
    if (pathname === '/api/state') return json(response, 200, await state.read());
    if (pathname === '/api/passes') {
      const passes = await Promise.all((await registry.list()).map(async pass => ({
        ...pass,
        missing: !(await stat(pass.path).catch(() => null))?.isDirectory(),
      })));
      return json(response, 200, { passes });
    }
    const details = /^\/api\/pass\/([a-f0-9]{12})$/.exec(pathname);
    if (details) {
      const pass = await registry.get(details[1]);
      return pass ? json(response, 200, await passDetails(pass)) : json(response, 404, { error: 'Unknown pass' });
    }
    const file = uiFiles.get(pathname);
    if (file) {
      const [name, type] = file;
      const body = await readFile(new URL(`./ui/${name}`, import.meta.url));
      const headers = { 'Content-Type': `${type}; charset=utf-8`, 'Cache-Control': 'no-store' };
      if (name === 'index.html') headers['Content-Security-Policy'] = 'frame-src ' + URL_BASE + '/p/; object-src \'none\'';
      response.writeHead(200, headers);
      return response.end(body);
    }
  }
  json(response, 404, { error: 'Not found' });
}

await ensureDataDir();
const server = createServer((request, response) => {
  handle(request, response).catch(error => {
    console.error(error);
    if (response.headersSent) response.destroy();
    else json(response, 500, { error: 'Internal server error' });
  });
});

server.listen(PORT, HOST);
