import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { createProjects } from '../src/projects.mjs';

async function fixture(t) {
  const scratch = path.resolve('.scratch/2026-12-12-018-sidebar');
  await mkdir(scratch, { recursive: true });
  const data = await mkdtemp(path.join(scratch, 'projects-'));
  t.after(() => rm(data, { force: true, recursive: true }));
  return { data, store: createProjects(data), file: path.join(data, 'projects.json') };
}

test('creates, replaces and clears a case-insensitive stored project', async t => {
  const { store, file } = await fixture(t);
  const builtIn = (await store.list()).find(project => project.name === 'DFlow');
  assert.equal(builtIn.source, 'built-in');
  assert.deepEqual([builtIn.color, builtIn.ground], ['#BD423A', '#1A1514']);
  assert.deepEqual(await store.set({ name: 'DFlow', color: '#abcdef', ground: '#123', aliases: ['one', 'two'] }), {
    project: { name: 'DFlow', color: '#abcdef', ground: '#123', aliases: ['one', 'two'], source: 'set', icon: null },
  });
  const { project } = await store.set({ name: 'DFlow', color: '#38A' });
  assert.deepEqual(project, { name: 'DFlow', color: '#38A', ground: 'auto', aliases: ['one', 'two'], source: 'set', icon: null });
  await store.set({ name: 'DFlow', color: '#38A', aliases: ['three'] });
  assert.deepEqual(JSON.parse(await readFile(file, 'utf8')), { projects: {
    dflow: { name: 'DFlow', color: '#38A', aliases: ['three'] },
  } });
  assert.deepEqual(await store.set({ name: 'dFLoW', clear: true }), { project: builtIn });
  assert.deepEqual(JSON.parse(await readFile(file, 'utf8')), { projects: {} });
  await store.set({ name: 'DFStation', color: '#E0A040' });
  assert.ok((await store.list()).some(entry => entry.name === 'DFStation'));
  assert.deepEqual(await store.set({ name: 'dfstation', clear: true }), { project: null });
  assert.ok(!(await store.list()).some(entry => entry.name === 'DFStation'));
});

test('rejects invalid project changes before writing', async t => {
  const { data, store } = await fixture(t);
  for (const change of [{ color: 'orange' }, { color: '#abc', ground: '#1234' }, { color: '#12345678' }, { color: '#abc\n' }]) {
    assert.deepEqual(await store.set({ name: 'DFStation', ...change }), { error: 'Expected a colour like #E0A040.' });
  }
  assert.deepEqual(await store.set({ name: 'DFStation', clear: true, aliases: [] }), { error: '--clear cannot be combined with other flags.' });
  assert.deepEqual(await readdir(data), []);
});

test('serializes concurrent writes and leaves a complete projects file', async t => {
  const { data, store, file } = await fixture(t);
  await store.set({ name: 'First', color: '#123' });
  await Promise.all([
    store.set({ name: 'Second', color: '#abc' }),
    store.set({ name: 'First', color: '#456' }),
    store.set({ name: 'Third', color: '#def' }),
    ...Array.from({ length: 8 }, () => readFile(file, 'utf8').then(contents => {
      assert.ok(JSON.parse(contents).projects.first);
    })),
  ]);
  assert.deepEqual(JSON.parse(await readFile(file, 'utf8')), { projects: {
    second: { name: 'Second', color: '#abc', aliases: [] },
    first: { name: 'First', color: '#456', aliases: [] },
    third: { name: 'Third', color: '#def', aliases: [] },
  } });
  assert.deepEqual(await readdir(data), ['projects.json']);
});

test('keeps built-in aliases unless aliases are given', async t => {
  const { store } = await fixture(t);
  assert.deepEqual((await store.set({ name: 'DFtawave', color: '#123' })).project.aliases, ['datawave']);
  assert.deepEqual((await store.set({ name: 'DFtawave', color: '#123', aliases: ['other'] })).project.aliases, ['other']);
});

test('copies a shared icon and preserves independent project fields', async t => {
  const { data, store } = await fixture(t);
  const source = path.join(data, 'fixture.png');
  const pixels = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64');
  await writeFile(source, pixels);
  const builtIn = (await store.list()).find(entry => entry.name === 'DFtawave');
  const { project } = await store.set({ name: 'DFtawave', icon: source });
  assert.match(path.basename(project.icon), /^[a-f0-9]{16}\.png$/);
  assert.notEqual(project.icon, source);
  assert.deepEqual(project, { ...builtIn, icon: project.icon });
  const shared = await store.set({ name: 'Unlisted', icon: source });
  assert.deepEqual(shared.project, {
    name: 'Unlisted', color: '', ground: '', aliases: [], source: 'built-in', icon: project.icon,
  });
  await rm(source);
  assert.deepEqual(await readFile(project.icon), pixels);
  const coloured = await store.set({ name: 'DFtawave', color: '#123', ground: '#456' });
  assert.equal(coloured.project.icon, project.icon);
  const aliased = await store.set({ name: 'DFtawave', aliases: ['wave'] });
  assert.deepEqual(aliased.project, { ...coloured.project, aliases: ['wave'] });
  assert.deepEqual((await store.set({ name: 'DFtawave', noIcon: true })).project, { ...aliased.project, icon: null });
  assert.deepEqual(await readFile(project.icon), pixels);
  await store.set({ name: 'Unlisted', noIcon: true });
  await assert.rejects(readFile(project.icon), { code: 'ENOENT' });
});

test('rejects invalid icons and conflicting icon or ground flags', async t => {
  const { data, store } = await fixture(t);
  const icon = path.join(data, 'fixture.png');
  const set = change => store.set({ name: 'DFDesigner', ...change });
  await writeFile(icon, 'not a PNG');
  assert.deepEqual(await set({ icon }), { error: 'Expected a PNG file up to 1 MB.' });
  const bytes = Buffer.alloc(1024 * 1024 + 1);
  Buffer.from('89504e470d0a1a0a', 'hex').copy(bytes);
  await writeFile(icon, bytes);
  assert.deepEqual(await set({ icon }), { error: 'Expected a PNG file up to 1 MB.' });
  assert.deepEqual(await set({ icon, noIcon: true }), { error: '--icon cannot be combined with --no-icon.' });
  assert.deepEqual(await set({ ground: '#123' }), { error: 'Expected --color with --ground.' });
  assert.deepEqual(await readdir(data), ['fixture.png']);
});
