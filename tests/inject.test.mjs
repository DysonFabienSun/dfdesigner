import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

test('PNG copy uses a private reply port for the live board load only', async () => {
  const code = await readFile(new URL('../src/ui/inject.js', import.meta.url), 'utf8');
  const origin = 'http://127.0.0.1:47800';
  const png = new Blob(['test'], { type: 'image/png' });
  const sent = [];
  function bridge(query) {
    const window = {
      addEventListener() {},
      parent: { postMessage(data, target, [port]) {
        sent.push([data.type, data.load, data.png, target]);
        port.postMessage(sent.length === 1);
        port.close();
      } },
    };
    const document = {
      currentScript: { src: origin + '/inject.js?' + query },
      readyState: 'loading', addEventListener() {},
    };
    runInNewContext(code, { URL, document, window, MessageChannel, setTimeout, clearTimeout });
    return window.dfdCopyPng;
  }
  assert.equal(bridge('archive=1&load=abc'), undefined);
  assert.equal(bridge(''), undefined);
  const copy = bridge('load=abc');
  await copy(png);
  assert.deepEqual(sent[0], ['dfd-copy-png', 'abc', png, origin]);
  await assert.rejects(copy(png), /PNG copy failed/);
});

test('child changes style new options without rewriting unchanged highlights', async () => {
  const writes = [];
  function element(opt) {
    const dataset = new Proxy({ q: 'Q1', opt }, {
      set(target, key, value) {
        if (key === 'dfd') writes.push([opt, value]);
        return Reflect.set(target, key, value);
      },
    });
    return {
      dataset, hasAttribute: name => name === 'data-rec' && opt === 'a',
      toggleAttribute() {},
      removeAttribute(name) { if (name === 'data-dfd') delete dataset.dfd; },
    };
  }
  const options = [element('a'), element('b')];
  const field = element();
  const origin = 'http://127.0.0.1';
  const parent = { postMessage() {} };
  let message, mutate;
  const document = {
    currentScript: { src: origin + '/inject.js' }, scrollingElement: {}, documentElement: {},
    head: { append() {} }, body: { contains: () => true }, fonts: { ready: Promise.resolve() },
    createElement: () => ({}), addEventListener() {},
    querySelector: () => ({ content: '640' }),
    querySelectorAll: selector => selector.includes('[data-opt]') ? options : [field],
  };
  runInNewContext(await readFile(new URL('../src/ui/inject.js', import.meta.url), 'utf8'), {
    URL, document, window: { parent, addEventListener(type, fn) { if (type === 'message') message = fn; } },
    MutationObserver: class { constructor(fn) { mutate = fn; } observe() {} },
    ResizeObserver: class { observe() {} },
    requestAnimationFrame: fn => fn(),
  });
  const restore = answer => message({ source: parent, origin,
    data: { type: 'dfd-selections', selections: { Q1: answer } } });
  const redraw = () => mutate([{ type: 'childList', target: document.body }]);
  const states = () => [...options, field].map(node => node.dataset.dfd);
  assert.deepEqual(states(), ['selected', 'dim', undefined]);
  restore({ option: 'b', text: 'note' });
  assert.deepEqual(states(), ['dim', 'selected', 'selected']);
  writes.length = 0;
  redraw();
  assert.deepEqual(writes, []);
  options.push(element('c'));
  redraw();
  assert.deepEqual(writes, [['c', 'dim']]);
  restore('deny');
  assert.deepEqual(states(), ['denied', 'denied', 'denied', undefined]);
  restore('');
  redraw();
  assert.deepEqual(states(), [undefined, undefined, undefined, undefined]);
});
