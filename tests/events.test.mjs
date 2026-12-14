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

  assert.equal(events.connect(oldPage, 'aaaaaaaaaaaa', { viewer: true }), false);
  assert.equal(events.viewerConnected, true);
  assert.equal(events.send('show', pass), false);
  assert.equal(oldPage.body, 'retry: 500\nid: bbbbbbbbbbbb\nevent: hello\ndata: {"version":"bbbbbbbbbbbb"}\n\n');

  assert.equal(events.connect(newPage, undefined, { viewer: true }), true);
  assert.equal(events.send('show', pass, { viewerOnly: true }), true);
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

test('viewer-only shows ignore browser sessions and survive a stale viewer reconnect', t => {
  const version = 'bbbbbbbbbbbb';
  const events = createEvents(version, () => {});
  t.after(() => events.close());
  const show = { id: 'abcdef012345', item: 'Board B.html' };
  const browser = new EventStream();
  events.connect(browser);
  assert.equal(events.viewerConnected, false);
  assert.equal(events.send('show', show, { viewerOnly: true }), false);

  const stale = new EventStream();
  events.connect(stale, 'aaaaaaaaaaaa', { viewer: true });
  assert.equal(events.viewerConnected, true);
  assert.equal(events.send('show', show, { viewerOnly: true }), false);

  const current = new EventStream();
  events.connect(current, undefined, { viewer: true });
  assert.equal(events.send('show', show, { viewerOnly: true }), true);
  assert.match(current.body, /event: show\ndata: {"id":"abcdef012345","item":"Board B.html"}/);
  assert.doesNotMatch(browser.body + stale.body, /event: show/);
  stale.end();
  current.end();
  assert.equal(events.viewerConnected, false);
});
