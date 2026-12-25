import assert from 'node:assert/strict';
import test from 'node:test';
import { ago, appFor, displayName, sidebarPlace, subjectName } from '../src/ui/names.js';

test('reads pass names as words and retains ordinal tags', () => {
  for (const [name, text, tag = ''] of [
    ['02-wedge-weight', 'Wedge weight', '02'],
    ['01b-final', 'Final', '01b'],
    ['004-glance-dashboard', 'Glance dashboard', '004'],
    ['0137', '0137'],
    ['d06-viewer-cleanup', 'Viewer cleanup', 'D6'],
    ['D4C-sidebar-rail', 'Sidebar rail', 'D4c'],
    ['p24-r1-review', 'R1 review', 'P24'],
    ['D6 Viewer cleanup', 'Viewer cleanup', 'D6'],
    ['v10-homepage', 'Homepage', 'V10'],
    ['mp3-player', 'Mp3 player'],
    ['d6', 'D6'],
    ['Media grid', 'Media grid'],
    ['dfdesigner-icon', 'DFDesigner icon'],
    ['preview', 'Preview'],
    ['new_datawave-board', 'New DFtawave board'],
  ]) {
    assert.deepEqual(displayName(name), { text, tag });
  }
  assert.equal(subjectName('01-previews/02_final-pass'), 'Previews / Final pass');
  assert.equal(sidebarPlace({ project: 'Recipes', subject: 'passes', title: 'd06-card-layout' }), 'Recipes › Passes › Card layout · D6');
  assert.equal(sidebarPlace({ project: 'Recipes', subject: '', title: 'cover' }), 'Recipes › Cover');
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
