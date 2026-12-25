import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { serverAction, sourceVersion } from '../src/version.mjs';

test('hashes sorted relative paths and bytes, independent of root and creation order', async t => {
  const root = await mkdtemp(path.join(tmpdir(), 'dfd-version-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const first = path.join(root, 'first');
  const second = path.join(root, 'second');
  await mkdir(path.join(first, 'ui'), { recursive: true });
  await mkdir(path.join(second, 'ui'), { recursive: true });
  await writeFile(path.join(first, 'ui', 'app.js'), 'abc');
  await writeFile(path.join(first, 'ui.css'), 'def');
  await writeFile(path.join(second, 'ui.css'), 'def');
  await writeFile(path.join(second, 'ui', 'app.js'), 'abc');

  const expected = createHash('sha256').update('ui.css\0defui/app.js\0abc').digest('hex').slice(0, 12);
  assert.equal(sourceVersion(first), expected);
  assert.equal(sourceVersion(second), expected);
  await writeFile(path.join(second, 'ui', 'app.js'), 'abd');
  assert.notEqual(sourceVersion(second), expected);
  await writeFile(path.join(second, 'ui', 'app.js'), 'abc');
  await writeFile(path.join(second, 'ui', 'extra.js'), '');
  assert.notEqual(sourceVersion(second), expected);
});

test('selects an action based on the running server root and version', () => {
  const local = { root: '/checkout/src/', version: 'current' };
  assert.equal(serverAction(local, local), 'use');
  assert.equal(serverAction({ ...local, version: 'old' }, local), 'restart');
  assert.equal(serverAction({ root: local.root }, local), 'restart');
  assert.equal(serverAction({ root: '/other/src/', version: 'old' }, local), 'foreign');
  assert.equal(serverAction({ root: '/other/src/' }, local), 'foreign');
  assert.equal(serverAction({}, local), 'restart');
});

test('the package, its lock file and the release have the same version', async t => {
  const read = async name => JSON.parse(await readFile(new URL('../' + name, import.meta.url), 'utf8')).version;
  const version = await read('package.json');
  assert.equal(await read('package-lock.json'), version);
  // The release folder is not part of the zip.
  const release = await read('release/release.json').catch(error => {
    if (error.code !== 'ENOENT') throw error;
  });
  if (release === undefined) return t.diagnostic('No release folder here.');
  assert.equal(release, version);
});
