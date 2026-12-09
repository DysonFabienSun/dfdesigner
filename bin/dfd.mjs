#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { open, realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { DATA_DIR, ensureDataDir, PORT, URL_BASE } from '../src/config.mjs';

const usage = 'Usage: dfd show <folder or file> [--project NAME] [--subject NAME] [--title NAME] [--no-window] | dfd stop';
const portError = () => new Error(`Port ${PORT} is in use by a service other than DFDesigner.`);

async function checkHealth() {
  try {
    const response = await fetch(`${URL_BASE}/api/health`, { signal: AbortSignal.timeout(400) });
    if (!response.ok || !(response.headers.get('content-type') ?? '').includes('application/json')) {
      return 'occupied';
    }
    const health = await response.json();
    return health.ok === true && health.app === 'dfdesigner' ? 'ready' : 'occupied';
  } catch (error) {
    if (error.cause?.code === 'ECONNREFUSED') return 'absent';
    return 'occupied';
  }
}

async function startServer() {
  const initial = await checkHealth();
  if (initial === 'ready') return;
  if (initial === 'occupied') throw portError();

  await ensureDataDir();
  const log = await open(path.join(DATA_DIR, 'server.log'), 'a');
  try {
    if ((await log.stat()).size >= 1024 * 1024) await log.truncate();
    const child = spawn(process.execPath, [fileURLToPath(new URL('../src/server.mjs', import.meta.url))], {
      detached: true,
      windowsHide: true,
      stdio: ['ignore', log.fd, log.fd],
    });
    await new Promise((resolve, reject) => {
      child.once('spawn', resolve);
      child.once('error', reject);
    });
    child.unref();
  } finally {
    await log.close();
  }

  const deadline = Date.now() + 5000;
  do {
    const health = await checkHealth();
    if (health === 'ready') return;
    if (health === 'occupied') throw portError();
    await delay(100);
  } while (Date.now() < deadline);
  throw new Error(`DFDesigner did not start within 5 seconds. See ${path.join(DATA_DIR, 'server.log')}.`);
}

async function show(args) {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      project: { type: 'string' },
      subject: { type: 'string' },
      title: { type: 'string' },
      'no-window': { type: 'boolean' },
    },
  });
  if (positionals.length !== 1) throw new Error(usage);
  const absolute = await realpath(positionals[0]);
  const entry = await stat(absolute);
  if (!entry.isDirectory() && !entry.isFile()) throw new Error('Expected a folder or file.');
  const { 'no-window': noWindow, ...overrides } = values;
  await startServer();
  const response = await fetch(`${URL_BASE}/api/show`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      folder: entry.isDirectory() ? absolute : path.dirname(absolute),
      item: entry.isFile() ? path.basename(absolute) : undefined,
      noWindow,
      ...overrides,
    }),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  console.log(result.pass.id);
}

async function stop() {
  const health = await checkHealth();
  if (health === 'absent') return;
  if (health === 'occupied') throw portError();
  const response = await fetch(`${URL_BASE}/api/stop`, { method: 'POST' });
  if (!response.ok) throw new Error('Could not stop DFDesigner.');
}

try {
  const [command, ...args] = process.argv.slice(2);
  if (command === 'show') await show(args);
  else if (command === 'stop' && args.length === 0) await stop();
  else throw new Error(usage);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
