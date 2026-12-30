import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createRegistry, isPage, passId } from '../src/registry.mjs';

test('uses the same id for normalized paths regardless of case', () => {
  assert.equal(passId('D:/Passes/Board'), passId('d:\\passes\\..\\passes\\board'));
});

const roots = { projects: 'D:/Projects', gp: 'D:/GP', art: 'D:/Art' };

test('remembers a page and gives the owner’s choice priority over shows', async t => {
  const { registry } = await fixture(t);
  const folder = 'D:/Projects/Example/Page';
  const { id } = await registry.register(folder, roots);
  assert.equal(isPage(await registry.get(id, roots)), false);
  assert.equal(isPage(await registry.register(folder, roots, {}, undefined, undefined, true)), true);
  assert.equal(isPage(await registry.register(folder, roots)), true);
  await registry.setPage(id, false);
  assert.equal(isPage(await registry.register(folder, roots, {}, undefined, undefined, true)), false);
  await registry.setPage(id, true);
  assert.equal(isPage(await registry.register(folder, roots)), true);
});

async function fixture(t) {
  const scratch = path.resolve('.scratch/tests');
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
    id: initial.id, path: folder, overrides, registeredAt: initial.registeredAt, lastShownAt: updated.lastShownAt, mark: 'new',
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
    ...metadata, project: 'Example', subject: '', title: 'Board', app: '', colour: '', ground: '', icon: '',
  });
  assert.equal((await registry.list({ ...roots, gp: 'D:/Projects/Example', projects: 'D:/Elsewhere' }))[0].project, 'GP');
  assert.deepEqual(JSON.parse(await readFile(file, 'utf8')).passes, [legacy]);
  await registry.register('D:/Projects/Other/Pass', roots);
  assert.deepEqual(JSON.parse(await readFile(file, 'utf8')).passes[0], { ...metadata, overrides: {} });
});

test('uses another pass’s inferred project spelling in both list and get', async t => {
  const { registry } = await fixture(t);
  const overridden = 'D:/Projects/toolkit/Overridden';
  const overrides = { project: 'Toolkit', subject: 'QA' };
  await registry.register(overridden, roots, overrides);
  assert.equal((await registry.get(passId(overridden), roots)).project, 'Toolkit');
  await registry.register('D:/Projects/toolkit/Inferred', roots, { project: 'Other' });
  const listed = await registry.list(roots);
  assert.deepEqual(listed.map(pass => pass.project), ['toolkit', 'Other']);
  assert.deepEqual(await registry.get(passId(overridden), roots), listed[0]);
  assert.equal(listed[0].subject, 'QA');
});

test('assigns app colour from the final project after explicit overrides', async t => {
  const { registry } = await fixture(t);
  const folder = 'D:/Projects/dfdesigner/Board';
  for (const [overrides, project, app] of [
    [{}, 'DFDesigner', 'dfdesigner'],
    [{ project: 'Fixture' }, 'Fixture', ''],
    [{ project: 'dflow' }, 'dflow', 'dflow'],
    [{ project: 'Video tool' }, 'Video tool', 'video'],
  ]) {
    const pass = await registry.register(folder, roots, overrides);
    assert.equal(pass.project, project);
    assert.equal(pass.app, app);
  }
});

test('resolves stored projects for existing passes and preserves built-in keys', async t => {
  const { registry, file } = await fixture(t);
  const icon = await registry.register('D:/Art/icon-themes/DFSTATION/passes/01-x', roots);
  const station = await registry.register('D:/Projects/2026-12-12, Project, dfstation mk1/02-x', roots);
  const flow = await registry.register('D:/Projects/dflow/03-x', roots);
  const alias = await registry.register('D:/Stray/Station-sketches/passes/04-x', roots);
  assert.equal(icon.project, 'DFDesign');
  await writeFile(path.join(path.dirname(file), 'projects.json'), JSON.stringify({ projects: {
    dfstation: { name: 'DFStation', color: '#e0a040', aliases: ['dfstation', 'station-sketches'] },
    dflow: { name: 'DFlow', color: '#abc', aliases: ['flow'] },
  } }));
  const passes = new Map((await registry.list(roots)).map(pass => [pass.id, pass]));
  for (const pass of [icon, station, alias]) {
    assert.equal(passes.get(pass.id).project, 'DFStation');
    assert.equal(passes.get(pass.id).app, 'dfstation');
  }
  assert.equal(passes.get(icon.id).subject, 'Icon');
  assert.equal(passes.get(icon.id).colour, '#e0a040');
  assert.equal(passes.get(icon.id).ground, 'color-mix(in srgb, #e0a040 22%, var(--dfs-night-c0))');
  assert.equal(passes.get(flow.id).app, 'dflow');
  assert.deepEqual(await registry.get(icon.id, roots), passes.get(icon.id));
});

test('a shown pass is new until it has been seen, then updated', async context => {
  const directory = await mkdtemp(path.join(tmpdir(), 'dfd-marks-'));
  context.after(() => rm(directory, { recursive: true, force: true }));
  const registry = createRegistry(directory);
  const show = (name = 'd01-first', overrides = {}) => registry.register('D:/fixture/project/passes/' + name, {}, overrides);
  const { id, mark } = await show();
  assert.equal(mark, 'new');
  assert.equal((await show()).mark, 'new');
  await registry.markSeen(id);
  assert.equal((await registry.get(id, {})).mark, 'new');
  assert.equal((await show('d01-first', { title: 'D1 Another name' })).mark, 'updated');
  await registry.clearMark(id);
  assert.equal((await registry.get(id, {})).mark, undefined);
  assert.equal((await show()).mark, 'updated');
  // Shown again while on screen.
  const second = await show('d02-second');
  await registry.markSeen(second.id, true);
  assert.equal((await registry.get(second.id, {})).mark, 'updated');
  await show('d03-third');
  await registry.clearMarks();
  assert.deepEqual((await registry.list({})).filter(pass => pass.mark || pass.seen), []);
  // Marked as read without being opened, so the next show is an update.
  assert.equal((await show('d03-third')).mark, 'updated');
});

test('restoring a card from All boards changes only its Recent timestamp', async context => {
  const directory = await mkdtemp(path.join(tmpdir(), 'dfd-recent-'));
  context.after(() => rm(directory, { recursive: true, force: true }));
  const registry = createRegistry(directory);
  const { id } = await registry.register('D:/fixture/project/passes/d01-first', {});
  await registry.markSeen(id);
  const before = await registry.get(id, {});
  const now = new Date(Date.parse(before.lastShownAt) + 1000);
  await registry.bringToRecent(id, now);
  assert.deepEqual(await registry.get(id, {}), { ...before, recentAt: now.toISOString() });
  assert.equal(await registry.bringToRecent('000000000000'), null);
});

test('a board marked as unread stays so until read, and shows again as updated', async context => {
  const directory = await mkdtemp(path.join(tmpdir(), 'dfd-marks-'));
  context.after(() => rm(directory, { recursive: true, force: true }));
  const registry = createRegistry(directory);
  const show = () => registry.register('D:/fixture/project/passes/d01-first', {});
  const { id, lastShownAt } = await show();
  await registry.markSeen(id);
  await registry.markUnread(id);
  let pass = await registry.get(id, {});
  assert.deepEqual([pass.mark, pass.seen, pass.recentAt], ['unread', undefined, undefined]);
  const pulled = new Date(Date.now() + 1000);
  await registry.markUnread(id, true, pulled);
  await registry.clearMark(id);
  pass = await registry.get(id, {});
  assert.deepEqual([pass.mark, pass.recentAt, pass.lastShownAt], [undefined, pulled.toISOString(), lastShownAt]);
  await registry.markUnread(id);
  assert.equal((await show()).mark, 'updated');
  assert.equal(await registry.markUnread('000000000000'), null);
});

test('a lettered revision is an update, another board with the same number is new', async context => {
  const directory = await mkdtemp(path.join(tmpdir(), 'dfd-marks-'));
  context.after(() => rm(directory, { recursive: true, force: true }));
  const registry = createRegistry(directory);
  const mark = async (name, project = 'Shop') => (await registry.register('D:/fixture/' + project + '/passes/' + name, {}, { project, subject: 'UI' })).mark;
  assert.equal(await mark('d04-cards'), 'new');
  assert.equal(await mark('d04b-other-name'), 'updated');
  assert.equal(await mark('d04-chin-compare'), 'new');
  assert.equal(await mark('d05b-no-earlier-one'), 'new');
  assert.equal(await mark('d04c-cards', 'Another'), 'new');
});
