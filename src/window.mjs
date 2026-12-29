import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { promisify } from 'node:util';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { startWindowHost, WINDOW_APP_ID, windowLog } from './dfshell.mjs';
import { createQueue } from './storage.mjs';

const run = promisify(execFile);
const script = fileURLToPath(new URL('./activate-window.ps1', import.meta.url));
const repo = fileURLToPath(new URL('..', import.meta.url));

async function nativeWindow(mode, { caption, onResult } = {}) {
  const args = [
    '-NoProfile', '-NonInteractive', '-File', script,
    '-AppId', WINDOW_APP_ID,
    '-NodePath', process.execPath, '-RepoRoot', repo, '-Mode', mode,
  ];
  if (caption !== undefined) args.push('-Caption', caption);
  try {
    const running = run('pwsh', args, { windowsHide: true, timeout: 5000 });
    // The result is printed before the notification sound, which would hold up the show.
    if (onResult) running.child.stdout.once('data', chunk => onResult(String(chunk)));
    const { stdout } = await running;
    if (stdout.trim()) console.log(stdout.trim());
    return true;
  } catch (error) {
    if (error.code === 3) return false;
    throw new Error(error.stderr?.trim() || error.message, { cause: error });
  }
}

export function createViewerWindow(events, signal, {
  native = nativeWindow, launch = startWindowHost, selectionTimeout = 25000,
} = {}) {
  const enqueueNative = createQueue();
  const pendingShows = new Map();
  // Whether the window is in front. Shows wait until this is known.
  let front;
  let operation;
  let focusRequested;
  let wake;
  let caption;
  let selection;

  function deliver() {
    // Keep a cold viewer on #/select until it accepts the click. Only a current
    // native stream can receive it, including after a brief disconnect.
    if (selection) {
      if (selection.ready && Date.now() < selection.message.expiresAt) {
        events.send('select', selection.message, { viewerOnly: true });
      }
      return;
    }
    if (front === undefined) return;
    for (const [id, show] of pendingShows) {
      if (events.send('show', { ...show, front }, { viewerOnly: true })) pendingShows.delete(id);
    }
  }

  async function ensureWindow() {
    if (!events.viewerConnected) {
      // A window that survived a server restart usually reconnects in 500 ms.
      await Promise.race([delay(650, undefined, { signal }), new Promise(resolve => { wake = resolve; })]);
    }
    signal.throwIfAborted();
    const mode = focusRequested || selection ? 'focus' : 'attention';
    let focused = mode === 'focus';
    const onResult = result => {
      front = mode === 'attention' && result.includes('foreground');
      deliver();
    };
    if (await enqueueNative(() => native(mode, { onResult }))) {
      await waitForViewer(signal);
    } else {
      front = false;
      const child = await launch(signal, { waitForShow: !!selection || pendingShows.size > 0 });
      const exit = new AbortController();
      const onExit = code => exit.abort(new Error(`DFShell exited before the viewer connected (code ${code}). See ${windowLog}.`));
      child.once('exit', onExit);
      if (child.exitCode !== null) onExit(child.exitCode);
      try {
        await waitForViewer(AbortSignal.any([signal, exit.signal]));
        focused = focusRequested || !!selection;
        const ready = await enqueueNative(() => native(focused ? 'focus' : 'prepare'));
        if (!ready) throw new Error(`The DFDesigner window could not be found after it loaded. It may still be open. See ${windowLog}.`);
      } finally {
        child.off('exit', onExit);
      }
    }
    // An open can arrive while an earlier show is being delivered.
    if ((focusRequested || selection) && !focused) {
      const ready = await enqueueNative(() => native('focus'));
      if (selection && !ready) throw new Error('The DFDesigner window closed before it could be focused.');
    }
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

  function finishSelection(error) {
    const request = selection;
    selection = undefined;
    clearTimeout(request.timer);
    if (error) request.reject(error);
    else request.resolve();
    if (!operation) {
      front = false;
      deliver();
      front = undefined;
    }
  }

  signal.addEventListener('abort', () => {
    if (selection) finishSelection(signal.reason);
  }, { once: true });

  return {
    activate(target) {
      const request = {
        ...Promise.withResolvers(),
        message: { ...target, token: randomUUID(), expiresAt: Date.now() + selectionTimeout },
      };
      if (selection) {
        clearTimeout(selection.timer);
        selection.reject(new Error('A newer board link was opened.'));
      }
      selection = request;
      request.timer = setTimeout(() => finishSelection(new Error('Board link timed out.')), selectionTimeout);
      this.show().then(() => {
        if (selection !== request) return;
        request.ready = true;
        deliver();
      }, error => {
        if (selection === request) finishSelection(error);
      });
      return request.promise;
    },
    selected(token, ok) {
      if (!selection?.ready || selection.message.token !== token) return false;
      finishSelection(ok ? undefined : new Error('The viewer could not open the linked board.'));
      return true;
    },
    show(show, { focus = false } = {}) {
      if (show) {
        pendingShows.delete(show.id);
        pendingShows.set(show.id, show);
        if (selection?.ready && !focus) return Promise.resolve();
      }
      focusRequested ||= focus;
      operation ??= ensureWindow().finally(() => {
        operation = undefined;
        front = undefined;
        focusRequested = false;
        wake = undefined;
      });
      return operation;
    },
    connected() {
      wake?.();
      // Deliver any shows left over from a failed attempt on the next connection.
      if (!operation) front = false;
      deliver();
      if (!operation) front = undefined;
    },
    setTitle(title) {
      if (caption === title) return;
      caption = title;
      enqueueNative(async () => {
        if (caption !== title || signal.aborted) return;
        if (!await native('title', { caption: title }) && caption === title) caption = undefined;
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
