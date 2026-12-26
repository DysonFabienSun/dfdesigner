import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import { DATA_DIR } from './config.mjs';
import { BROWSER } from './browser.mjs';
import { parseDeclaredWidth } from './ui/fit-hint.js';

function connect(browser, signal) {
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

async function capturePage(command, url, expression) {
  const { targetInfos } = await command('Target.getTargets');
  const target = targetInfos.find(info => info.type === 'page');
  const targetId = target?.targetId ?? (await command('Target.createTarget', { url: 'about:blank' })).targetId;
  const { sessionId } = await command('Target.attachToTarget', { targetId, flatten: true });
  const send = (method, params) => command(method, params, sessionId);
  const setWidth = width => send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
  const settle = 'new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))';
  await setWidth(1440);
  const navigation = await send('Page.navigate', { url });
  if (navigation.errorText) throw new Error(navigation.errorText);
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
    await setWidth(declared);
    const resized = await send('Runtime.evaluate', { expression: settle, awaitPromise: true });
    if (resized.exceptionDetails) throw new Error('Board did not finish resizing');
  }
  const { data } = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
  return Buffer.from(data, 'base64');
}

export async function capture(url, shutdown, expression) {
  shutdown.throwIfAborted();
  const profile = expression ? await mkdtemp(path.join(DATA_DIR, 'picks-profile-')) : path.join(DATA_DIR, 'ego-headless-profile');
  const browser = spawn(BROWSER, [
    '--headless=new', '--disable-gpu', '--remote-debugging-pipe',
    '--user-data-dir=' + profile, 'about:blank',
  ], { windowsHide: true, stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });

  const exited = new Promise(resolve => browser.once('close', resolve));
  const command = connect(browser, AbortSignal.any([shutdown, AbortSignal.timeout(12000)]));
  try {
    return await capturePage(command, url, expression);
  } finally {
    browser.kill();
    await exited;
    if (expression) await rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
}
