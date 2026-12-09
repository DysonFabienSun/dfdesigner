import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';

const egoModule = new URL('../src/ego.mjs', import.meta.url);

function launchArgs(env) {
  const script = `
    import { egoLaunchArgs } from ${JSON.stringify(egoModule.href)};
    console.log(JSON.stringify(egoLaunchArgs({ id: 'fixture', item: 'Board 1.html' })));
  `;
  return JSON.parse(execFileSync(process.execPath, ['--input-type=module', '--eval', script], {
    encoding: 'utf8', env, windowsHide: true,
  }));
}

test('Ego window launch arguments use a profile independent of the data folder', async t => {
  const scratch = path.resolve('.scratch/2026-12-09-005');
  await mkdir(scratch, { recursive: true });
  const data = await mkdtemp(path.join(scratch, 'data-'));
  t.after(() => rm(data, { force: true, recursive: true }));

  const env = { DFD_DATA_DIR: data };
  const appArg = '--app=http://127.0.0.1:47800/#/pass/fixture/Board%201.html';
  const defaultProfile = path.resolve('D:/1. Workflow/2. Resources (for Projects)/DFS/DFDesigner/ego-profile');
  assert.deepEqual(launchArgs(env), [appArg, '--user-data-dir=' + defaultProfile]);

  const override = path.join(scratch, 'owner override', 'profile');
  assert.deepEqual(launchArgs({ ...env, DFD_EGO_PROFILE: override }), [
    appArg, '--user-data-dir=' + override,
  ]);
});
