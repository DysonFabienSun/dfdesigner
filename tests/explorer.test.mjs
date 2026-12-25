import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { explorerManifest, explorerTarget } from '../src/explorer.mjs';
import { createRegistry } from '../src/registry.mjs';

test('scope Explorer actions to one registered board and reject reparse points', async t => {
  const scratch = path.resolve('.scratch/2026-12-21-darkroom-explorer');
  await mkdir(scratch, { recursive: true });
  const dir = await mkdtemp(path.join(scratch, 'viewer-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const root = path.join(dir, 'Darkroom fixture with spaces');
  const roll = path.join(root, 'rolls', 'L1-fixture');
  const outside = path.join(dir, 'Outside');
  const tiff = path.join(root, 'cache', 'fixture.A', '0123456789abcdef.tif');
  await mkdir(roll, { recursive: true });
  await mkdir(path.dirname(tiff), { recursive: true });
  await mkdir(outside);
  await writeFile(tiff, 'fixture bytes');
  await symlink(outside, path.join(root, 'rolls', 'L2-junction'), process.platform === 'win32' ? 'junction' : 'dir');
  for (const folder of ['S8-colour.curves/results', 'summary/final']) {
    const relative = 'rolls/L1-fixture/steps/' + folder;
    const dir = path.join(root, relative);
    await mkdir(dir, { recursive: true });
    const name = '03 - C (L1b).tif';
    await writeFile(path.join(dir, name), 'fixture');
    const manifest = await explorerManifest({ root, actions: [
      { id: 'folder', label: 'Open', relative },
      { id: 'file', label: 'Select', relative: relative + '/' + name },
    ] });
    assert.deepEqual(await explorerTarget(manifest, 'folder'), { target: dir, select: false });
    assert.deepEqual(await explorerTarget(manifest, 'file'), { target: path.join(dir, name), select: true });
  }
  for (const tail of ['summary/final/../01 - A.tif', 'summary/final/01 - A.exe',
                      'S8-colour.curves/img/01 - A.tif', 'summary/final/01 - A:stream.tif']) {
    await assert.rejects(explorerManifest({ root, actions: [
      { id: 'bad', label: 'Bad', relative: 'rolls/L1-fixture/steps/' + tail },
    ] }), /Expected a roll directory/);
  }
  const actions = [
    { id: 'roll-L1', label: 'Open roll in Explorer', relative: 'rolls/L1-fixture' },
    { id: 'tiff-0', label: 'Show TIFF in Explorer', relative: 'cache/fixture.A/0123456789abcdef.tif' },
    { id: 'roll-L2', label: 'Junction', relative: 'rolls/L2-junction' },
    { id: 'roll-L3', label: 'Missing', relative: 'rolls/L3-missing' },
  ];
  const explorer = { item: 'board.html', ...await explorerManifest({ root, actions }) };
  const registry = createRegistry(dir);
  const roots = { gp: dir, projects: dir, art: dir };
  const pass = await registry.register(roll, roots, {}, undefined, explorer);
  assert(!Object.hasOwn(pass, 'explorer'));
  assert.equal(await registry.explorer(pass.id, 'another.html'), undefined);
  const saved = await registry.explorer(pass.id, 'board.html');
  assert.deepEqual(await explorerTarget(saved, 'roll-L1'), { target: roll, select: false });
  assert.deepEqual(await explorerTarget(saved, 'tiff-0'), { target: tiff, select: true });
  await assert.rejects(explorerTarget(saved, tiff), /unavailable/);
  await assert.rejects(explorerTarget(saved, 'roll-L2'), /missing or moved/);
  await assert.rejects(explorerTarget(saved, 'roll-L3'), /missing or moved/);
  await assert.rejects(explorerManifest({ root, actions: [
    { id: 'outside', label: 'Outside', relative: 'cache/../0123456789abcdef.tif' },
  ] }), /Expected a roll directory/);
});
