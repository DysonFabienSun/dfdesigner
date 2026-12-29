import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import { DATA_DIR } from './config.mjs';
import { BROWSER } from './browser.mjs';
import { parseDeclaredWidth } from './ui/fit-hint.js';
import { imageBoard } from './share-image.mjs';
import { scrollForAssets } from './page-assets.mjs';

function connect(browser, signal, onEvent) {
  const input = browser.stdio[3];
  const output = browser.stdio[4].setEncoding('utf8');
  const pending = new Map();
  let nextId = 0;
  let buffer = '';

  function fail(error) {
    for (const { reject } of pending.values()) reject(error);
    pending.clear();
  }

  input.on('error', fail);
  output.on('error', fail);
  browser.on('error', fail);
  browser.on('exit', code => fail(new Error('Headless browser exited with code ' + code)));
  signal.addEventListener('abort', () => fail(signal.reason), { once: true });
  output.on('data', chunk => {
    buffer += chunk;
    let end;
    while ((end = buffer.indexOf('\0')) !== -1) {
      const reply = JSON.parse(buffer.slice(0, end));
      buffer = buffer.slice(end + 1);
      if (reply.method) onEvent?.(reply);
      const request = pending.get(reply.id);
      if (!request) continue;
      pending.delete(reply.id);
      if (reply.error) request.reject(new Error(request.method + ': ' + reply.error.message));
      else request.resolve(reply.result);
    }
  });

  return (method, params = {}, sessionId) => {
    signal.throwIfAborted();
    return new Promise((resolve, reject) => {
      const id = ++nextId;
      pending.set(id, { method, resolve, reject });
      input.write(JSON.stringify({ id, method, params, sessionId }) + '\0');
    });
  };
}

async function pageSession(command) {
  const { targetInfos } = await command('Target.getTargets');
  const target = targetInfos.find(info => info.type === 'page');
  const targetId = target?.targetId ?? (await command('Target.createTarget', { url: 'about:blank' })).targetId;
  const { sessionId } = await command('Target.attachToTarget', { targetId, flatten: true });
  return (method, params) => command(method, params, sessionId);
}

async function capturePage(command, url, expression, recording) {
  const send = await pageSession(command);
  const setSize = (width, height = 900) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  const settle = 'new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))';
  if (recording) await send('Network.enable');
  if (recording?.requestAllowed) {
    await send('Runtime.enable');
    recording.intercept = params => {
      const method = recording.requestAllowed(params.request) ? 'Fetch.continueRequest' : 'Fetch.failRequest';
      const args = { requestId: params.requestId };
      if (method === 'Fetch.failRequest') args.errorReason = 'BlockedByClient';
      send(method, args).catch(() => {});
    };
    await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
  }
  if (recording?.initScript) {
    await send('Page.enable');
    await send('Page.addScriptToEvaluateOnNewDocument', { source: recording.initScript });
  }
  if (recording) await setSize(390, 844);
  else await setSize(1440);
  const navigation = await send('Page.navigate', { url });
  if (navigation.errorText) throw new Error(navigation.errorText);
  if (recording) {
    const evaluate = async expression => {
      const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (result.exceptionDetails) throw new Error('Page evaluation failed');
      return result.result.value;
    };
    await evaluate(`(async () => {
      if (location.href !== ${JSON.stringify(url)}) throw new Error('Page did not load');
      if (document.readyState === 'loading') {
        await new Promise(resolve => document.addEventListener('DOMContentLoaded', resolve, { once: true }));
      }
      await Promise.race([document.fonts.ready, new Promise(resolve => setTimeout(resolve, 150))]);
      await ${settle};
    })()`);
    recording.clipped(await evaluate(expression));
    recording.assets(await evaluate(recording.assetExpression));
    await evaluate(`(${scrollForAssets})()`);
    for (const [width, height] of [[820, 1180], [1440, 900], [1920, 1080]]) {
      await setSize(width, height);
      await evaluate(settle);
      recording.assets(await evaluate(recording.assetExpression));
    }
    await recording.settle();
    recording.assets(await evaluate(recording.assetExpression));
    return;
  }
  const loaded = await send('Runtime.evaluate', {
    expression: `(async () => {
      if (location.href !== ${JSON.stringify(url)}) throw new Error('Board did not load');
      if (document.readyState !== 'complete') {
        await new Promise(resolve => window.addEventListener('load', resolve, { once: true }));
      }
      await document.fonts.ready;
      await ${settle};
      return document.querySelector('meta[name="dfd-min-width"]')?.content ?? null;
    })()`,
    awaitPromise: true,
    returnByValue: true,
  });
  if (loaded.exceptionDetails) throw new Error('Board did not finish loading');
  if (expression) {
    const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (result.exceptionDetails) throw new Error('Board evaluation failed');
    return result.result.value;
  }
  const declared = parseDeclaredWidth(loaded.result.value);
  if (declared > 1440) {
    await setSize(declared);
    const resized = await send('Runtime.evaluate', { expression: settle, awaitPromise: true });
    if (resized.exceptionDetails) throw new Error('Board did not finish resizing');
  }
  const { data } = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
  return Buffer.from(data, 'base64');
}

async function withBrowser(shutdown, temporary, onEvent, run, releaseOnAbort = false, maxDuration = 12000) {
  shutdown.throwIfAborted();
  const profile = temporary ? await mkdtemp(path.join(process.env.DFS_TEST_TEMP || DATA_DIR, 'capture-profile-')) : path.join(DATA_DIR, 'ego-headless-profile');
  const browser = spawn(BROWSER, [
    '--headless=new', '--disable-gpu', '--remote-debugging-pipe',
    '--user-data-dir=' + profile, 'about:blank',
  ], { windowsHide: true, stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });

  const exited = new Promise(resolve => browser.once('close', resolve));
  const command = connect(browser, AbortSignal.any([shutdown, AbortSignal.timeout(maxDuration)]), onEvent);
  try {
    return await run(command);
  } finally {
    browser.kill();
    const cleanup = exited.then(() => temporary && rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));
    if (releaseOnAbort && shutdown.aborted) {
      // Keep the save reserve available while a stalled renderer releases its profile.
      cleanup.catch(error => console.warn('Could not remove capture profile:', error.message));
    } else await cleanup;
  }
}

export function capture(url, shutdown, expression, recording) {
  const onEvent = recording && (event => {
    if (event.method === 'Fetch.requestPaused') recording.intercept?.(event.params);
    recording.onEvent?.(event);
  });
  return withBrowser(shutdown, Boolean(expression), onEvent,
    command => capturePage(command, url, expression, recording), Boolean(recording), recording?.requestAllowed ? 30000 : 12000);
}

export function evaluateInBrowser(expression, signal) {
  return withBrowser(signal, true, undefined, async command => {
    const send = await pageSession(command);
    await send('Network.enable');
    await send('Network.emulateNetworkConditions', {
      offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0,
    });
    const response = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (response.exceptionDetails) {
      throw new Error(response.exceptionDetails.exception?.description ?? 'Browser evaluation failed');
    }
    return response.result.value;
  }, true);
}

export function inspectOffline(url, signal, onEvent, imageSize) {
  return withBrowser(signal, true, onEvent, async command => {
    const send = await pageSession(command);
    await send('Network.enable');
    await send('Runtime.enable');
    await send('Network.emulateNetworkConditions', {
      offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0,
    });
    if (imageSize) return imageBoard(send, url, imageSize, signal);
    const { errorText } = await send('Page.navigate', { url });
    if (errorText) throw new Error(errorText);
    await send('Runtime.evaluate', {
      expression: `new Promise(resolve => {
        const settle = () => setTimeout(resolve, 200);
        if (document.readyState === 'complete') settle();
        else window.addEventListener('load', settle, { once: true });
      })`,
      awaitPromise: true, returnByValue: true,
    });
  }, true, 30000);
}
