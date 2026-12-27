import { execFile, spawn } from 'node:child_process';
import { appendFile, realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const selectScript = fileURLToPath(new URL('./select-in-explorer.ps1', import.meta.url));

// Darkroom owns these files. Only allow named outputs in the two published locations.
const published = /^rolls\/L\d+-[a-z0-9]+(?:-[a-z0-9]+)*\/steps\/(?:S\d+-[a-z][a-z0-9.]*\/results|summary\/final)(?:\/\d{2,} - [^<>:"/\\|?*\x00-\x1f]+\.tif)?$/;
const actionId = /^[a-zA-Z0-9_-]{1,64}$/;
const localDrive = /^[a-z]:[\\/]/i;

export async function explorerManifest(input) {
  if (!input || !Array.isArray(input.actions) || input.actions.length > 1000 ||
      typeof input.root !== 'string' || !path.isAbsolute(input.root)) {
    throw new Error('Expected a local Darkroom root and action list.');
  }
  const root = await realpath(input.root);
  if (process.platform === 'win32' && !localDrive.test(root)) {
    throw new Error('Explorer actions require a local drive.');
  }
  const seen = new Set();
  const actions = input.actions.map(action => {
    if (!action || !actionId.test(action.id) || typeof action.id !== 'string' || seen.has(action.id) ||
        typeof action.label !== 'string' || !action.label.trim() || action.label.length > 250) {
      throw new Error('Invalid Explorer action.');
    }
    const { id, label, relative } = action;
    if (typeof relative !== 'string' ||
        !(published.test(relative) || /^rolls\/L\d+-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(relative) ||
          /^cache\/[^<>:"/\\|?*\x00-\x1f]+\/[0-9a-f]{16}\.tif$/i.test(relative)) ||
        relative.split('/').some(part => part === '..' || part === '.' || /[. ]$/.test(part))) {
      throw new Error('Expected a roll directory or approved Darkroom output.');
    }
    seen.add(id);
    return { id, label, relative };
  });
  return { root, actions };
}

export async function explorerTarget(manifest, id) {
  const action = manifest?.actions.find(action => action.id === id);
  if (!action) throw new Error('Explorer action is unavailable. Reopen the board from Darkroom.');
  const candidate = path.join(manifest.root, action.relative);
  const target = await realpath(candidate).catch(() => null);
  const entry = target && await stat(target).catch(() => null);
  const select = /\.tif$/i.test(action.relative);
  // Do not follow redirected components, including directory junctions.
  if (target !== candidate || !(select ? entry?.isFile() : entry?.isDirectory())) {
    throw new Error('Explorer target is missing or moved. Refresh this board from Darkroom.');
  }
  return { target, select };
}

export async function openExplorer({ target, select, signal }) {
  const log = process.env.DFD_EXTERNAL_OPEN_LOG;
  if (log) return appendFile(log, target + '\n');
  if (process.platform !== 'win32') throw new Error('Explorer is available on Windows.');
  if (select) {
    const powershell = path.join(process.env.SystemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe');
    try {
      await run(powershell, ['-NoProfile', '-NonInteractive', '-Sta', '-ExecutionPolicy', 'Bypass', '-File', selectScript, '-Target', target],
        { windowsHide: true, timeout: 10000, signal });
    } catch {
      throw new Error('Explorer could not select the file.');
    }
    return;
  }
  const executable = path.join(process.env.SystemRoot, 'explorer.exe');
  const argument = '"' + target + '"';
  await new Promise((resolve, reject) => {
    const child = spawn(executable, [argument], {
      detached: true, stdio: 'ignore', windowsVerbatimArguments: true,
    });
    child.once('error', reject);
    child.once('spawn', () => {
      child.unref();
      resolve();
    });
  });
}
