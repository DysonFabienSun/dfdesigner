import { spawn } from 'node:child_process';
import { appendFile } from 'node:fs/promises';
import { BROWSER } from './browser.mjs';

export function externalUrl(value) {
  if (typeof value !== 'string' || value.length > 8192) return null;
  const url = URL.parse(value);
  return url?.protocol === 'http:' || url?.protocol === 'https:' ? url.href : null;
}

export async function openExternal(href, { spawnImpl = spawn } = {}) {
  const log = process.env.DFD_EXTERNAL_OPEN_LOG;
  if (log) return appendFile(log, href + '\n');

  await new Promise((resolve, reject) => {
    const child = spawnImpl(BROWSER, [href], { detached: true, stdio: 'ignore' });
    child.once('error', reject);
    child.once('spawn', () => {
      child.unref();
      resolve();
    });
  });
}
