import assert from 'node:assert/strict';
import test from 'node:test';
import { dismissCards, groupBy, projectBoards, readCards, recentBoards, recentView, timeGroups } from '../src/ui/sidebar-groups.js';
import { fitRecentCount } from '../src/ui/sidebar-resize.js';

test('project limits retain selected, starred and new boards beyond the newest eight', () => {
  const passes = Array.from({ length: 15 }, (_, index) => ({ id: String(index), project: 'One' }));
  const context = { chosen: '10', starred: new Set(['11']), marked: new Set(['12']) };
  assert.equal(projectBoards(passes, context, true).length, 11);
  assert.deepEqual(projectBoards(passes, context, false).map(pass => pass.id), ['10', '11', '12']);
  assert.equal(projectBoards(passes, context, true, true).length, 15);
  assert.equal(groupBy(passes, 'project').size, 1);
});

test('Recent puts starred boards first and keeps unread ones without using up its places', () => {
  const passes = Array.from({ length: 30 }, (_, index) => ({ id: String(index), lastShownAt: new Date(2026, 11, 30 - index).toISOString() }));
  passes[25].mark = 'unread';
  passes[27].mark = 'unread';
  passes[27].recentAt = new Date(2026, 11, 31).toISOString();
  const ids = recentBoards(passes, new Set(['28', '3'])).map(pass => pass.id);
  assert.deepEqual(ids.slice(0, 4), ['3', '28', '27', '0']);
  assert.equal(ids.at(-1), '25');
  assert.equal(ids.length, 24);
  // Read again, the pulled board keeps its place and counts like any other.
  delete passes[27].mark;
  assert.equal(recentBoards(passes, new Set())[0].id, '27');
});

test('time groups use local calendar days across a month boundary and sort newest first', () => {
  const now = new Date(2026, 11, 1, 0, 30);
  const dates = [new Date(2026, 10, 28), new Date(2026, 10, 30, 23, 59), now];
  const groups = timeGroups(dates.map((date, index) => ({ id: index, lastShownAt: date.toISOString() })), now);
  assert.deepEqual(groups.map(group => group.label), ['today', 'yesterday', '2026-11-28']);
});

test('Recent reserves slots even when there are no cards to fill them', () => {
  assert.equal(fitRecentCount(700, 20), 6);
  assert.equal(fitRecentCount(700, 5, 2), 5);
  assert.equal(fitRecentCount(900, 8, 0), 8);
  assert.equal(fitRecentCount(200, 5), 0);
});

test('Dismiss read keeps pins, the open board and badges, without backfilling from history', () => {
  const passes = Array.from({ length: 32 }, (_, id) => ({
    id: String(id), lastShownAt: new Date(2026, 11, 30 - id).toISOString(),
  }));
  for (const [index, mark] of ['new', 'updated', 'unread', 'temporary'].entries()) passes[index].mark = mark;
  const before = structuredClone(passes);
  const starred = new Set(['6']);
  const dismissed = new Map();
  const recent = () => recentView(passes, starred, dismissed).cards;
  dismissCards(readCards(recent(), starred, '5'), dismissed);
  assert.deepEqual(recent().map(p => p.id), ['6', '0', '1', '2', '3', '5']);
  assert.deepEqual(passes, before);
  delete passes[0].mark;
  assert.ok(recent().includes(passes[0]));
  dismissCards(readCards(recent(), starred, '5'), dismissed);
  assert.deepEqual(recent().map(p => p.id), ['6', '1', '2', '3', '5']);
  passes[7].lastShownAt = '2027-01-01T00:00:00Z';
  passes[8].recentAt = '2027-01-02T00:00:00Z';
  passes[8].mark = 'unread';
  assert.deepEqual(recent().slice(0, 3).map(p => p.id), ['6', '8', '7']);
  delete passes[8].mark;
  assert.ok(recent().includes(passes[8]));
  starred.add('9');
  assert.ok(recent().includes(passes[9]));
});

test('individual dismissal removes just the card, keeping its badge and history available', () => {
  const passes = ['new', 'updated', 'unread', undefined].map((mark, index) => ({
    id: String(index), lastShownAt: '2026-12-29T10:00:00Z', mark,
  }));
  const saved = structuredClone(passes);
  const dismissed = new Map();
  for (const pass of passes) {
    dismissCards([pass], dismissed);
    const { cards, marked } = recentView(passes, new Set(), dismissed);
    assert.deepEqual(cards, passes.slice(dismissed.size));
    assert.deepEqual(marked, new Set(['0', '1', '2']));
    assert.deepEqual(passes, saved);
  }
  const restored = new Map(JSON.parse(JSON.stringify([...dismissed])));
  passes[1].lastShownAt = '2026-12-29T11:00:00Z';
  assert.deepEqual(recentView(passes, new Set(), restored).cards, [passes[1]]);
});
