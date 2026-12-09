#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { open, realpath, stat } from 'node:fs/promises';
import { createConnection } from 'node:net';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { BOARD_PORT, DATA_DIR, ensureDataDir, HOST, PORT, URL_BASE } from '../src/config.mjs';

const usage = 'Usage: dfd show <folder or file> [--project NAME] [--subject NAME] [--title NAME] [--no-window] | dfd open | dfd stop';
const portError = port => new Error(`Port ${port} is in use by a service other than DFDesigner.`);

async function checkHealth() {
  try {
    const response = await fetch(`${URL_BASE}/api/health`, { signal: AbortSignal.timeout(400) });
    if (!(response.headers.get('content-type') ?? '').includes('application/json')) {
      return 'occupied';
    }
    const health = await response.json();
    if (health.app !== 'dfdesigner') return 'occupied';
    if (response.ok && health.ok === true) return 'ready';
    return response.status === 503 && health.ok === false ? 'starting' : 'occupied';
  } catch (error) {
    if (error.cause?.code === 'ECONNREFUSED') return 'absent';
    return 'occupied';
  }
}

async function boardPortOccupied() {
  const socket = createConnection({ host: HOST, port: BOARD_PORT, timeout: 400 });
  try {
    return await new Promise(resolve => {
      socket.once('connect', () => resolve(true));
      socket.once('timeout', () => resolve(true));
      socket.once('error', error => resolve(error.code !== 'ECONNREFUSED'));
    });
  } finally {
    socket.destroy();
  }
}

async function launchServer() {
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
}

async function waitForServer() {
  const deadline = Date.now() + 5000;
  let health;
  do {
    health = await checkHealth();
    if (health === 'ready') return;
    if (health === 'occupied') throw portError(PORT);
    await delay(100);
  } while (Date.now() < deadline);
  if (health === 'absent' && await boardPortOccupied()) throw portError(BOARD_PORT);
  throw new Error(`DFDesigner did not start within 5 seconds. See ${path.join(DATA_DIR, 'server.log')}.`);
}

async function startServer() {
  let health = await checkHealth();
  if (health === 'absent' && await boardPortOccupied()) {
    // Another invocation may have started both listeners after our first check.
    health = await checkHealth();
    if (health === 'absent') throw portError(BOARD_PORT);
  }
  if (health === 'ready') return;
  if (health === 'occupied') throw portError(PORT);
  if (health === 'absent') await launchServer();
  await waitForServer();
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
  if (health === 'occupied') throw portError(PORT);
  if (health === 'starting') await waitForServer();
  const response = await fetch(`${URL_BASE}/api/stop`, { method: 'POST' });
  if (!response.ok) throw new Error('Could not stop DFDesigner.');
}

async function openViewer() {
  await startServer();
  const response = await fetch(`${URL_BASE}/api/open`, { method: 'POST' });
  if (!response.ok) throw new Error('Could not open DFDesigner.');
}

try {
  const [command, ...args] = process.argv.slice(2);
  if (command === 'show') await show(args);
  else if (command === 'open' && args.length === 0) await openViewer();
  else if (command === 'stop' && args.length === 0) await stop();
  else throw new Error(usage);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
