import assert from 'node:assert/strict';
import test from 'node:test';
import { incomingShow } from '../src/ui/incoming.js';

const viewing = { id: 'aaaaaaaaaaaa', item: 'board.html' };
const other = { id: 'bbbbbbbbbbbb' };
test('only an empty viewer opens the incoming board, even on consecutive shows', () => {
  assert.equal(incomingShow({ viewing: {}, show: viewing }), 'open');
  assert.equal(incomingShow({ viewing, show: other }), 'mark');
});

test('no focus or launch timing can replace a selected board or change its item', () => {
  for (const focused of [true, false]) for (const sinceLoad of [0, 300, 60_000]) {
    const state = { focused, sinceLoad, viewing };
    assert.equal(incomingShow({ ...state, show: other }), 'mark');
    assert.equal(incomingShow({ ...state, show: viewing }), 'refresh');
    assert.equal(incomingShow({ ...state, show: { id: viewing.id, item: 'second.html' } }), 'refresh');
  }
});
