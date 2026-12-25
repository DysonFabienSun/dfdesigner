import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { BROWSER } from '../src/browser.mjs';
import { externalUrl, openExternal } from '../src/external.mjs';

test('externalUrl normalizes only absolute HTTP and HTTPS URLs within the limit', () => {
  assert.equal(externalUrl('http://EXAMPLE.com'), 'http://example.com/');
  assert.equal(externalUrl('https://example.com/a?b=1'), 'https://example.com/a?b=1');
  const limit = 'https://example.com/'.padEnd(8192, 'a');
  assert.equal(externalUrl(limit), limit);
  for (const value of [
    undefined, null, {}, 42, '', 'https://', 'javascript:alert(1)', 'file:///C:/x',
    'mailto:review@example.com', '/board.html', limit + 'a',
  ]) {
    assert.equal(externalUrl(value), null, String(value));
  }
});

test('openExternal passes only the URL to Ego and waits for spawn', async t => {
  unsetLog(t);
  const href = 'https://example.com/a?b=1';
  const child = new EventEmitter();
  child.unref = t.mock.fn();
  const spawnImpl = t.mock.fn(() => child);
  const opening = openExternal(href, { spawnImpl });
  assert.equal(spawnImpl.mock.callCount(), 1);
  assert.deepEqual(spawnImpl.mock.calls[0].arguments, [BROWSER, [href], { detached: true, stdio: 'ignore' }]);
  assert.equal(child.unref.mock.callCount(), 0);
  child.emit('spawn');
  await opening;
  assert.equal(child.unref.mock.callCount(), 1);
});

test('openExternal rejects when Ego fails to spawn', async t => {
  unsetLog(t);
  const child = new EventEmitter();
  const opening = openExternal('https://example.com/', { spawnImpl: () => child });
  child.emit('error', Object.assign(new Error('Ego missing'), { code: 'ENOENT' }));
  await assert.rejects(opening, { code: 'ENOENT' });
});

test('openExternal appends to the test log without spawning Ego', async t => {
  unsetLog(t);
  const scratch = path.resolve('.scratch/2026-12-12-017-external-links');
  await mkdir(scratch, { recursive: true });
  const folder = await mkdtemp(path.join(scratch, 'unit-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  const log = path.join(folder, 'opened.txt');
  process.env.DFD_EXTERNAL_OPEN_LOG = log;
  const spawnImpl = t.mock.fn();
  await openExternal('https://example.com/one', { spawnImpl });
  await openExternal('https://example.com/two', { spawnImpl });
  assert.equal(await readFile(log, 'utf8'), 'https://example.com/one\nhttps://example.com/two\n');
  assert.equal(spawnImpl.mock.callCount(), 0);
});

function unsetLog(t) {
  const log = process.env.DFD_EXTERNAL_OPEN_LOG;
  delete process.env.DFD_EXTERNAL_OPEN_LOG;
  t.after(() => {
    if (log === undefined) delete process.env.DFD_EXTERNAL_OPEN_LOG;
    else process.env.DFD_EXTERNAL_OPEN_LOG = log;
  });
}
