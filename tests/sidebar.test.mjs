import assert from 'node:assert/strict';
import test from 'node:test';
import { groupBy, projectBoards, timeGroups } from '../src/ui/sidebar-groups.js';
import { fitRecentCount } from '../src/ui/sidebar-resize.js';

test('project limits retain selected, starred and new boards beyond the newest eight', () => {
  const passes = Array.from({ length: 15 }, (_, index) => ({ id: String(index), project: 'One' }));
  const context = { chosen: '10', starred: new Set(['11']), unopened: new Set(['12']) };
  assert.equal(projectBoards(passes, context, true).length, 11);
  assert.deepEqual(projectBoards(passes, context, false).map(pass => pass.id), ['10', '11', '12']);
  assert.equal(projectBoards(passes, context, true, true).length, 15);
  assert.equal(groupBy(passes, 'project').size, 1);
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
