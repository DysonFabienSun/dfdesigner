import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { injectScript, inspectPass, safePassFile } from '../src/pass.mjs';

async function fixture(t) {
  const base = path.resolve('.scratch/2026-12-09-001');
  await mkdir(base, { recursive: true });
  const root = await mkdtemp(path.join(base, 'pass-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const pass = path.join(root, 'board');
  await mkdir(path.join(pass, 'assets'), { recursive: true });
  await mkdir(path.join(pass, '.dfd'));
  for (const file of ['board.HTML', 'Zebra.gif', 'apple.png', 'notes.txt', 'assets/logo.png', '.dfd/snapshot.png']) {
    await writeFile(path.join(pass, file), '');
  }
  return { root, pass };
}

test('lists only supported top-level files and applies pass.yaml titles and order', async t => {
  const { pass } = await fixture(t);
  await writeFile(path.join(pass, 'pass.yaml'), 'title: Demo\nitems:\n  - file: Zebra.gif\n    title: Zebra\n  - file: missing.png\n');
  const result = await inspectPass(pass);
  assert.equal(result.title, 'Demo');
  assert.deepEqual(result.items.map(({ file, title }) => [file, title]),
    [['Zebra.gif', 'Zebra'], ['apple.png', 'apple.png'], ['board.HTML', 'board.HTML']]);
});

test('ignores invalid pass.yaml and reports a notice', async t => {
  const { pass } = await fixture(t);
  await writeFile(path.join(pass, 'pass.yaml'), 'items: [');
  const result = await inspectPass(pass);
  assert.equal(result.notice, 'Invalid pass.yaml');
  assert.deepEqual(result.items.map(item => item.file), ['apple.png', 'board.HTML', 'Zebra.gif']);
});

test('returns 403 for escaped paths and external directory links', async t => {
  const { root, pass } = await fixture(t);
  await writeFile(path.join(root, 'secret.txt'), 'synthetic');
  await symlink(root, path.join(pass, 'external'), process.platform === 'win32' ? 'junction' : 'dir');
  assert.equal((await safePassFile(pass, '..%2F..%2Fsecret.txt')).status, 403);
  assert.equal((await safePassFile(pass, '..%5Csecret.txt')).status, 403);
  assert.equal((await safePassFile(pass, 'external/secret.txt')).status, 403);
  assert.equal((await safePassFile(pass, 'assets/logo.png')).status, 200);
});

test('injects exactly one script before the closing body or at the end', () => {
  const script = '<script src="/inject.js"></script>';
  assert.equal(injectScript('<body>Test</BODY>'), '<body>Test' + script + '</BODY>');
  assert.equal(injectScript('<p>Test</p>'), '<p>Test</p>' + script);
});
