import assert from 'node:assert/strict';
import test from 'node:test';
import { ago, appFor, displayName, subjectName } from '../src/ui/names.js';

test('reads pass names as words and retains ordinal tags', () => {
  for (const [name, text, tag = ''] of [
    ['02-wedge-weight', 'Wedge weight', '02'],
    ['01b-final', 'Final', '01b'],
    ['004-glance-dashboard', 'Glance dashboard', '004'],
    ['0137', '0137'],
    ['Media grid', 'Media grid'],
    ['dfdesigner-icon', 'DFDesigner icon'],
    ['preview', 'Preview'],
    ['new_datawave-board', 'New DFtawave board'],
  ]) {
    assert.deepEqual(displayName(name), { text, tag });
  }
  assert.equal(subjectName('01-previews/02_final-pass'), 'Previews / Final pass');
});

test('looks up app keys and aliases case-insensitively', () => {
  assert.equal(appFor('DFSorter'), 'dfsorter');
  assert.equal(appFor('DataWave'), 'dftawave');
  assert.equal(appFor('dfhud'), '');
});

test('shows rolling ages and short dates', () => {
  const now = new Date('2026-12-20T12:00:00Z');
  for (const [time, label] of [
    ['2026-12-20T11:55:00Z', '5m'],
    ['2026-12-20T09:00:00Z', '3h'],
    ['2026-12-18T12:00:00Z', '2d'],
    ['2026-12-09T12:00:00Z', '9 Dec'],
  ]) {
    assert.equal(ago(time, now), label);
  }
});
