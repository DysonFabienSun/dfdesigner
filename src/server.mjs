import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { ensureDataDir, HOST, PORT } from './config.mjs';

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

async function handle(request, response) {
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
