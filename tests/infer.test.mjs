import assert from 'node:assert/strict';
import test from 'node:test';
import { inferGrouping, servingRoot } from '../src/infer.mjs';

const roots = { projects: 'E:/Projects', gp: 'D:/GP', art: 'D:/DFS/art' };

test('groups a named project case-insensitively using the pass parent', () => {
  assert.deepEqual(inferGrouping('e:\\PROJECTS\\2026-12-09, Project, dflow mk2\\.scratch\\Board', roots),
    { project: 'dflow', subject: '', title: 'Board' });
  assert.deepEqual(inferGrouping('E:/Projects/Toolkit/Board', roots),
    { project: 'Toolkit', subject: '', title: 'Board' });
  assert.deepEqual(inferGrouping('E:/Projects/Toolkit/.scratch/2026-12-09-007/grid-fixture', roots),
    { project: 'Toolkit', subject: '007', title: 'grid-fixture' });
});

test('strips date prefixes from inferred titles and subject segments only', () => {
  assert.deepEqual(inferGrouping('E:/Projects/2026-1-2-tool/2026-1-2_topic/2026-12-9 details/2026-12-09-01b-board', roots),
    { project: '2026-1-2-tool', subject: 'topic/details', title: '01b-board' });
  assert.deepEqual(inferGrouping('E:/Projects/Toolkit/.scratch/2026-12-11/2026-1-2', roots),
    { project: 'Toolkit', subject: '2026-12-11', title: '2026-1-2' });
  assert.deepEqual(inferGrouping('D:/DFS/DFDesign/.scratch/2026-12-09-dfdesigner-icon', roots),
    { project: 'DFDesign', subject: '', title: 'dfdesigner-icon' });
});

test('groups worktree passes by repository and keeps the narrower serving root', () => {
  const branch = 'D:/DFS/DFDesign-WT/std-dfdesigner-icon';
  for (const [subpath, subject, expectedRoot] of [
    ['2026-12-09-dfdesigner-icon', '', branch],
    ['.scratch/2026-12-09-dfdesigner-icon', '', branch],
    ['.scratch/2026-12-09-007/2026-12-09-dfdesigner-icon', '007', `${branch}/.scratch`],
  ]) {
    const folder = `${branch}/${subpath}`;
    assert.deepEqual(inferGrouping(folder, roots), { project: 'DFDesign', subject, title: 'dfdesigner-icon' });
    assert.equal(servingRoot(folder, roots), expectedRoot);
  }
});

test('groups GP from the topic folder including archived topics', () => {
  for (const folder of ['D:/GP/Topic/output', 'D:/GP/archive/Topic/output']) {
    assert.deepEqual(inferGrouping(folder, roots), { project: 'GP', subject: 'Topic', title: 'output' });
  }
  const archived = 'D:/GP/archive/2026-12-09-topic/output';
  assert.deepEqual(inferGrouping(archived, roots), { project: 'GP', subject: 'topic', title: 'output' });
  assert.equal(servingRoot(archived, roots), 'D:/GP/archive/2026-12-09-topic');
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

test('groups scratch passes and bounds serving by the scratchpad or chat folder', () => {
  const cases = [
    ['C:/Users/Test/Temp/Claude/worker/session/SCRATCHPAD/Board',
      'C:/Users/Test/Temp/Claude/worker/session/SCRATCHPAD', 'Scratchpad', 'Board'],
    ['C:\\Users\\Test\\Temp\\claude\\worker\\session\\scratchpad',
      'C:/Users/Test/Temp/claude/worker/session/scratchpad', 'Scratchpad', 'scratchpad'],
    ['C:\\Users\\Test\\Orca\\CHAT-SCRATCH\\chat-id\\Board',
      'C:/Users/Test/Orca/CHAT-SCRATCH/chat-id', 'Orca chat', 'Board'],
    ['C:/Users/Test/orca/chat-scratch/chat-id',
      'C:/Users/Test/orca/chat-scratch/chat-id', 'Orca chat', 'chat-id'],
  ];
  const overlapping = { ...roots, projects: 'C:/Users/Test' };
  for (const [folder, root, project, title] of cases) {
    assert.deepEqual(inferGrouping(folder, overlapping), { project, subject: '', title });
    assert.equal(servingRoot(folder, overlapping), root);
  }
  const unrelated = 'C:/Users/Test/Temp/claude/worker/session/scratchpad-other/Board';
  assert.deepEqual(inferGrouping(unrelated, roots), { project: 'session', subject: '', title: 'Board' });
  assert.equal(servingRoot(unrelated, roots), 'C:/Users/Test/Temp/claude/worker/session');
});

test('bounds serving by project, GP topic, DFDesign root, or grandparent', () => {
  const cases = [
    ['e:/PROJECTS/Toolkit/.scratch/Board', 'E:/Projects/Toolkit'],
    ['D:/GP/Topic/output', 'D:/GP/Topic'],
    ['D:/GP/ARCHIVE/Topic/output', 'D:/GP/ARCHIVE/Topic'],
    ['D:/DFS/art/bots/dealer-ii/passes/Pass', 'D:/DFS'],
    ['D:/Other/Grandparent/Parent/Pass', 'D:/Other/Grandparent'],
    ['D:/Other/Topic/Pass', 'D:/Other/Topic', { ...roots, gp: 'D:/Other' }],
  ];
  for (const [folder, expected, configured = roots] of cases) {
    assert.equal(servingRoot(folder, configured).toLowerCase(), expected.toLowerCase(), folder);
  }
});
