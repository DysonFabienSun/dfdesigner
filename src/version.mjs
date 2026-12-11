import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';

function sourceFiles(srcDir, prefix = '') {
  const files = [];
  for (const entry of readdirSync(srcDir + '/' + prefix, { withFileTypes: true })) {
    const name = prefix + entry.name;
    if (entry.isDirectory()) files.push(...sourceFiles(srcDir, name + '/'));
    else if (entry.isFile()) files.push(name);
  }
  return files;
}

export function sourceVersion(srcDir) {
  const hash = createHash('sha256');
  for (const name of sourceFiles(srcDir).sort()) {
    hash.update(name + '\0').update(readFileSync(srcDir + '/' + name));
  }
  return hash.digest('hex').slice(0, 12);
}

export function serverAction(health, local) {
  if (health.root !== undefined && health.root !== local.root) return 'foreign';
  return health.version === local.version ? 'use' : 'restart';
}
