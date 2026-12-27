import { stat } from 'node:fs/promises';
import path from 'node:path';
import { passPath, safePassFile } from './pass.mjs';

export async function versionFile(versions, version, folder, relative) {
  const target = passPath(folder, relative);
  const current = target.status === 200 ? await safePassFile(folder, relative) : target;
  if (current.status !== 200 && current.status !== 404) return current;
  const key = target.status === 200
    ? path.relative(folder, target.path).split(path.sep).map(encodeURIComponent).join('/') : '';
  const stored = Object.hasOwn(version.files, key) && version.files[key];
  if (stored?.hash) {
    const file = versions.blobPath(stored.hash);
    const info = await stat(file).catch(error => {
      if (error.code !== 'ENOENT') throw error;
    });
    if (info?.isFile()) return { status: 200, archived: { status: 200, path: file, size: info.size } };
  }
  return current;
}
