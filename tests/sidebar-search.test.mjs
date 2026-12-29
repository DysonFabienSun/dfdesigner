import assert from 'node:assert/strict';
import test from 'node:test';
import { searchBoards } from '../src/ui/sidebar-search.js';

const now = new Date('2026-12-29T12:00:00Z');
const pass = (id, title, props = {}) => ({
  id, title, project: 'Studio', subject: 'Design/header-tools',
  lastShownAt: '2026-12-29T11:46:00Z', ...props,
});
const passes = [
  pass('later', 'd14b-page-frame'),
  pass('other', 'D140 New header'),
  pass('byTitle', 'D9 Version 14'),
  pass('exact', 'd014-folder-header', { ownerTitle: 'Header buttons', mark: 'updated' }),
  pass('page', 'd9-checkout', { pageTag: 'D6c' }),
  pass('plain', '06-recipes', { subject: '晚餐' }),
  pass('file', 'Report.html', { project: 'Imported', imported: true, mark: 'temporary' }),
];
const find = query => searchBoards(passes, query, { now, marked: new Set(['exact', 'file']) }).map(p => p.id);

test('exact board numbers come first, without picking up ages or longer numbers', () => {
  assert.deepEqual(find('D14'), ['exact', 'later']);
  assert.deepEqual(find('#14'), ['exact', 'later', 'byTitle']);
  assert.deepEqual(find('Ｄ１４ｂ'), ['later']);
  assert.deepEqual(find('6'), ['plain', 'page']);
  assert.deepEqual(find('d6c'), ['page']);
  assert.deepEqual(find('D9'), ['byTitle']);
});

test('search combines the displayed project, subject, title, tag, stamp and age', () => {
  assert.deepEqual(find('STUDIO › header tools · buttons D14'), ['exact']);
  assert.deepEqual(find('14m Updated'), ['exact']);
  assert.deepEqual(find('晚餐 rec'), ['plain']);
  assert.deepEqual(find('Imported temporary report'), ['file']);
  assert.deepEqual(find('Folder'), []);
  assert.deepEqual(find('header 14b'), ['later']);
  assert.deepEqual(find('unmatched'), []);
  assert.deepEqual(find('#'), []);
});
