import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { createVersions, MAX_VERSION_FILE } from '../src/versions.mjs';

const id = '123456789abc';
const item = 'index.html';
const save = (store, bytes, options) => store.save(id, {
  item, paths: [[item, Buffer.from(bytes)]], initialTag: 'D4', ...options,
});

async function fixture(t, options) {
  const scratch = path.resolve('.scratch/2026-12-27-032-board-tools');
  await mkdir(scratch, { recursive: true });
  const dir = await mkdtemp(path.join(scratch, 'store-'));
  t.after(() => rm(dir, { force: true, recursive: true }));
  return { dir, store: createVersions(dir, options) };
}

test('keeps unopened changes in place and steps tags after a page has been opened', async t => {
  const { store } = await fixture(t);
  const first = await save(store, 'one');
  assert.equal(first.version.tag, 'D4');
  assert.equal((await save(store, 'one')).action, 'unchanged');
  const second = await save(store, 'two');
  assert.equal(second.action, 'updated');
  await store.markOpened(id, first.version.id);
  assert.equal((await store.list(id)).at(-1).opened, false);
  await store.markOpened(id, second.version.id);
  assert.equal((await save(store, 'three')).version.tag, 'D4b');
  assert.deepEqual((await store.list(id)).map(v => v.tag), ['D4', 'D4b']);
});

test('keeps picks with the earlier version and refuses older explicit tags', async t => {
  const { store } = await fixture(t);
  await save(store, 'one', { tag: 'D4b' });
  assert.equal((await save(store, 'two', { tag: 'D4b' })).action, 'updated');
  const picks = { Q1: 'a' };
  const next = await save(store, 'two', { tag: 'D4c', picks });
  assert.equal(next.clearPicks, true);
  assert.deepEqual((await store.list(id)).map(v => v.picks), [picks, {}]);
  assert.deepEqual(await save(store, 'four', { tag: 'd4b' }), { refused: 'Tag d4b is already used. Use D4d.' });
});

test('prunes the oldest eligible version and deletes unreferenced blobs', async t => {
  const { store, dir } = await fixture(t, { limit: 6 });
  await save(store, 'aaa', { tag: 'D4b' });
  await save(store, 'bbb', { tag: 'D4c' });
  await save(store, 'ccc', { tag: 'D4d' });
  assert.deepEqual((await store.list(id)).map(v => v.tag), ['D4c', 'D4d']);
  assert.equal((await readdir(path.join(dir, 'versions', 'blobs'))).length, 2);
  await assert.rejects(save(store, 'larger!', { tag: 'D4e' }), /storage is full/i);
  assert.deepEqual((await store.list(id)).map(v => v.tag), ['D4c', 'D4d']);
});

test('lists omitted files and reports missing or damaged history', async t => {
  const messages = [];
  const { store, dir } = await fixture(t, { log: message => messages.push(message) });
  const { version } = await save(store, '', {
    paths: [[item, Buffer.from('same')], ['script.js', Buffer.from('same')], ['movie.mp4', { size: MAX_VERSION_FILE + 1 }]],
  });
  assert.equal(version.files['movie.mp4'].hash, null);
  assert.equal(version.files[item].hash, version.files['script.js'].hash);
  const file = path.join(dir, 'versions', 'index.json');
  await rm(file);
  assert.deepEqual(await store.list(id), []);
  await writeFile(file, '{broken');
  assert.deepEqual(await store.list(id), []);
  assert.equal(messages.length, 2);
  assert.match(messages[0], /missing index/);
});

test('keeps the previous version if clearing picks fails', async t => {
  const { store } = await fixture(t);
  await save(store, 'old', { tag: 'D4' });
  await assert.rejects(save(store, 'new', {
    tag: 'D4b', picks: { Q1: 'a' }, resetPicks: () => { throw new Error('Cannot write selections'); },
  }), /Cannot write selections/);
  assert.deepEqual((await store.list(id)).map(version => version.tag), ['D4']);
});
