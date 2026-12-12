import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DATA_DIR, EGO_PROFILE, URL_BASE } from './config.mjs';

export const EGO = 'C:/Program Files/Citro Labs/ego lite/Application/ego.exe';
let iconKeeper;

export function passRoute(id, item) {
  return '#/pass/' + id + (item ? '/' + encodeURIComponent(item) : '');
}

export function egoLaunchArgs(show) {
  return [
    '--app=' + URL_BASE + '/' + (show ? passRoute(show.id, show.item) : ''),
    '--user-data-dir=' + EGO_PROFILE,
  ];
}

export function launchEgo(show) {
  const child = spawn(EGO, egoLaunchArgs(show), { detached: true, stdio: 'ignore' });
  child.unref();
  return child;
}

export function activateEgo(mode = 'focus') {
  const child = spawn('pwsh', [
    '-NoProfile', '-NonInteractive', '-File',
    fileURLToPath(new URL('./activate-window.ps1', import.meta.url)),
    '-Profile', EGO_PROFILE,
    '-Mode', mode,
  ], { windowsHide: true, stdio: ['ignore', 'inherit', 'inherit'] });
  child.on('error', error => console.error('Could not activate Ego:', error.message));
}

export function ensureIconKeeper() {
  if (iconKeeper) return;
  // On Windows, pwsh exits before executing the script when spawned detached.
  // The launcher starts the keeper in its own hidden console and waits for it.
  const child = spawn('pwsh', [
    '-NoProfile', '-NonInteractive', '-File',
    fileURLToPath(new URL('./icon-keeper.ps1', import.meta.url)),
    '-Profile', EGO_PROFILE,
    '-NodePath', process.execPath,
    '-RepoRoot', path.resolve(fileURLToPath(new URL('..', import.meta.url))),
    '-LogFile', path.join(DATA_DIR, 'icon-keeper.log'),
    '-Launch',
  ], { windowsHide: true, stdio: 'ignore' });
  iconKeeper = child;
  function clearKeeper() {
    if (iconKeeper === child) iconKeeper = undefined;
  }
  child.once('exit', clearKeeper);
  child.once('error', error => {
    clearKeeper();
    console.error('Could not start the Ego icon keeper:', error.message);
  });
  child.unref();
}
