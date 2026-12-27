import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createImports } from '../src/imports.mjs';

async function store(t, log) {
  const folder = await mkdtemp(path.join(process.env.DFS_TEST_TEMP ?? tmpdir(), 'dfd-imports-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  return { folder, imports: createImports(folder, log) };
}

test('retains original bytes, deduplicates content and persists the new order', async t => {
  const { folder, imports } = await store(t);
  const bytes = Buffer.from('<h1>原稿</h1>');
  const first = await imports.add('first.HTML', bytes);
  const second = await imports.add('second.htm', Buffer.from('other'));
  assert.deepEqual(await readFile(first.path), bytes);
  assert.deepEqual((await imports.list()).map(entry => entry.id), [second.id, first.id]);
  const duplicate = await imports.add('another name.html', bytes);
  assert.equal(duplicate.id, first.id);
  assert.deepEqual((await createImports(folder).list()).map(entry => entry.id), [first.id, second.id]);
  for (const name of ['a.png', '../a.html', 'a\t.html']) {
    assert.deepEqual(await imports.add(name, bytes), { error: 'drop-html' });
  }
});

test('prunes an expired import after leaving and removes an import immediately on request', async t => {
  const { imports } = await store(t);
  const later = { lastShownAt: '2099-01-01T00:00:00.000Z' };
  const boards = Array.from({ length: 20 }, (_, i) => ({ ...later, id: 'board-' + i }));
  const item = await imports.add('page.html', Buffer.from('page'));
  assert.equal((await imports.prune(boards.slice(0, 19))).length, 1);
  assert.equal((await imports.prune(boards, item.id)).length, 1);
  await stat(item.path);
  assert.deepEqual(await imports.prune(boards, null), []);
  await assert.rejects(stat(item.path), { code: 'ENOENT' });
  const fresh = await imports.add('again.html', Buffer.from('page'));
  assert.equal(await imports.remove(fresh.id), true);
  assert.deepEqual(await imports.list(), []);
  await assert.rejects(stat(fresh.path), { code: 'ENOENT' });
});

test('drops and logs missing files and malformed records', async t => {
  const messages = [];
  const { folder, imports } = await store(t, message => messages.push(message));
  const item = await imports.add('page.html', Buffer.from('page'));
  await rm(item.path);
  assert.deepEqual(await imports.list(), []);
  await writeFile(path.join(folder, 'imports', 'index.json'), '[null,{"id":"invalid"}]');
  assert.deepEqual(await imports.list(), []);
  assert.equal(messages.length, 3);
});
