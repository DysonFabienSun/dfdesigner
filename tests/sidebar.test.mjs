import assert from 'node:assert/strict';
import test from 'node:test';
import { groupBy, projectBoards, recentBoards, timeGroups } from '../src/ui/sidebar-groups.js';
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

test('recent counts reserve the all-boards area and shrink for small libraries', () => {
  assert.equal(fitRecentCount(700, 20), 6);
  assert.equal(fitRecentCount(700, 5, 2), 2);
  assert.equal(fitRecentCount(200, 5), 0);
});
