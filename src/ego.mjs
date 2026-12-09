import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DATA_DIR, URL_BASE } from './config.mjs';

export const EGO = 'C:/Program Files/Citro Labs/ego lite/Application/ego.exe';
const profile = path.join(DATA_DIR, 'ego-profile');

export function passRoute(id, item) {
  return '#/pass/' + id + (item ? '/' + encodeURIComponent(item) : '');
}

export function launchEgo(show) {
  const child = spawn(EGO, [
    '--app=' + URL_BASE + '/' + passRoute(show.id, show.item),
    '--user-data-dir=' + profile,
  ], { detached: true, stdio: 'ignore' });
  child.unref();
  return child;
}

export function activateEgo() {
  const child = spawn('pwsh', [
    '-NoProfile', '-NonInteractive', '-File',
    fileURLToPath(new URL('./activate-window.ps1', import.meta.url)),
    '-Profile', profile,
  ], { windowsHide: true, stdio: ['ignore', 'inherit', 'inherit'] });
  child.on('error', error => console.error('Could not activate Ego:', error.message));
}
