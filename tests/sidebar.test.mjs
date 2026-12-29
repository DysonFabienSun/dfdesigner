import assert from 'node:assert/strict';
import test from 'node:test';
import { activeCardToDismiss, dismissCards, groupBy, nextRecentCard, projectBoards, readCards, recentBoards, recentView, timeGroups } from '../src/ui/sidebar-groups.js';
import { fitRecentCount } from '../src/ui/sidebar-resize.js';
import { recentForSidebar } from '../src/ui/sidebar.js';
import { searchBoards } from '../src/ui/sidebar-search.js';

test('open projects list every board and folded projects retain selected, starred and stamped boards', () => {
  const passes = Array.from({ length: 15 }, (_, index) => ({ id: String(index), project: 'One' }));
  const context = { chosen: '10', starred: new Set(['11']), marked: new Set(['12']) };
  assert.deepEqual(projectBoards(passes, context, true), passes);
  assert.deepEqual(projectBoards(passes, context, false).map(pass => pass.id), ['10', '11', '12']);
  assert.equal(groupBy(passes, 'project').size, 1);
});

test('legacy hiding and dismissal never remove an available board from history, missing boards remain searchable', () => {
  const now = new Date('2026-12-29T10:00:00Z');
  const passes = Array.from({ length: 25 }, (_, i) => ({
    id: String(i), project: 'Library', title: 'D' + i + ' Sketch', lastShownAt: now.toISOString(),
  }));
  passes[3].missing = true;
  passes[19].empty = true;
  const state = { hidden: ['0', '3', '24'], starred: [] };
  const dismissed = new Map([['1', now.toISOString()]]);
  const { eligible, cards, marked } = recentForSidebar(passes, state, dismissed);
  assert.equal(eligible.length, 23);
  assert.ok(cards.includes(passes[0]) && !cards.includes(passes[1]));
  assert.deepEqual(timeGroups(eligible, now)[0].passes, passes.filter(p => !p.missing && !p.empty));
  assert.deepEqual(searchBoards(passes, 'missing sketch', { now, marked }), [passes[3]]);
  assert.deepEqual(searchBoards(passes, 'D19', { now, marked }), [passes[19]]);
  assert.deepEqual(state.hidden, ['0', '3', '24']);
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

test('Ctrl+W only targets an open Recent card that also has a dismiss button', () => {
  const passes = ['other', 'open', 'pinned', 'temporary', 'missing'].map(id => ({
    id, lastShownAt: '2026-12-29T10:00:00Z', mark: 'unread',
    imported: id === 'temporary', missing: id === 'missing',
  }));
  const dismissed = new Map();
  const target = id => activeCardToDismiss(recentForSidebar(passes, { starred: ['pinned'] }, dismissed), id);
  for (const id of [undefined, 'pinned', 'temporary', 'missing', 'absent']) assert.equal(target(id), undefined);
  assert.equal(target('open'), passes[1]);
  dismissCards([target('open')], dismissed);
  assert.equal(target('open'), undefined);
  assert.equal(target('other'), passes[0]);
  assert.equal(passes[1].mark, 'unread');
});

test('dismissing the displayed card chooses below, then above, including pins in Recent order', () => {
  const [first, middle, last, pin] = ['first', 'middle', 'last', 'pin'].map((id, i) => ({
    id, lastShownAt: new Date(2026, 11, 29 - i).toISOString(),
  }));
  const dismissed = new Map();
  const cards = () => recentView([first, middle, last, pin], new Set(['pin']), dismissed).cards;
  assert.deepEqual(cards(), [pin, first, middle, last]);
  assert.equal(nextRecentCard(cards(), middle.id), last);
  assert.equal(nextRecentCard(cards(), last.id), middle);
  dismissCards([middle], dismissed);
  assert.equal(nextRecentCard(cards(), first.id), last);
  assert.equal(nextRecentCard(cards(), middle.id), undefined);
  dismissCards([last], dismissed);
  assert.equal(nextRecentCard(cards(), first.id), pin);
  assert.equal(nextRecentCard([first], first.id), undefined);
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
