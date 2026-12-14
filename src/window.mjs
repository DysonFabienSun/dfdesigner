import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { DFSHELL, startWindowHost, WINDOW_APP_ID, windowLog } from './dfshell.mjs';
import { createQueue } from './storage.mjs';

const run = promisify(execFile);
const script = fileURLToPath(new URL('./activate-window.ps1', import.meta.url));
const repo = fileURLToPath(new URL('..', import.meta.url));

async function nativeWindow(mode, caption) {
  const args = [
    '-NoProfile', '-NonInteractive', '-File', script,
    '-HostPath', DFSHELL, '-AppId', WINDOW_APP_ID,
    '-NodePath', process.execPath, '-RepoRoot', repo, '-Mode', mode,
  ];
  if (caption !== undefined) args.push('-Caption', caption);
  try {
    const { stdout } = await run('pwsh', args, { windowsHide: true, timeout: 5000 });
    if (stdout.trim()) console.log(stdout.trim());
    return true;
  } catch (error) {
    if (error.code === 3) return false;
    throw new Error(error.stderr?.trim() || error.message, { cause: error });
  }
}

export function createViewerWindow(events, signal) {
  const enqueueNative = createQueue();
  let pendingShow;
  let operation;
  let focusRequested;
  let wake;
  let caption;

  function deliver() {
    if (pendingShow && events.send('show', pendingShow, { viewerOnly: true })) pendingShow = undefined;
  }

  async function ensureWindow() {
    if (!events.viewerConnected) {
      // A window that survived a server restart usually reconnects in 500 ms.
      await Promise.race([delay(650, undefined, { signal }), new Promise(resolve => { wake = resolve; })]);
    }
    signal.throwIfAborted();
    const mode = focusRequested ? 'focus' : 'attention';
    let focused = mode === 'focus';
    if (await enqueueNative(() => nativeWindow(mode))) {
      await waitForViewer(signal);
    } else {
      const child = await startWindowHost(signal);
      const exit = new AbortController();
      const onExit = code => exit.abort(new Error(`DFShell exited before the viewer connected (code ${code}). See ${windowLog}.`));
      child.once('exit', onExit);
      if (child.exitCode !== null) onExit(child.exitCode);
      try {
        await waitForViewer(AbortSignal.any([signal, exit.signal]));
        focused = focusRequested;
        const ready = await enqueueNative(() => nativeWindow(focused ? 'focus' : 'prepare'));
        if (!ready) throw new Error(`DFShell window closed during startup. See ${windowLog}.`);
      } finally {
        child.off('exit', onExit);
      }
    }
    // An open can arrive while an earlier show is being delivered.
    if (focusRequested && !focused) await enqueueNative(() => nativeWindow('focus'));
    deliver();
  }

  async function waitForViewer(cancel) {
    const deadline = Date.now() + 12000;
    while (!events.viewerConnected) {
      if (Date.now() >= deadline) throw new Error(`DFShell viewer did not connect. See ${windowLog}.`);
      // Node wraps abort reasons in AbortError for timer promises.
      await Promise.race([delay(250, undefined, { signal: cancel }), new Promise(resolve => { wake = resolve; })])
        .catch(error => { throw error.cause ?? error; });
    }
    cancel.throwIfAborted();
  }

  return {
    show(show, { focus = false } = {}) {
      if (show) pendingShow = show;
      focusRequested ||= focus;
      deliver();
      operation ??= ensureWindow().finally(() => {
        operation = undefined;
        focusRequested = false;
        wake = undefined;
      });
      return operation;
    },
    connected() {
      wake?.();
      deliver();
    },
    setTitle(title) {
      if (caption === title) return;
      caption = title;
      enqueueNative(async () => {
        if (caption !== title || signal.aborted) return;
        if (!await nativeWindow('title', title) && caption === title) caption = undefined;
      }).catch(error => {
        if (caption === title) caption = undefined;
        console.error('Could not update the DFShell caption:', error.message);
      });
    },
    disconnected() {
      if (!events.viewerConnected) caption = undefined;
    },
  };
}
