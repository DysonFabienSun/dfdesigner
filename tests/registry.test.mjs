import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { createRegistry, passId } from '../src/registry.mjs';

test('uses the same id for normalized paths regardless of case', () => {
  assert.equal(passId('D:/Passes/Board'), passId('d:\\passes\\..\\passes\\board'));
});

test('registers atomically and re-show updates time and explicit fields', async t => {
  const scratch = path.resolve('.scratch/2026-12-09-001');
  await mkdir(scratch, { recursive: true });
  const data = await mkdtemp(path.join(scratch, 'registry-'));
  t.after(() => rm(data, { force: true, recursive: true }));
  const registry = createRegistry(data);
  const roots = { projects: 'D:/Projects', gp: 'D:/GP', art: 'D:/Art' };
  const folder = 'D:/Projects/Example/Board';
  const initial = await registry.register(folder, roots, {}, new Date('2026-12-09T00:00:00Z'));
  const updated = await registry.register(folder, roots, { project: 'Override', subject: '', title: 'Title' },
    new Date('2026-12-09T00:00:01Z'));
  assert.deepEqual(await registry.list(), [updated]);
  assert.deepEqual(await registry.get(initial.id), {
    ...initial, project: 'Override', subject: '', title: 'Title', lastShownAt: '2026-12-09T00:00:01.000Z',
  });
  await Promise.all(['A', 'B'].map(name => registry.register(folder + name, roots)));
  assert.equal((await registry.list()).length, 3);
});
