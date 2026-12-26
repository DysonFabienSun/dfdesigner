import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { createState } from '../src/state.mjs';

async function fixture(t) {
  const scratch = path.resolve('.scratch/2026-12-12-018-sidebar');
  await mkdir(scratch, { recursive: true });
  const data = await mkdtemp(path.join(scratch, 'state-'));
  t.after(() => rm(data, { force: true, recursive: true }));
  return { state: createState(data), file: path.join(data, 'state.json') };
}

test('new and legacy sidebar state default to an empty order', async t => {
  const { state, file } = await fixture(t);
  const empty = { starred: [], hidden: [], expanded: [], collapsed: [], order: [], header: 'expanded', language: 'system', screenSizes: true, versionHistory: true, theme: 'dark', sort: 'project', recentCount: 5, sidebarWidth: 300 };
  assert.deepEqual(await state.read(), empty);
  await writeFile(file, JSON.stringify({ starred: ['p1'], hidden: [], expanded: [], collapsed: ['project:One'] }));
  assert.deepEqual(await state.read(), { ...empty, starred: ['p1'], collapsed: ['project:One'] });
});

test('validates order size, names and control characters', async t => {
  const { state, file } = await fixture(t);
  for (const invalid of [undefined, 'One', {}, [''], [' '], [4], ['a'.repeat(201)], ['a\n'], ['b\u0085c'],
    ['a\u2028b'], Array(1), Array(1001).fill('One')]) {
    assert.equal(await state.setOrder(invalid), null);
  }
  await assert.rejects(readFile(file), { code: 'ENOENT' });
  const maximum = Array.from({ length: 1000 }, (_, index) => String(index).padStart(200, 'a'));
  assert.deepEqual((await state.setOrder(maximum)).order, maximum);
});

test('trims and deduplicates order while set fields still persist', async t => {
  const { state, file } = await fixture(t);
  await Promise.all([
    state.set('starred', 'p1', true),
    state.set('hidden', 'p2', true),
    state.setOrder([' Two ', 'One', 'Two', 'one']),
    state.set('expanded', 'project:One', true),
    state.set('collapsed', 'project:Two', true),
    state.set('hidden', 'p2', false),
  ]);
  assert.equal(await state.set('order', 'Two', true), null);
  const saved = { starred: ['p1'], hidden: [], expanded: ['project:One'], collapsed: ['project:Two'], order: ['Two', 'One', 'one'], header: 'expanded', language: 'system', screenSizes: true, versionHistory: true, theme: 'dark', sort: 'project', recentCount: 5, sidebarWidth: 300 };
  assert.deepEqual(JSON.parse(await readFile(file, 'utf8')), saved);
  assert.deepEqual(await state.read(), saved);
});

test('stores the header fold, reads unknown values as expanded and keeps other fields', async t => {
  const { state, file } = await fixture(t);
  const legacy = { starred: ['p1'], hidden: ['p2'], expanded: [], collapsed: [], order: ['One'] };
  await writeFile(file, JSON.stringify(legacy));
  assert.equal((await state.read()).header, 'expanded');

  for (const invalid of [undefined, 'folded', true, ['compact']]) assert.equal(await state.setHeader(invalid), null);
  assert.deepEqual(JSON.parse(await readFile(file, 'utf8')), legacy);

  await state.setHeader('compact');
  assert.deepEqual(JSON.parse(await readFile(file, 'utf8')), { ...legacy, header: 'compact', language: 'system', screenSizes: true, versionHistory: true, theme: 'dark', sort: 'project', recentCount: 5, sidebarWidth: 300 });
  await state.set('starred', 'p3', true);
  assert.equal((await state.read()).header, 'compact');
  assert.deepEqual((await state.setHeader('expanded')).starred, ['p1', 'p3']);

  await writeFile(file, JSON.stringify({ ...legacy, header: 'tall' }));
  assert.equal((await state.read()).header, 'expanded');
});

test('stores the language and reads unknown values as system', async t => {
  const { state, file } = await fixture(t);
  assert.equal((await state.read()).language, 'system');
  for (const invalid of [undefined, 'fr', 'zh', ['en']]) assert.equal(await state.setLanguage(invalid), null);
  await state.setHeader('compact');
  assert.equal((await state.setLanguage('zh-CN')).header, 'compact');
  assert.equal((await state.read()).language, 'zh-CN');
  assert.equal((await state.setLanguage('system')).language, 'system');
  await writeFile(file, JSON.stringify({ language: 'fr' }));
  assert.equal((await state.read()).language, 'system');
});


test('validates and persists sidebar preferences with safe legacy defaults', async t => {
  const { state, file } = await fixture(t);
  const values = { screenSizes: false, versionHistory: false, theme: 'light', sort: 'time', recentCount: 20, sidebarWidth: 520 };
  for (const [field, value] of Object.entries(values)) await state.setPreference(field, value);
  for (const [field, value] of Object.entries(values)) assert.equal((await state.read())[field], value);
  for (const [field, value] of [['theme', 'blue'], ['screenSizes', 'false'], ['versionHistory', 0], ['sort', 1], ['recentCount', 0],
    ['recentCount', 21], ['recentCount', 1.5], ['sidebarWidth', 239], ['sidebarWidth', 521]]) {
    assert.equal(await state.setPreference(field, value), null);
  }
  await writeFile(file, JSON.stringify({ theme: 'blue', recentCount: null, sidebarWidth: '300' }));
  const saved = await state.read();
  assert.equal(saved.theme, 'dark');
  assert.equal(saved.recentCount, 5);
  assert.equal(saved.sidebarWidth, 300);
});
