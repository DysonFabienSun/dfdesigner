import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { DATA_DIR, ensureDataDir, HOST, PORT, readRoots, URL_BASE } from './config.mjs';
import { createRegistry } from './registry.mjs';

const registry = createRegistry(DATA_DIR);

const uiFiles = new Map([
  ['/', ['index.html', 'text/html']],
  ['/app.css', ['app.css', 'text/css']],
  ['/app.js', ['app.js', 'text/javascript']],
  ['/tokens.css', ['tokens.css', 'text/css']],
]);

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
  const pass = await registry.register(body.folder, await readRoots(), overrides);
  return json(response, 200, { pass });
}

async function handle(request, response) {
  if (request.headers.host !== new URL(URL_BASE).host) {
    return json(response, 403, { error: 'Forbidden' });
  }
  if (request.method === 'POST') {
    if (request.headers.origin && request.headers.origin !== URL_BASE) {
      return json(response, 403, { error: 'Forbidden' });
    }
    if (request.url === '/api/show') return show(request, response);
  }
  if (request.method === 'GET') {
    if (request.url === '/api/health') return json(response, 200, { ok: true, app: 'dfdesigner' });
    const file = uiFiles.get(request.url);
    if (file) {
      const [name, type] = file;
      const body = await readFile(new URL(`./ui/${name}`, import.meta.url));
      response.writeHead(200, { 'Content-Type': `${type}; charset=utf-8`, 'Cache-Control': 'no-store' });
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
