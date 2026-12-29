import { execFile, spawn } from 'node:child_process';
import { mkdir, open } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { APP_ID, DATA_DIR, URL_BASE, DFSHELL_PATH } from './config.mjs';
import { writeAtomic } from './storage.mjs';
import { createState } from './state.mjs';
import { resolvedTheme } from './theme.mjs';

const run = promisify(execFile);
export const DFSHELL = DFSHELL_PATH;
export const WINDOW_APP_ID = APP_ID;
const windowDir = path.join(DATA_DIR, 'dfshell');
export const manifestPath = path.join(windowDir, WINDOW_APP_ID + '.json');
export const windowLog = path.join(windowDir, 'launch.log');

export function windowManifest(theme = 'dark', { waitForShow = false } = {}) {
  if (!/^[a-z0-9]+(?:\.[a-z0-9]+)+$/i.test(WINDOW_APP_ID) || WINDOW_APP_ID.length > 128) {
    throw new Error('DFD_DFSHELL_APP_ID must be a dot-separated Windows app ID.');
  }
  const url = new URL('/', URL_BASE);
  url.searchParams.set('dfd-window', WINDOW_APP_ID);
  // Only a plain open should pick the newest board before show events can arrive.
  if (waitForShow) url.hash = '/select';
  return {
    version: 1,
    id: WINDOW_APP_ID,
    title: 'DFDesigner',
    url: url.href,
    icon: fileURLToPath(new URL('../assets/icon/dfdesigner.ico', import.meta.url)),
    storageDir: path.join(windowDir, 'storage'),
    backend: { mode: 'attach', readyPath: '/api/health' },
    window: {
      titleBar: 'native',
      theme,
      captionColor: theme === 'light' ? '#ECEFF3' : '#0B0E13',
      textColor: theme === 'light' ? '#12181F' : '#EEF2F6',
      backgroundColor: theme === 'light' ? '#F6F8FA' : '#0B0E13',
      foregroundColor: theme === 'light' ? '#12181F' : '#EEF2F6',
    },
  };
}

function hostError(error, action) {
  if (error.code === 'ENOENT') {
    return new Error(`DFShell executable was not found at "${DFSHELL}". Install the pinned runtime or set DFD_DFSHELL_PATH.`);
  }
  const detail = error.stderr?.trim() || error.message;
  return new Error(`Could not ${action} DFShell: ${detail}`, { cause: error });
}

export async function startWindowHost(signal, options) {
  const manifest = windowManifest(await resolvedTheme((await createState(DATA_DIR).read()).theme), options);
  await mkdir(windowDir, { recursive: true });
  await writeAtomic(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
  try {
    await run(DFSHELL, ['--check', manifestPath], { windowsHide: true, timeout: 5000, signal });
  } catch (error) {
    signal?.throwIfAborted();
    throw hostError(error, 'validate the manifest with');
  }

  const log = await open(windowLog, 'a');
  try {
    if ((await log.stat()).size >= 1024 * 1024) await log.truncate();
    signal?.throwIfAborted();
    const child = spawn(DFSHELL, [manifestPath], {
      // windowsHide would also hide the native top-level window.
      detached: true,
      stdio: ['ignore', log.fd, log.fd],
    });
    await new Promise((resolve, reject) => {
      child.once('spawn', resolve);
      child.once('error', reject);
    });
    child.unref();
    return child;
  } catch (error) {
    throw hostError(error, 'launch');
  } finally {
    await log.close();
  }
}
