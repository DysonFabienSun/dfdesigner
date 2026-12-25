import assert from 'node:assert/strict';
import test from 'node:test';
import { inferGrouping, servingRoot } from '../src/infer.mjs';

const roots = { projects: 'E:/Projects', gp: 'D:/GP', art: 'D:/DFS/art' };

test('groups a named project case-insensitively using the pass parent', () => {
  assert.deepEqual(inferGrouping('e:\\PROJECTS\\2026-12-09, Project, dflow mk1\\.scratch\\Board', roots),
    { project: 'DFlow', subject: '', title: 'Board', app: 'dflow' });
  assert.deepEqual(inferGrouping('E:/Projects/Toolkit/Board', roots),
    { project: 'Toolkit', subject: '', title: 'Board', app: '' });
  assert.deepEqual(inferGrouping('E:/Projects/Toolkit/.scratch/2026-12-09-007/grid-fixture', roots),
    { project: 'Toolkit', subject: '007', title: 'grid-fixture', app: '' });
});

test('strips date prefixes from inferred titles and subject segments only', () => {
  assert.deepEqual(inferGrouping('E:/Projects/2026-1-2-tool/2026-1-2_topic/2026-12-9 details/2026-12-09-01b-board', roots),
    { project: '2026-1-2-tool', subject: 'topic/details', title: '01b-board', app: '' });
  assert.deepEqual(inferGrouping('E:/Projects/Toolkit/.scratch/2026-12-11/2026-1-2', roots),
    { project: 'Toolkit', subject: '2026-12-11', title: '2026-1-2', app: '' });
  assert.deepEqual(inferGrouping('D:/DFS/DFDesign/.scratch/2026-12-09-dfdesigner-icon', roots),
    { project: 'DFDesign', subject: '', title: 'dfdesigner-icon', app: 'dfdesign' });
});

test('groups worktree passes by repository and keeps the narrower serving root', () => {
  const branch = 'D:/DFS/DFDesign-WT/std-dfdesigner-icon';
  for (const [subpath, subject, expectedRoot] of [
    ['2026-12-09-dfdesigner-icon', '', branch],
    ['.scratch/2026-12-09-dfdesigner-icon', '', branch],
    ['.scratch/2026-12-09-007/2026-12-09-dfdesigner-icon', '007', `${branch}/.scratch`],
  ]) {
    const folder = `${branch}/${subpath}`;
    assert.deepEqual(inferGrouping(folder, roots), { project: 'DFDesign', subject, title: 'dfdesigner-icon', app: 'dfdesign' });
    assert.equal(servingRoot(folder, roots), expectedRoot);
  }
});

test('groups GP from the topic folder including archived topics', () => {
  for (const folder of ['D:/GP/Topic/output', 'D:/GP/archive/Topic/output']) {
    assert.deepEqual(inferGrouping(folder, roots), { project: 'GP', subject: 'Topic', title: 'output', app: '' });
  }
  const archived = 'D:/GP/archive/2026-12-09-topic/output';
  assert.deepEqual(inferGrouping(archived, roots), { project: 'GP', subject: 'topic', title: 'output', app: '' });
  assert.equal(servingRoot(archived, roots), 'D:/GP/archive/2026-12-09-topic');
});

test('groups app art by owner and leaves other art with DFDesign', () => {
  for (const [relative, project, subject, title, app] of [
    ['icon-themes/dfsorter/passes/01-x', 'DFSorter', 'Icon', '01-x', 'dfsorter'],
    ['app-themes/dfdesigner/passes/02-x', 'DFDesigner', 'UI', '02-x', 'dfdesigner'],
    ['icon-themes/datawave/passes/04-x', 'DFtawave', 'Icon', '04-x', 'dftawave'],
    ['identity/preview', 'DFDesign', 'identity', 'preview', 'dfdesign'],
    ['icon-themes/admin/passes/Board', 'DFDesign', 'icon-themes/admin', 'Board', 'dfdesign'],
    ['app-themes/video/passes/Board', 'DFDesign', 'app-themes/video', 'Board', 'dfdesign'],
  ]) {
    const folder = 'D:/DFS/art/' + relative;
    assert.deepEqual(inferGrouping(folder, roots), { project, subject, title, app });
    assert.equal(servingRoot(folder, roots), 'D:/DFS');
  }
});

test('uses the nearest app ancestor without changing fallback serving roots', () => {
  for (const [folder, subject, title, root] of [
    ['D:/Lib/DFtawave/Personal Server/model-eval/runs/2026-12-12-0137',
      'model-eval', '0137', 'D:/Lib/DFtawave/Personal Server/model-eval'],
    ['D:/Lib/DFtawave/.scratch/2026-12-12-004-x', '', '004-x', 'D:/Lib/DFtawave'],
    ['D:/Lib/DFVox/datawave/Board', '', 'Board', 'D:/Lib/DFVox'],
  ]) {
    assert.deepEqual(inferGrouping(folder, roots), { project: 'DFtawave', subject, title, app: 'dftawave' });
    assert.equal(servingRoot(folder, roots), root);
  }
});

test('falls back to the grandparent and honors configured roots', () => {
  assert.deepEqual(inferGrouping('D:/GP-not/Grandparent/Parent/Board', roots),
    { project: 'Grandparent', subject: '', title: 'Board', app: '' });
  assert.deepEqual(inferGrouping('D:/Other/Topic/out', { ...roots, gp: 'D:/Other' }),
    { project: 'GP', subject: 'Topic', title: 'out', app: '' });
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
    assert.deepEqual(inferGrouping(folder, overlapping), { project, subject: '', title, app: '' });
    assert.equal(servingRoot(folder, overlapping), root);
  }
  const unrelated = 'C:/Users/Test/Temp/claude/worker/session/scratchpad-other/Board';
  assert.deepEqual(inferGrouping(unrelated, roots), { project: 'session', subject: '', title: 'Board', app: '' });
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

test('groups with all, some, and no configured roots', () => {
  const folder = 'E:/Projects/Toolkit/Pass';
  assert.equal(inferGrouping(folder, roots).project, 'Toolkit');
  assert.equal(inferGrouping(folder, { projects: roots.projects }).project, 'Toolkit');
  assert.equal(inferGrouping(folder, {}).project, 'Projects');
});
