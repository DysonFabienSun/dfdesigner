import { setTimeout as delay } from 'node:timers/promises';
import { capture } from './capture.mjs';
import { pageAssetUrls } from './page-assets.mjs';
import { clippedContent } from './ui/clipped-content.js';

// List URLs under the supplied route. Callers still resolve each path against
// their serving root or archive before reading file contents.
export async function listPageFiles(url, prefix, signal, browserSignal = signal, inspection) {
  const { origin, pathname: pathPrefix } = new URL(prefix);
  const loaded = new Set();
  const assets = new Set();
  const inFlight = new Set();
  const relativeUrl = value => {
    const address = URL.parse(value);
    if (address?.origin === origin && address.pathname.startsWith(pathPrefix)) return address.pathname.slice(pathPrefix.length);
  };
  const mainFile = new URL(url).pathname.slice(pathPrefix.length);
  let clipped = [];
  let partial = false;
  let lastRequest = performance.now();
  try {
    await capture(url, browserSignal, `(${clippedContent})()`, {
      requestAllowed: inspection?.requestAllowed,
      initScript: inspection?.initScript,
      clipped: values => { clipped = values; },
      assetExpression: `(${pageAssetUrls})(${JSON.stringify(prefix)}, ${Boolean(inspection)})`,
      assets: values => {
        for (const value of values) {
          const relative = relativeUrl(value);
          if (relative) assets.add(relative);
        }
      },
      onEvent(event) {
        inspection?.onEvent(event);
        const { method, params } = event;
        if (browserSignal.aborted) return;
        if (method === 'Network.requestWillBeSent') {
          if (relativeUrl(params.request.url)) {
            inFlight.add(params.requestId);
            lastRequest = performance.now();
          } else inFlight.delete(params.requestId);
        } else if (method === 'Network.responseReceived' && params.response.status >= 200 && params.response.status < 300) {
          const relative = relativeUrl(params.response.url);
          if (relative) loaded.add(relative);
        } else if (method === 'Network.loadingFinished' || method === 'Network.loadingFailed') {
          if (inFlight.delete(params.requestId)) lastRequest = performance.now();
        }
      },
      async settle() {
        while (inFlight.size || performance.now() - lastRequest < 100) {
          await delay(40, undefined, { signal: browserSignal });
        }
      },
    });
  } catch (error) {
    if (!browserSignal.aborted || signal.aborted || !loaded.has(mainFile)) throw error;
    partial = true;
  }
  if (!loaded.has(mainFile)) throw new Error('Page could not be loaded');
  return { mainFile, loaded, files: new Set([mainFile, ...loaded, ...assets]), clipped, partial };
}
