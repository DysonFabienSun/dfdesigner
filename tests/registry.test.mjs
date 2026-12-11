import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { createRegistry, passId } from '../src/registry.mjs';

test('uses the same id for normalized paths regardless of case', () => {
  assert.equal(passId('D:/Passes/Board'), passId('d:\\passes\\..\\passes\\board'));
});

const roots = { projects: 'D:/Projects', gp: 'D:/GP', art: 'D:/Art' };

async function fixture(t) {
  const scratch = path.resolve('.scratch/2026-12-09-001');
  await mkdir(scratch, { recursive: true });
  const data = await mkdtemp(path.join(scratch, 'registry-'));
  t.after(() => rm(data, { force: true, recursive: true }));
  return { registry: createRegistry(data), file: path.join(data, 'registry.json') };
}

test('registers atomically and re-show updates time and explicit fields', async t => {
  const { registry, file } = await fixture(t);
  const folder = 'D:/Projects/Example/Board';
  const initial = await registry.register(folder, roots, {}, new Date('2026-12-09T00:00:00Z'));
  const overrides = { project: 'Override', subject: 'QA', title: '2026-12-09-Title' };
  const updated = await registry.register(folder, roots, overrides,
    new Date('2026-12-09T00:00:01Z'));
  assert.deepEqual(await registry.list(roots), [updated]);
  assert.deepEqual(await registry.get(initial.id, roots), {
    ...initial, ...overrides, lastShownAt: '2026-12-09T00:00:01.000Z',
  });
  assert.deepEqual(JSON.parse(await readFile(file, 'utf8')).passes, [{
    id: initial.id, path: folder, overrides, registeredAt: initial.registeredAt, lastShownAt: updated.lastShownAt,
  }]);
  await Promise.all(['A', 'B'].map(name => registry.register(folder + name, roots)));
  assert.equal((await registry.list(roots)).length, 3);
});

test('re-infers legacy grouping and removes legacy fields on the next write', async t => {
  const { registry, file } = await fixture(t);
  const folder = 'D:/Projects/Example/.scratch/2026-12-09-Board';
  const metadata = {
    id: passId(folder), path: folder,
    registeredAt: '2026-12-09T00:00:00.000Z', lastShownAt: '2026-12-10T00:00:00.000Z',
  };
  const legacy = { ...metadata, project: 'Legacy', subject: 'QA', title: 'Previous title' };
  await writeFile(file, JSON.stringify({ passes: [legacy] }));
  assert.deepEqual(await registry.get(metadata.id, roots), {
    ...metadata, project: 'Example', subject: '', title: 'Board',
  });
  assert.equal((await registry.list({ ...roots, gp: 'D:/Projects/Example', projects: 'D:/Elsewhere' }))[0].project, 'GP');
  assert.deepEqual(JSON.parse(await readFile(file, 'utf8')).passes, [legacy]);
  await registry.register('D:/Projects/Other/Pass', roots);
  assert.deepEqual(JSON.parse(await readFile(file, 'utf8')).passes[0], { ...metadata, overrides: {} });
});

test('uses another pass’s inferred project spelling in both list and get', async t => {
  const { registry } = await fixture(t);
  const overridden = 'D:/Projects/dfdesigner/Overridden';
  const overrides = { project: 'DFDesigner', subject: 'QA' };
  await registry.register(overridden, roots, overrides);
  assert.equal((await registry.get(passId(overridden), roots)).project, 'DFDesigner');
  await registry.register('D:/Projects/dfdesigner/Inferred', roots, { project: 'Other' });
  const listed = await registry.list(roots);
  assert.deepEqual(listed.map(pass => pass.project), ['dfdesigner', 'Other']);
  assert.deepEqual(await registry.get(passId(overridden), roots), listed[0]);
  assert.equal(listed[0].subject, 'QA');
});
