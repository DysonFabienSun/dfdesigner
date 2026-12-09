import assert from 'node:assert/strict';
import test from 'node:test';
import { inferGrouping } from '../src/infer.mjs';

const roots = { projects: 'E:/Projects', gp: 'D:/GP', art: 'D:/DFS/art' };

test('groups a named project case-insensitively using the pass parent', () => {
  assert.deepEqual(inferGrouping('e:\\PROJECTS\\2026-12-09, Project, dflow mk2\\.scratch\\Board', roots),
    { project: 'dflow', subject: '.scratch', title: 'Board' });
  assert.deepEqual(inferGrouping('E:/Projects/Toolkit/Board', roots),
    { project: 'Toolkit', subject: '', title: 'Board' });
});

test('groups GP from the topic folder including archived topics', () => {
  for (const folder of ['D:/GP/Topic/output', 'D:/GP/archive/Topic/output']) {
    assert.deepEqual(inferGrouping(folder, roots), { project: 'GP', subject: 'Topic', title: 'output' });
  }
});

test('groups art under its parent without the trailing passes segment', () => {
  assert.deepEqual(inferGrouping('D:/DFS/art/icons/app/passes/Board', roots),
    { project: 'DFDesign art', subject: 'icons/app', title: 'Board' });
});

test('falls back to the grandparent and honors configured roots', () => {
  assert.deepEqual(inferGrouping('D:/GP-not/Grandparent/Parent/Board', roots),
    { project: 'Grandparent', subject: '', title: 'Board' });
  assert.deepEqual(inferGrouping('D:/Other/Topic/out', { ...roots, gp: 'D:/Other' }),
    { project: 'GP', subject: 'Topic', title: 'out' });
});
