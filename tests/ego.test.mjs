import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';

const egoModule = new URL('../src/ego.mjs', import.meta.url);

function launchArgs(env) {
  const script = `
    import { egoLaunchArgs } from ${JSON.stringify(egoModule.href)};
    const show = { id: 'fixture', item: 'Board 1.html' };
    console.log(JSON.stringify({ pass: egoLaunchArgs(show), root: egoLaunchArgs(undefined) }));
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
  const launch = launchArgs(env);
  assert.deepEqual(launch.pass, [appArg, '--user-data-dir=' + defaultProfile]);
  assert.deepEqual(launch.root, ['--app=http://127.0.0.1:47800/', '--user-data-dir=' + defaultProfile]);

  const override = path.join(scratch, 'owner override', 'profile');
  assert.deepEqual(launchArgs({ ...env, DFD_EGO_PROFILE: override }).pass, [
    appArg, '--user-data-dir=' + override,
  ]);
});

test('Ego activation passes the requested mode and defaults to focus', () => {
  const script = `
    import assert from 'node:assert/strict';
    import childProcess from 'node:child_process';
    import { EventEmitter } from 'node:events';
    import { syncBuiltinESMExports } from 'node:module';
    const argsByCall = [];
    childProcess.spawn = (command, args) => {
      assert.equal(command, 'pwsh');
      assert.match(args[3], /activate-window\\.ps1$/);
      argsByCall.push(args.slice(6));
      return new EventEmitter();
    };
    syncBuiltinESMExports();
    const { activateEgo } = await import(${JSON.stringify(egoModule.href)});

    activateEgo('attention');
    activateEgo('focus');
    activateEgo();
    assert.deepEqual(argsByCall, [['-Mode', 'attention'], ['-Mode', 'focus'], ['-Mode', 'focus']]);
  `;
  execFileSync(process.execPath, ['--input-type=module', '--eval', script], { windowsHide: true });
});

test('Ego icon keeper starts once and can be replaced after exit or spawn failure', () => {
  const script = `
    import assert from 'node:assert/strict';
    import childProcess from 'node:child_process';
    import { EventEmitter } from 'node:events';
    import { syncBuiltinESMExports } from 'node:module';
    const children = [];
    childProcess.spawn = (command, args, options) => {
      assert.equal(command, 'pwsh');
      assert.match(args[3], /icon-keeper\\.ps1$/);
      assert.equal(args.at(-1), '-Launch');
      assert.deepEqual(options, { windowsHide: true, stdio: 'ignore' });
      const child = new EventEmitter();
      child.unref = () => { child.unreferenced = true; };
      children.push(child);
      return child;
    };
    syncBuiltinESMExports();
    const { ensureIconKeeper } = await import(${JSON.stringify(egoModule.href)});

    ensureIconKeeper();
    ensureIconKeeper();
    assert.equal(children.length, 1);
    assert.equal(children[0].unreferenced, true);

    children[0].emit('exit', 0);
    ensureIconKeeper();
    assert.equal(children.length, 2);

    const errors = [];
    console.error = (...values) => errors.push(values.join(' '));
    children[1].emit('error', new Error('simulated spawn failure'));
    assert.match(errors[0], /simulated spawn failure/);
    ensureIconKeeper();
    children[1].emit('exit', 1);
    ensureIconKeeper();
    assert.equal(children.length, 3);
  `;
  execFileSync(process.execPath, ['--input-type=module', '--eval', script], { windowsHide: true });
});
