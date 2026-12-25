import assert from 'node:assert/strict';
import test from 'node:test';
import { incomingShow } from '../src/ui/incoming.js';

const viewing = { id: 'aaaaaaaaaaaa', item: 'board.html' };
const other = { id: 'bbbbbbbbbbbb' };
const settled = { focused: true, sinceLoad: 60_000, viewing };

test('keeps the open page while the viewer is in front', () => {
  assert.equal(incomingShow({ ...settled, show: other }), 'mark');
  assert.equal(incomingShow({ ...settled, show: viewing }), 'refresh');
  assert.equal(incomingShow({ ...settled, show: { id: viewing.id, item: 'second.html' } }), 'refresh');
});

test('opens the shown pass in the background, with no page open, or in a new window', () => {
  assert.equal(incomingShow({ ...settled, focused: false, show: other }), 'open');
  assert.equal(incomingShow({ ...settled, viewing: {}, show: other }), 'open');
  assert.equal(incomingShow({ ...settled, sinceLoad: 300, show: other }), 'open');
});
