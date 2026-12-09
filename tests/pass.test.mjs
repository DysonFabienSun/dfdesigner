import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { injectScript, inspectPass, passFileUrl, safePassFile } from '../src/pass.mjs';
import { URL_BASE } from '../src/config.mjs';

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

test('serves board-relative references within a wider root and rejects paths outside it', async t => {
  const { root } = await fixture(t);
  const library = path.join(root, 'DFDesign');
  const art = path.join(library, 'art');
  const subject = path.join(art, 'bots', 'dealer');
  const pass = path.join(subject, 'passes', 'Pass with spaces');
  const refs = path.join(subject, 'refs');
  await mkdir(pass, { recursive: true });
  await mkdir(refs);
  await writeFile(path.join(pass, 'board.html'), '');
  await writeFile(path.join(refs, 'avatar.png'), '');
  await writeFile(path.join(root, 'outside.png'), '');
  await symlink(root, path.join(library, 'external'), process.platform === 'win32' ? 'junction' : 'dir');
  const id = '1234567890ab';
  const url = passFileUrl({ path: pass, id }, { art, projects: path.join(root, 'projects'), gp: path.join(root, 'gp') }, 'board.html');
  assert.equal(url, '/p/1234567890ab/art/bots/dealer/passes/Pass%20with%20spaces/board.html');
  const ref = new URL('../../refs/avatar.png', 'http://127.0.0.1:47800' + url).pathname;
  assert.equal((await safePassFile(library, ref.slice(('/p/' + id + '/').length))).status, 200);
  assert.equal((await safePassFile(library, '..%2Foutside.png')).status, 403);
  assert.equal((await safePassFile(library, 'external/outside.png')).status, 403);
});

test('injects exactly one script before the closing body or at the end', () => {
  const script = `<script src="${URL_BASE}/inject.js"></script>`;
  assert.equal(injectScript('<body>Test</BODY>'), '<body>Test' + script + '</BODY>');
  assert.equal(injectScript('<p>Test</p>'), '<p>Test</p>' + script);
});
