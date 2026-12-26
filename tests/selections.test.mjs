import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { getSelections, setText, toggleSelection } from '../src/selections.mjs';

async function fixture(t) {
  const scratch = path.resolve('.scratch/2026-12-09-001');
  await mkdir(scratch, { recursive: true });
  const folder = await mkdtemp(path.join(scratch, 'selection-'));
  t.after(() => rm(folder, { force: true, recursive: true }));
  return folder;
}

test('selects, restores, replaces and clears an option while keeping the file', async t => {
  const folder = await fixture(t);
  const item = 'board.html';
  assert.deepEqual(await getSelections(folder, item), {});
  assert.deepEqual(await toggleSelection(folder, item, 'Q1', 'a'), { Q1: 'a' });
  assert.deepEqual(await toggleSelection(folder, item, 'Q1', 'b'), { Q1: 'b' });
  assert.deepEqual(await getSelections(folder, item), { Q1: 'b' });
  const yaml = path.join(folder, 'selections.yaml');
  assert.match(await readFile(yaml, 'utf8'), /^# Written by DFDesigner\. Run .* for the final answers\. The owner's chat reply overrides them\.\nupdated: .+\nboard\.html:\n  Q1: b\n$/);
  assert.deepEqual(await toggleSelection(folder, item, 'Q1', 'b'), {});
  assert.doesNotMatch(await readFile(yaml, 'utf8'), /board\.html|Q1/);
});

test('preserves other items and questions across concurrent writes', async t => {
  const folder = await fixture(t);
  await Promise.all([
    toggleSelection(folder, 'board.html', 'Q1', 'b'),
    toggleSelection(folder, 'board.html', 'Q2', 'a'),
    toggleSelection(folder, 'other.htm', 'Q1', 'c'),
  ]);
  assert.deepEqual(await getSelections(folder, 'board.html'), { Q1: 'b', Q2: 'a' });
  assert.deepEqual(await toggleSelection(folder, 'board.html', 'Q1', 'b'), { Q2: 'a' });
  assert.deepEqual(await getSelections(folder, 'other.htm'), { Q1: 'c' });
});

test('records, clears and replaces a denied question', async t => {
  const folder = await fixture(t);
  const item = 'board.html';
  const yaml = path.join(folder, 'selections.yaml');

  assert.deepEqual(await toggleSelection(folder, item, 'Q2', 'deny'), { Q2: 'deny' });
  assert.deepEqual(await getSelections(folder, item), { Q2: 'deny' });
  assert.match(await readFile(yaml, 'utf8'), /^  Q2: deny$/m);

  assert.deepEqual(await toggleSelection(folder, item, 'Q2', 'deny'), {});
  assert.doesNotMatch(await readFile(yaml, 'utf8'), /Q2:/);

  await toggleSelection(folder, item, 'Q2', 'deny');
  assert.deepEqual(await toggleSelection(folder, item, 'Q2', 'a'), { Q2: 'a' });
  assert.deepEqual(await getSelections(folder, item), { Q2: 'a' });
});

test('keeps typed text beside an option, and each survives a change to the other', async t => {
  const folder = await fixture(t);
  const item = 'board.html';
  const yaml = path.join(folder, 'selections.yaml');
  const text = '两行：yes\n"no": # not a comment';

  assert.deepEqual(await setText(folder, item, 'Q1', '  ' + text + '\n'), { Q1: { text } });
  assert.deepEqual(await getSelections(folder, item), { Q1: { text } });
  assert.deepEqual(await toggleSelection(folder, item, 'Q1', 'deny'), { Q1: { option: 'deny', text } });
  assert.deepEqual(await toggleSelection(folder, item, 'Q1', 'b'), { Q1: { option: 'b', text } });
  assert.deepEqual(await getSelections(folder, item), { Q1: { option: 'b', text } });
  assert.deepEqual(await toggleSelection(folder, item, 'Q1', 'b'), { Q1: { text } });
  await toggleSelection(folder, item, 'Q1', 'a');
  assert.deepEqual(await setText(folder, item, 'Q1', ' '), { Q1: 'a' });
  assert.match(await readFile(yaml, 'utf8'), /^  Q1: a$/m);
  await toggleSelection(folder, item, 'Q1', 'a');
  assert.deepEqual(await setText(folder, item, 'Q2', ''), {});
});


test('clicking a saved default keeps it saved', async t => {
  const folder = await fixture(t);
  await toggleSelection(folder, 'board.html', 'Q1', 'b', true);
  assert.deepEqual(await toggleSelection(folder, 'board.html', 'Q1', 'b', true), { Q1: 'b' });
});
