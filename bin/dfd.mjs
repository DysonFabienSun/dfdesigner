#!/usr/bin/env node
import { execFileSync, spawn } from 'node:child_process';
import { open, readFile, realpath, stat } from 'node:fs/promises';
import { createConnection } from 'node:net';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { BOARD_PORT, DATA_DIR, ensureDataDir, HOST, PORT, URL_BASE } from '../src/config.mjs';
import { projectError } from '../src/projects.mjs';
import { languages, resolveLanguage } from '../src/ui/i18n.js';
import { sidebarPlace } from '../src/ui/names.js';
import { serverAction, sourceVersion } from '../src/version.mjs';
import { picks } from '../src/picks.mjs';
import { freeColours, similarColour } from '../src/ui/colours.js';
import { boardLink, validBoardId } from '../src/board-links.mjs';

const usage = 'Usage: dfd show <folder or file> [--page] [--tag TAG] [--project NAME] [--subject NAME] [--title NAME] [--no-window] [--explorer-manifest PATH] | dfd link <id> | dfd picks <folder or file> | dfd imports | dfd open | dfd stop | dfd project [<name> ([--color <#RRGGBB|#RGB> [--ground <hex>]] [--icon <png> | --no-icon] [--alias <folder>]... | --clear)] | dfd language [system|en|zh-CN] | dfd guide [en|zh-CN]';
const unsupportedLink = 'Board links require a current DFDesigner server. Run dfd open and retry.';
const portError = port => new Error(`Port ${port} is in use by a service other than DFDesigner. Set "port" in config.local.json to use another one.`);
const timeoutError = () => new Error(`DFDesigner did not start within 5 seconds. See ${path.join(DATA_DIR, 'server.log')}.`);
const root = fileURLToPath(new URL('../src/', import.meta.url));

async function checkHealth() {
  try {
    // Probe the listener instead of reusing a connection to a stopped server.
    const response = await fetch(`${URL_BASE}/api/health`, {
      headers: { Connection: 'close' },
      signal: AbortSignal.timeout(400),
    });
    if (!(response.headers.get('content-type') ?? '').includes('application/json')) {
      return { status: 'occupied' };
    }
    const health = await response.json();
    if (health.app !== 'dfdesigner') return { status: 'occupied' };
    if (response.ok && health.ok === true) return { status: 'ready', health };
    return { status: response.status === 503 && health.ok === false ? 'starting' : 'occupied' };
  } catch (error) {
    return { status: error.cause?.code === 'ECONNREFUSED' ? 'absent' : 'occupied' };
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
  let status;
  do {
    const result = await checkHealth();
    status = result.status;
    if (status === 'ready') return result.health;
    if (status === 'occupied') throw portError(PORT);
    await delay(100);
  } while (Date.now() < deadline);
  if (status === 'absent' && await boardPortOccupied()) throw portError(BOARD_PORT);
  throw timeoutError();
}

async function requestStop() {
  const response = await fetch(`${URL_BASE}/api/stop`, {
    method: 'POST',
    headers: { Connection: 'close' },
  });
  if (!response.ok) throw new Error('Could not stop DFDesigner.');
}

async function waitForStop() {
  const deadline = Date.now() + 5000;
  do {
    if ((await checkHealth()).status === 'absent') return;
    await delay(100);
  } while (Date.now() < deadline);
  throw timeoutError();
}

async function startServer({ restart }) {
  let result = await checkHealth();
  if (result.status === 'absent' && await boardPortOccupied()) {
    // Another invocation may have started both listeners after our first check.
    result = await checkHealth();
    if (result.status === 'absent') throw portError(BOARD_PORT);
  }
  if (result.status === 'occupied') throw portError(PORT);
  if (result.status === 'absent') await launchServer();
  const health = result.health ?? await waitForServer();
  const action = serverAction(health, { root, version: sourceVersion(root) });
  if (action === 'foreign') {
    console.warn(`Warning: DFDesigner is running from "${health.root}". Using it from "${root}". To run both, set "port" in config.local.json.`);
  } else if (action === 'restart') {
    if (!restart) {
      console.warn('DFDesigner is running older code; dfd open restarts it.');
      return;
    }
    await requestStop();
    await waitForStop();
    await launchServer();
    await waitForServer();
    console.warn('Restarted DFDesigner: code changed.');
  }
}

async function show(args) {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      project: { type: 'string' },
      subject: { type: 'string' },
      title: { type: 'string' },
      page: { type: 'boolean' },
      tag: { type: 'string' },
      'no-window': { type: 'boolean' },
      'explorer-manifest': { type: 'string' },
    },
  });
  if (positionals.length !== 1) throw new Error(usage);
  const absolute = await realpath(positionals[0]);
  const entry = await stat(absolute);
  if (!entry.isDirectory() && !entry.isFile()) throw new Error('Expected a folder or file.');
  const { 'no-window': noWindow, 'explorer-manifest': manifest, ...overrides } = values;
  const explorer = manifest ? JSON.parse(await readFile(manifest, 'utf8')) : undefined;
  const item = entry.isFile() ? path.basename(absolute) : undefined;
  await startServer({ restart: false });
  const response = await fetch(`${URL_BASE}/api/show`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      folder: entry.isDirectory() ? absolute : path.dirname(absolute),
      item,
      noWindow, explorer,
      ...overrides,
    }),
  });
  const result = await response.json();
  if (manifest && response.ok && !result.explorerRegistered) {
    throw new Error('Explorer actions require a current DFDesigner server. Run dfd open and retry.');
  }
  for (const note of result.notes ?? []) console.warn(note);
  if (result.pass) {
    // Standard output holds only the ID, which other tools read.
    console.log(result.pass.id);
    console.warn('In the sidebar: ' + sidebarPlace(result.pass));
    if (response.ok) {
      const link = boardLink(result.pass.id, item);
      console.warn(link && result.link === link ? 'Open in DFDesigner: ' + link : unsupportedLink);
    }
    const pass = result.pass;
    if (pass.formerProject) console.warn(`The owner renamed "${pass.formerProject}" to "${pass.project}". Use the new name.`);
    if (pass.ownerTitle) console.warn(`The owner named this board "${pass.ownerTitle}".`);
    if (!pass.colour && !pass.icon && !['Scratchpad', 'Orca chat'].includes(pass.project)) {
      const free = freeColours(await listProjects());
      console.warn(`"${pass.project}" has no colour. Set one with: dfd project "${pass.project}" --color "#RRGGBB"` +
        (free.length ? '. Different from the colours in use: ' + free.join(', ') : ''));
    }
  }
  if (!response.ok) throw new Error(result.pass ? 'Pass registered, but the viewer could not open. ' + result.error : result.error);
}

async function link(id) {
  if (!validBoardId(id)) throw new Error('Expected a 12-character lowercase hexadecimal pass ID.');
  const { status } = await checkHealth();
  if (status === 'occupied') throw portError(PORT);
  if (status !== 'ready') throw new Error('Open DFDesigner from the Start menu and retry.');
  const response = await fetch(`${URL_BASE}/api/link?id=${id}`);
  const result = await response.json();
  if (!response.ok && result.error !== 'Not found') throw new Error(result.error);
  if (!response.ok || result.link !== boardLink(id) || result.pass?.id !== id) throw new Error(unsupportedLink);
  console.warn('In the sidebar: ' + sidebarPlace(result.pass));
  console.log(result.link);
}

async function listProjects() {
  const response = await fetch(`${URL_BASE}/api/projects`);
  return (await response.json()).projects;
}

function printProject({ name, color, ground, aliases, source, icon }) {
  console.log(`${name}  ${color}  ${ground}  aliases: ${aliases.join(', ')}  (${source})  icon: ${icon ?? 'none'}`);
}

async function project(args) {
  let change;
  if (args.length) {
    const { values, positionals } = parseArgs({
      args,
      allowPositionals: true,
      options: {
        color: { type: 'string' },
        ground: { type: 'string' },
        alias: { type: 'string', multiple: true },
        icon: { type: 'string' },
        'no-icon': { type: 'boolean' },
        clear: { type: 'boolean' },
      },
    });
    const { alias, icon, 'no-icon': noIcon, ...flags } = values;
    if (positionals.length !== 1 || !Object.keys(values).length) throw new Error(usage);
    change = { name: positionals[0], ...flags };
    if (alias !== undefined) change.aliases = alias;
    if (icon !== undefined) change.icon = path.resolve(icon);
    if (noIcon !== undefined) change.noIcon = noIcon;
    const error = projectError(change);
    if (error) throw new Error(error);
  }
  await startServer({ restart: false });
  const response = await fetch(`${URL_BASE}/api/projects`, change && {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(change),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  if (change) {
    if (result.project) printProject(result.project);
    if (change.color !== undefined) {
      const near = similarColour(change.color, (await listProjects()).filter(entry => entry.name !== result.project.name));
      if (near) console.warn(`This is nearly the same as ${near.name} (${near.color}). Choose another colour unless the owner picked this one.`);
    }
  } else {
    result.projects.forEach(printProject);
  }
}

async function language([value, ...rest]) {
  if (rest.length || (value !== undefined && !['system', 'en', 'zh-CN'].includes(value))) throw new Error(usage);
  await startServer({ restart: false });
  const response = await fetch(`${URL_BASE}/api/state`, value && {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ field: 'language', value }),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  console.log(result.language);
}

// The viewer follows the Windows display language, which Node does not report.
function windowsLanguage() {
  try {
    return execFileSync('powershell.exe', ['-NoProfile', '-Command', '(Get-UICulture).Name'], {
      encoding: 'utf8', windowsHide: true, timeout: 10_000,
    }).trim();
  } catch {
    return Intl.DateTimeFormat().resolvedOptions().locale;
  }
}

async function guide([value, ...rest]) {
  if (rest.length || (value !== undefined && !languages.includes(value))) throw new Error(usage);
  let choice = value;
  if (!choice) {
    await startServer({ restart: false });
    const response = await fetch(`${URL_BASE}/api/state`);
    if (!response.ok) throw new Error('Could not read the DFDesigner language.');
    const { language: setting } = await response.json();
    choice = languages.includes(setting) ? setting : resolveLanguage(setting, [windowsLanguage()]);
  }
  const folder = fileURLToPath(new URL(`../guide/${choice}`, import.meta.url));
  await show([folder, '--project', 'DFDesigner', '--subject', '']);
}

async function stop() {
  const { status } = await checkHealth();
  if (status === 'absent') return;
  if (status === 'occupied') throw portError(PORT);
  if (status === 'starting') await waitForServer();
  await requestStop();
}

async function openViewer() {
  await startServer({ restart: true });
  const response = await fetch(`${URL_BASE}/api/open`, { method: 'POST' });
  if (!response.ok) {
    const result = await response.json();
    throw new Error(result.error ?? 'Could not open DFDesigner.');
  }
}

try {
  const [command, ...args] = process.argv.slice(2);
  if (command === 'show') await show(args);
  else if (command === 'link' && args.length === 1) await link(args[0]);
  else if (command === 'picks' && args.length === 1) {
    const absolute = await realpath(args[0]);
    const entry = await stat(absolute);
    console.log(await picks(entry.isDirectory() ? absolute : path.dirname(absolute), entry.isFile() ? path.basename(absolute) : undefined));
  }
  else if (command === 'imports' && args.length === 0) {
    await startServer({ restart: false });
    const response = await fetch(`${URL_BASE}/api/imports`);
    if (!response.ok) throw new Error('Could not list imported pages.');
    for (const entry of (await response.json()).imports) console.log(entry.path + '\t' + entry.name);
  }
  else if (command === 'project') await project(args);
  else if (command === 'language') await language(args);
  else if (command === 'guide') await guide(args);
  else if (command === 'open' && args.length === 0) await openViewer();
  else if (command === 'stop' && args.length === 0) await stop();
  else throw new Error(usage);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
