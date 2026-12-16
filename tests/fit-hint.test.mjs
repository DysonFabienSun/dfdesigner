import assert from 'node:assert/strict';
import test from 'node:test';
import { fitHint, parseDeclaredWidth } from '../src/ui/fit-hint.js';

test('parses decimal integer widths within the supported range', () => {
  for (const [content, width] of [['980', 980], [' 1400 ', 1400], ['320', 320], ['7680', 7680]]) {
    assert.equal(parseDeclaredWidth(content), width);
  }
  for (const content of ['abc', '100', '9000', '', null, '319', '7681', '980.5', '1e3', '0x400']) {
    assert.equal(parseDeclaredWidth(content), null);
  }
});

test('shows the rounded pane width and target when a declared board is clipped', () => {
  assert.deepEqual(fitHint({ declared: 980, width: 720.4, clipped: true }), {
    show: true,
    label: '720 / 980 px ⟷',
    title: 'Designed for 980 px. Widen the window to see everything.',
  });
  for (const width of [980, 1100]) {
    assert.deepEqual(fitHint({ declared: 980, width, clipped: false }), { show: false, label: '', title: '' });
  }
});

test('reports clipping for an undeclared board only when clipped', () => {
  assert.deepEqual(fitHint({ declared: null, width: 720, clipped: true }), {
    show: true,
    label: '720 px · clipped ⟷',
    title: 'Content is clipped at this width. Widen the window to see everything.',
  });
  assert.deepEqual(fitHint({ declared: null, width: 720, clipped: false }), { show: false, label: '', title: '' });
});
