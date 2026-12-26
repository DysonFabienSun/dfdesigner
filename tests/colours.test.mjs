import assert from 'node:assert/strict';
import test from 'node:test';
import { contrast, darkProjectText, freeColours, lightProjectColour, PALETTE, similarColour } from '../src/ui/colours.js';

test('nearly equal project colours are found and left out of the suggestions', () => {
  const used = [{ name: 'Teal', color: '#44B5C2' }, { name: 'Red', color: '#BD423A' }, { name: 'None', color: '' }];
  assert.equal(similarColour('#43B6C3', used).name, 'Teal');
  assert.equal(similarColour('#E05561', used), undefined);
  assert.deepEqual(freeColours(used), PALETTE.filter(color => color !== '#43B6C3'));
  for (const color of PALETTE) assert.equal(similarColour(color, PALETTE.filter(other => other !== color).map(color => ({ name: color, color }))), undefined);
});

test('project names stay readable in both themes', () => {
  for (const color of [...PALETTE, '#BD423A', '#000000', '#0000FF', '#123']) {
    assert.ok(contrast('#262e38', darkProjectText(color)) >= 4.5, color);
    assert.ok(contrast('#d3dae2', lightProjectColour(color)) >= 4.5, color);
  }
  assert.equal(darkProjectText('#43B6C3'), '#43b6c3');
  // DFlow's red must not turn into DFDarkroom's.
  assert.equal(similarColour(darkProjectText('#BD423A'), [{ name: 'Darkroom', color: '#FF5470' }]), undefined);
});
