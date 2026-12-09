import { spawn } from 'node:child_process';
import path from 'node:path';
import { DATA_DIR } from './config.mjs';
import { EGO } from './ego.mjs';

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
  browser.on('exit', code => fail(new Error('Headless Ego exited with code ' + code)));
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

async function capturePage(command, url) {
  const { targetInfos } = await command('Target.getTargets');
  const target = targetInfos.find(info => info.type === 'page');
  const targetId = target?.targetId ?? (await command('Target.createTarget', { url: 'about:blank' })).targetId;
  const { sessionId } = await command('Target.attachToTarget', { targetId, flatten: true });
  const send = (method, params) => command(method, params, sessionId);
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  const navigation = await send('Page.navigate', { url });
  if (navigation.errorText) throw new Error(navigation.errorText);
  const loaded = await send('Runtime.evaluate', {
    expression: `(async () => {
      if (location.href !== ${JSON.stringify(url)}) throw new Error('Board did not load');
      if (document.readyState !== 'complete') {
        await new Promise(resolve => window.addEventListener('load', resolve, { once: true }));
      }
      await document.fonts.ready;
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    })()`,
    awaitPromise: true,
  });
  if (loaded.exceptionDetails) throw new Error('Board did not finish loading');
  const { data } = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
  return Buffer.from(data, 'base64');
}

export async function capture(url, shutdown) {
  shutdown.throwIfAborted();
  const browser = spawn(EGO, [
    '--headless=new', '--disable-gpu', '--remote-debugging-pipe',
    '--user-data-dir=' + path.join(DATA_DIR, 'ego-headless-profile'), 'about:blank',
  ], { windowsHide: true, stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });

  const exited = new Promise(resolve => browser.once('close', resolve));
  const command = connect(browser, AbortSignal.any([shutdown, AbortSignal.timeout(12000)]));
  try {
    return await capturePage(command, url);
  } finally {
    browser.kill();
    await exited;
  }
}
