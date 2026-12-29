import assert from 'node:assert/strict';
import test from 'node:test';
import { namedShareFiles } from '../src/share-assets.mjs';
import { ownPageState, readPageState } from '../src/share-state.mjs';
import { jsValue, MAX_SHARE_BYTES, shareSize } from '../src/share-pack.mjs';

test('reports the rounded size only above the sharing limit', () => {
  assert.doesNotThrow(() => shareSize(MAX_SHARE_BYTES));
  assert.throws(() => shareSize(MAX_SHARE_BYTES + 1), { code: 'share-size', mb: 51 });
});

test('serializes script data without forming a closing or opening HTML tag', () => {
  const input = { text: '</script><script>text</script>', other: '中文' };
  const value = jsValue(input);
  assert.equal(value.includes('<'), false);
  assert.deepEqual(JSON.parse(value), input);
});


test('discovers click-only assets without packing filenames mentioned in prose', () => {
  const body = Buffer.from(`<p>Copy config.local.json into the project.</p>
    <img src="cover.svg"><script>button.onclick = () => image.src = 'extra/hidden.png';</script>`);
  assert.deepEqual(namedShareFiles('board.html', 'text/html', body), ['cover.svg', 'extra/hidden.png']);
  assert.ok(namedShareFiles('assets/start.mjs', 'text/javascript', Buffer.from("new URL('../data.json', import.meta.url)"))
    .includes('data.json'));
});

test('copies only the saved choices that the board itself names', () => {
  const files = new Map([
    ['board.html', { type: 'text/html', body: Buffer.from("<script>keep('lang'); sessionStorage.tab = 1</script><p>private</p>") }],
    ['photo.png', { type: 'image/png', body: Buffer.from("'private'") }],
  ]);
  const state = readPageState({ local: { lang: 'en', private: 'x', bad: 1 }, session: { tab: '2', other: 'y' } });
  assert.deepEqual(ownPageState(state, files), { local: { lang: 'en' }, session: { tab: '2' } });
  assert.deepEqual(readPageState(undefined), { local: {}, session: {}, languages: [] });
});
