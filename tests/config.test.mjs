import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { parseLocalConfig } from '../src/config.mjs';

const run = promisify(execFile);

async function scratch(t) {
  const folder = await mkdtemp(path.join(os.tmpdir(), 'dfd-config-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  return folder;
}

test('parses a valid local config and rejects invalid values', async t => {
  const file = path.join(await scratch(t), 'config.local.json');
  assert.equal(await parseLocalConfig(file), undefined);
  await writeFile(file, '{"dataDir":"C:/Data","roots":{"projects":"D:/Projects"}}');
  const config = await parseLocalConfig(file);
  assert.equal(config.dataDir, 'C:\\Data');
  assert.equal(config.roots.projects, 'D:\\Projects');
  for (const [text, pattern] of [
    ['{', /Invalid JSON in .*config\.local\.json/],
    ['{"extra":"C:/x"}', /Unknown key extra in .*config\.local\.json/],
    ['{"dataDir":42}', /Invalid dataDir/],
    ['{"browser":"relative/browser.exe"}', /Invalid browser/],
    ['{"dataDir":"/no-drive"}', /Invalid dataDir/],
    ['{"roots":{"gp":"relative"}}', /Invalid roots\.gp/],
    ['{"port":"47810"}', /Invalid port/],
    ['{"port":65535}', /Invalid port/],
  ]) {
    await writeFile(file, text);
    await assert.rejects(parseLocalConfig(file), pattern);
  }
});

test('environment overrides the local file, which overrides the defaults', async t => {
  // A copy of config.mjs reads its own config.local.json, never the real one.
  const repo = await scratch(t);
  const data = path.join(repo, 'data');
  await mkdir(path.join(repo, 'src'));
  await mkdir(data);
  await writeFile(path.join(repo, 'package.json'), '{"type":"module"}');
  const module = path.join(repo, 'src', 'config.mjs');
  await cp(fileURLToPath(new URL('../src/config.mjs', import.meta.url)), module);
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('DFD_')));
  const resolve = async overrides => {
    const script = `const c = await import(${JSON.stringify(pathToFileURL(module).href)});
      console.log(JSON.stringify([c.DATA_DIR, c.DFSHELL_PATH, c.BROWSER, await c.readRoots()]));`;
    const { stdout } = await run(process.execPath, ['--input-type=module', '-e', script], { env: { ...env, ...overrides } });
    return JSON.parse(stdout);
  };

  const [defaultData, defaultShell, defaultBrowser, noRoots] = await resolve({ LOCALAPPDATA: 'C:\\Local' });
  assert.equal(defaultData, 'C:\\Local\\DFDesigner');
  assert.equal(defaultShell, path.join(repo, 'dfshell', 'dfshell.exe'));
  assert.match(defaultBrowser, /msedge\.exe$/);
  assert.deepEqual(noRoots, {});

  await writeFile(path.join(repo, 'config.local.json'), JSON.stringify({
    dataDir: data, dfshell: 'C:/local/dfshell.exe', browser: 'C:/local/browser.exe',
    roots: { projects: 'C:/local/projects', gp: 'C:/local/gp' },
  }));
  await writeFile(path.join(data, 'config.json'), '{"roots":{"gp":"C:/data/gp"}}');
  assert.deepEqual(await resolve({}), [data, 'C:\\local\\dfshell.exe', 'C:\\local\\browser.exe',
    { projects: 'C:\\local\\projects', gp: 'C:/data/gp' }]);

  const ports = async overrides => {
    const script = `const c = await import(${JSON.stringify(pathToFileURL(module).href)});
      console.log(JSON.stringify([c.PORT, c.BOARD_PORT, c.APP_ID]));`;
    const { stdout } = await run(process.execPath, ['--input-type=module', '-e', script], { env: { ...env, ...overrides } });
    return JSON.parse(stdout);
  };
  assert.deepEqual(await ports({}), [47800, 47801, 'DFS.DFDesigner']);
  await writeFile(path.join(repo, 'config.local.json'), JSON.stringify({ dataDir: data, port: 47810 }));
  assert.deepEqual(await ports({}), [47810, 47811, 'DFS.DFDesigner.Port47810']);
  assert.deepEqual(await ports({ DFD_PORT: '47820', DFD_DFSHELL_APP_ID: 'DFS.Test' }), [47820, 47821, 'DFS.Test']);

  const [envData, envShell, envBrowser] = await resolve({
    DFD_DATA_DIR: 'C:/env/data', DFD_DFSHELL_PATH: 'C:/env/dfshell.exe', DFD_BROWSER_PATH: 'C:/env/browser.exe',
  });
  assert.deepEqual([envData, envShell, envBrowser], ['C:\\env\\data', 'C:\\env\\dfshell.exe', 'C:\\env\\browser.exe']);
});
