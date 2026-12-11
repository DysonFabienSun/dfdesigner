import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import test from 'node:test';
import { createEvents } from '../src/events.mjs';

class EventStream extends EventEmitter {
  body = '';

  writeHead() {}
  write(chunk) { this.body += chunk; }
  end() { this.emit('close'); }
}

test('holds show events for the reloaded page when the reconnect has an older version', t => {
  const events = createEvents('bbbbbbbbbbbb', () => {});
  t.after(() => events.close());
  const oldPage = new EventStream();
  const newPage = new EventStream();
  const pass = { id: '0123456789ab', item: 'board.html' };

  assert.equal(events.connect(oldPage, 'aaaaaaaaaaaa', pass), false);
  assert.equal(events.connected, true);
  assert.equal(events.send('show', pass), false);
  assert.equal(oldPage.body, 'retry: 500\nid: bbbbbbbbbbbb\nevent: hello\ndata: {"version":"bbbbbbbbbbbb"}\n\n');

  assert.equal(events.connect(newPage, undefined, pass), true);
  assert.match(newPage.body, /event: hello.*event: show\ndata: {"id":"0123456789ab","item":"board.html"}/s);
  assert.equal(events.send('show', { id: 'abcdef012345' }), true);
  assert.match(newPage.body, /event: show\ndata: {"id":"abcdef012345"}/);
  assert.doesNotMatch(oldPage.body, /event: show/);
});

test('a reconnect with the running version receives show events', t => {
  const version = 'aaaaaaaaaaaa';
  const events = createEvents(version, () => {});
  t.after(() => events.close());
  const page = new EventStream();
  assert.equal(events.connect(page, version), true);
  assert.equal(events.send('show', { id: '0123456789ab' }), true);
  assert.match(page.body, /event: show\ndata: {"id":"0123456789ab"}/);
});
