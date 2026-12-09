import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, stat, utimes, writeFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { createItemTimes, generatedAt } from '../src/items.mjs';

test('uses the earlier of creation and modification time', () => {
  const created = Date.parse('2026-12-09T10:00:00Z');
  const modified = Date.parse('2026-12-08T09:00:00Z');
  assert.equal(generatedAt({ birthtimeMs: created, mtimeMs: modified }), '2026-12-08T09:00:00.000Z');
  assert.equal(generatedAt({ birthtimeMs: modified, mtimeMs: created }), '2026-12-08T09:00:00.000Z');
  assert.equal(generatedAt({ birthtimeMs: 0, mtimeMs: created }), '2026-12-09T10:00:00.000Z');
});

test('stores the first time once and keeps it when the file is rewritten', async t => {
  const scratch = path.resolve('.scratch/2026-12-09-007');
  await mkdir(scratch, { recursive: true });
  const root = await mkdtemp(path.join(scratch, 'items-'));
  t.after(() => rm(root, { force: true, recursive: true }));
  const data = path.join(root, 'data');
  const pass = path.join(root, 'pass');
  await mkdir(data);
  await mkdir(pass);
  const board = path.join(pass, 'Board.html');
  await writeFile(board, '<p>one</p>');
  const earlier = new Date('2026-01-02T03:04:05Z');
  await utimes(board, earlier, earlier);

  const times = createItemTimes(data);
  const first = await times.record('abc123abc123', pass, ['Board.html', 'gone.png']);
  assert.deepEqual(first, { 'Board.html': earlier.toISOString() });

  await writeFile(board, '<p>two</p>');
  assert.ok((await stat(board)).mtimeMs > earlier.getTime());
  // Lookup is case-insensitive on the file name, like pass items.
  assert.deepEqual(await createItemTimes(data).record('abc123abc123', pass, ['board.html']),
    { 'board.html': earlier.toISOString() });
});
