import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { boardLink, parseTarget, targetError } from '../src/board-links.mjs';
import { URL_BASE } from '../src/config.mjs';
import { createRegistry } from '../src/registry.mjs';
import { createHandoff } from '../src/handoff.mjs';
import { createEvents } from '../src/events.mjs';
import { createViewerWindow } from '../src/window.mjs';
import { linkedView } from '../src/ui/incoming.js';

const id = '012345abcdef';
const item = "设计 (v2) #1 + 50% & 'fit'.html";

test('a link round-trips just the ID and exact top-level file on the configured viewer port', () => {
  assert.equal(boardLink(id), URL_BASE + '/open?id=' + id);
  const url = new URL(boardLink(id, item));
  assert.doesNotMatch(url.href, /[ ()'#]/);
  assert.deepEqual(parseTarget(url.search), { id, item });
  assert.deepEqual(parseTarget('?id=' + id), { id });
});

test('rejects ambiguous parameters, paths, invalid IDs, malformed encodings and non-board items', () => {
  for (const bad of ['D5', '', id.toUpperCase(), id + '0', id.slice(1), id + '\n', 'x'.repeat(12)]) {
    assert.equal(boardLink(bad), null);
    assert.equal(parseTarget('?id=' + encodeURIComponent(bad)), null);
  }
  for (const bad of ['', '../pass.html', 'C:pass.html', 'dir\\x.gif', '\0x.png', 'pass.yaml', 'open.exe']) {
    assert.equal(boardLink(id, bad), null);
    assert.equal(parseTarget('?id=' + id + '&item=' + encodeURIComponent(bad)), null);
  }
  for (const extra of ['id=' + id, 'item=a.htm&item=b.htm', 'item=%FF.htm', 'item=%.png', 'url=x', 'cmd=start']) {
    assert.equal(parseTarget('?id=' + id + '&' + extra), null);
  }
});

async function fixture(t) {
  const data = await mkdtemp(path.join(process.env.DFS_TEST_TEMP || tmpdir(), 'dfd-link-'));
  t.after(() => rm(data, { recursive: true, force: true }));
  const registry = createRegistry(data);
  const register = async project => {
    const folder = path.join(data, project, 'd05-cards');
    await mkdir(folder, { recursive: true });
    await writeFile(path.join(folder, item), '<title>Sample</title>');
    return registry.register(folder, {}, { project, title: 'D5 Cards' });
  };
  return { registry, data, register };
}

test('same tag and title in different projects, owner rename and current membership', async t => {
  const { registry, data, register } = await fixture(t);
  const first = await register('North');
  const second = await register('South');
  const link = boardLink(first.id, item);
  assert.notEqual(link, boardLink(second.id, item));
  assert.ok(!link.includes('North'));
  await registry.rename(first.id, 'Revised');
  const contents = () => readFile(path.join(data, 'registry.json'), 'utf8');
  const before = await contents();
  const check = target => targetError(target, registry, {});
  const target = parseTarget(new URL(link).search);
  assert.equal(await check(target), undefined);
  assert.equal(await check({ id }), 'linkUnknown');
  assert.equal(await check({ ...target, item: item.toUpperCase() }), 'linkMissingItem');
  await writeFile(path.join(first.path, 'other.htm'), '');
  await rm(path.join(first.path, item));
  assert.equal(await check(target), 'linkMissingItem');
  assert.equal(await check({ id: first.id }), undefined);
  await rm(path.join(first.path, 'other.htm'));
  assert.equal(await check(target), 'linkUnavailable');
  await rm(first.path, { recursive: true });
  assert.equal(await check(target), 'linkUnavailable');
  assert.equal(await check({ id: second.id, item }), undefined);
  assert.equal(await contents(), before);
});

const navigation = {
  'sec-fetch-user': '?1', 'sec-fetch-dest': 'document', 'sec-fetch-mode': 'navigate', 'sec-fetch-site': 'none',
};
const activation = { origin: URL_BASE, 'sec-fetch-site': 'same-origin', 'x-dfd-open': '1' };

function fakeServer(registry, activate) {
  const handoff = createHandoff({
    registry, activate, readRoots: async () => ({}),
    state: { read: async () => ({ theme: 'dark', language: 'zh-CN' }) },
    json: (response, status, data) => Object.assign(response, { status, data }),
  });
  return async (method, url, headers = {}) => {
    const response = {
      headers: {},
      setHeader(key, value) { this.headers[key] = value; },
      writeHead(status) { this.status = status; },
      end(html) { this.html = html; },
    };
    await handoff({ method, url, headers }, response, url.split('?')[0]);
    return response;
  };
}

test('GET and HEAD cannot activate, and only direct or same-origin document clicks can opt in', async () => {
  const request = fakeServer(null, assert.fail);
  const url = '/open?id=' + id;
  const response = await request('GET', url, navigation);
  assert.equal(response.headers['Cache-Control'], 'no-store');
  assert.match(response.headers['Content-Security-Policy'], /frame-ancestors 'none'/);
  assert.match(response.html, /data-language="zh-CN" data-intent="navigate"/);
  assert.equal((await request('HEAD', url, navigation)).html, undefined);
  for (const overrides of [
    { 'sec-fetch-user': undefined }, { 'sec-fetch-dest': 'iframe' }, { 'sec-fetch-mode': 'cors' },
    { 'sec-fetch-site': 'same-site' }, { 'sec-fetch-site': 'cross-site' },
    { purpose: 'prefetch' }, { 'sec-purpose': 'prefetch;prerender' },
  ]) {
    const page = await request('GET', url, { ...navigation, ...overrides });
    assert.match(page.html, /data-intent="manual"/);
  }
  assert.match((await request('GET', url + '&id=' + id, navigation)).html, /data-intent="invalid"/);
});

test('only a same-origin activation POST dispatches an existing board or file', async t => {
  const { registry, register } = await fixture(t);
  const pass = await register('South');
  const calls = [];
  const request = fakeServer(registry, target => calls.push(target));
  const url = '/api/activate' + new URL(boardLink(pass.id, item)).search;
  for (const override of [{ origin: undefined }, { origin: 'null' }, { origin: 'http://localhost' },
    { 'x-dfd-open': undefined }, { 'sec-fetch-site': 'same-site' }]) {
    assert.equal((await request('POST', url, { ...activation, ...override })).status, 403);
  }
  assert.equal((await request('GET', url, activation)).status, 405);
  assert.equal((await request('POST', url + '&item=other.html', activation)).data.error, 'linkInvalid');
  assert.equal((await request('POST', '/api/activate?id=' + id, activation)).data.error, 'linkUnknown');
  assert.equal((await request('POST', url + '.html', activation)).data.error, 'linkMissingItem');
  assert.deepEqual(calls, []);
  assert.equal((await request('POST', url, activation)).status, 200);
  assert.deepEqual(calls, [{ id: pass.id, item }]);
  await rm(pass.path, { recursive: true });
  assert.equal((await request('POST', url, activation)).data.error, 'linkUnavailable');
  assert.equal(calls.length, 1);
});

test('explicit navigation distinguishes a grid, a file, its equivalent folder and old versions', () => {
  const pass = { id, items: [{ file: item, kind: 'html' }, { file: 'art.png', kind: 'image' }] };
  const file = { id, item };
  assert.equal(linkedView({ id: 'bbbbbbbbbbbb' }, file, pass), 'open');
  assert.equal(linkedView(file, file, pass), 'keep');
  assert.equal(linkedView(file, { id }, pass), 'keep');
  assert.equal(linkedView({ id }, file, pass), 'keep');
  assert.equal(linkedView(file, file, pass, 'old-version'), 'open');
  const other = { id, item: 'other.html' };
  assert.equal(linkedView(file, other, pass), 'missing');
  pass.items.push({ file: other.item, kind: 'html' });
  assert.equal(linkedView(file, other, pass), 'open');
  assert.equal(linkedView(file, { id }, pass), 'open');
  assert.equal(linkedView({ id }, file, pass), 'open');
});

function windowFixture(t, options) {
  const events = createEvents('current', () => {});
  const controller = new AbortController();
  const modes = [];
  const viewer = createViewerWindow(events, controller.signal, {
    native: async mode => { modes.push(mode); return true; }, ...options,
  });
  t.after(() => { events.close(); controller.abort(); });
  function connect(version, native = true) {
    const stream = new EventEmitter();
    stream.writeHead = () => {};
    stream.events = [];
    stream.write = chunk => {
      const match = /^event: (select|show)\ndata: (.*)/.exec(chunk);
      if (match) stream.events.push({ event: match[1], ...JSON.parse(match[2]) });
    };
    stream.end = () => stream.emit('close');
    events.connect(stream, version, { viewer: native });
    if (native) viewer.connected();
    return stream;
  }
  return { viewer, modes, connect };
}

const turn = () => new Promise(resolve => setImmediate(resolve));

test('a warm click takes priority over passive shows and only the latest valid click is accepted', async t => {
  const { viewer, modes, connect } = windowFixture(t);
  const browser = connect(undefined, false);
  const stream = connect();
  const obsolete = assert.rejects(viewer.activate({ id }), /newer/);
  const click = viewer.activate({ id, item });
  const passive = viewer.show({ id: 'bbbbbbbbbbbb' });
  await Promise.all([obsolete, passive]);
  await turn();
  assert.deepEqual(modes, ['focus']);
  assert.deepEqual(stream.events.map(e => [e.event, e.item]), [['select', item]]);
  await viewer.show({ id: 'cccccccccccc' });
  assert.equal(viewer.selected('wrong-token', true), false);
  assert.equal(stream.events.length, 1);
  assert.ok(viewer.selected(stream.events[0].token, true));
  await click;
  assert.deepEqual(stream.events.map(e => e.event), ['select', 'show', 'show']);
  assert.deepEqual(browser.events, []);
  await viewer.show({ id });
  assert.deepEqual(modes, ['focus', 'attention']);
});

test('an explicit click during passive attention waits for focus before sending either event', async t => {
  const attention = Promise.withResolvers();
  const modes = [];
  const { viewer, connect } = windowFixture(t, {
    async native(mode, options) {
      modes.push(mode);
      if (mode === 'attention') {
        await attention.promise;
        options.onResult('background');
      }
      return true;
    },
  });
  const stream = connect();
  const show = viewer.show({ id: 'bbbbbbbbbbbb' });
  await turn();
  const click = viewer.activate({ id, item });
  attention.resolve();
  await show;
  assert.deepEqual(modes, ['attention', 'focus']);
  assert.deepEqual(stream.events.map(e => e.event), ['select']);
  viewer.selected(stream.events[0].token, true);
  await click;
  assert.equal(stream.events[1].event, 'show');
});

test('a cold link launches in the waiting view, then focuses the host before selection', async t => {
  let stream;
  const modes = [];
  const { viewer, connect } = windowFixture(t, {
    native: async mode => { modes.push(mode); return !!stream; },
    launch: async (signal, options) => {
      assert.equal(options.waitForShow, true);
      stream = connect();
      assert.deepEqual(stream.events, []);
      return Object.assign(new EventEmitter(), { exitCode: null });
    },
  });
  const click = viewer.activate({ id, item });
  await viewer.show({ id: 'bbbbbbbbbbbb' });
  await turn();
  assert.deepEqual(modes, ['focus', 'focus']);
  assert.deepEqual(stream.events.map(e => e.event), ['select']);
  viewer.selected(stream.events[0].token, true);
  await click;
  assert.equal(stream.events[1].event, 'show');
});

test('stale viewer streams cannot take a click, fresh reconnection gets it only until acknowledged', async t => {
  const { viewer, connect } = windowFixture(t);
  const stale = connect('old');
  const click = viewer.activate({ id });
  await turn();
  assert.deepEqual(stale.events, []);
  const stream = connect();
  const token = stream.events[0].token;
  stream.end();
  const again = connect('current');
  assert.equal(again.events[0].token, token);
  viewer.selected(token, true);
  await click;
  assert.deepEqual(connect().events, []);
});

test('failed launches, rejected items and timed out links cannot replay on a later connection', async t => {
  const failed = windowFixture(t, {
    native: async () => false, launch: async () => { throw Error('failed launch'); },
  });
  await assert.rejects(failed.viewer.activate({ id }), /failed launch/);
  assert.deepEqual(failed.connect().events, []);
  const { viewer, connect } = windowFixture(t, { selectionTimeout: 80 });
  const stream = connect();
  const rejected = assert.rejects(viewer.activate({ id }), /could not open/);
  await turn();
  viewer.selected(stream.events[0].token, false);
  await rejected;
  await assert.rejects(viewer.activate({ id, item }), /timed out/);
  assert.equal(viewer.selected(stream.events[1].token, true), false);
  assert.deepEqual(connect().events, []);
});
