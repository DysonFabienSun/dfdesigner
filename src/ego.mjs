import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { EGO_PROFILE, URL_BASE } from './config.mjs';

export const EGO = 'C:/Program Files/Citro Labs/ego lite/Application/ego.exe';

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

function runWindowHelper(...args) {
  const child = spawn('pwsh', [
    '-NoProfile', '-NonInteractive', '-File',
    fileURLToPath(new URL('./activate-window.ps1', import.meta.url)),
    '-Profile', EGO_PROFILE,
    '-Icon', fileURLToPath(new URL('../assets/icon/dfdesigner.ico', import.meta.url)),
    ...args,
  ], { windowsHide: true, stdio: ['ignore', 'inherit', 'inherit'] });
  child.on('error', error => console.error('Could not run the Ego window helper:', error.message));
}

export function activateEgo() {
  runWindowHelper();
}

export function setEgoIcon() {
  runWindowHelper('-IconOnly');
}
