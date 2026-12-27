import { BOARD_URL, URL_BASE } from './config.mjs';

function bridge(load, owner) {
  const channel = new MessageChannel();
  window.parent.postMessage({ type: 'dfd-import-channel', load }, owner, [channel.port2]);
  const send = channel.port1.postMessage.bind(channel.port1);
  const target = Function.call.bind(Object.getOwnPropertyDescriptor(Event.prototype, 'target').get);
  const closest = Function.call.bind(Element.prototype.closest);
  const attribute = Function.call.bind(Element.prototype.getAttribute);
  const prevent = Function.call.bind(Event.prototype.preventDefault);
  const stop = Function.call.bind(Event.prototype.stopImmediatePropagation);
  const parse = URL.parse.bind(URL);
  const href = Function.call.bind(Object.getOwnPropertyDescriptor(URL.prototype, 'href').get);
  const base = location.href;
  for (const name of ['dragenter', 'dragover', 'drop']) {
    window.addEventListener(name, event => {
      const transfer = event.dataTransfer;
      if (!event.isTrusted || !transfer?.types.includes('Files')) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (name !== 'drop') return send({ type: 'dfd-file-drag', phase: 'over' });
      const items = Array.from(transfer.items).filter(item => item.kind === 'file');
      const directories = new Set(items.filter(item => item.webkitGetAsEntry?.()?.isDirectory));
      const rejected = directories.size > 0;
      const files = rejected ? items.filter(item => !directories.has(item)).map(item => item.getAsFile()).filter(Boolean)
        : [...transfer.files];
      send({ type: 'dfd-file-drag', phase: 'drop', files, rejected, x: event.clientX, y: event.clientY });
    }, true);
  }
  window.addEventListener('keydown', event => {
    if (event.isTrusted && event.key === 'Escape' && !event.isComposing) send({ type: 'dfd-escape' });
  }, true);
  window.addEventListener('click', event => {
    if (event.button !== 0) return;
    const node = target(event);
    if (!node || node.nodeType !== 1) return;
    const link = closest(node, 'a[href],area[href]');
    const address = link && attribute(link, 'href');
    if (!address || address.startsWith('#')) return;
    prevent(event);
    stop(event);
    if (!event.isTrusted) return;
    const url = parse(address, base);
    if (url) send({ type: 'dfd-import-link', url: href(url) });
  }, true);
}

function shell(load, owner) {
  window.addEventListener('message', event => {
    const frame = document.querySelector('iframe');
    if (event.origin !== 'null' || event.source !== frame.contentWindow ||
        event.data?.type !== 'dfd-import-channel' || event.data.load !== load ||
        event.ports.length !== 1 || frame.dataset.ready) return;
    frame.dataset.ready = '1';
    event.ports[0].onmessage = message => {
      const data = message.data;
      if (!['dfd-escape', 'dfd-import-link', 'dfd-file-drag'].includes(data?.type)) return;
      window.parent.postMessage({ ...data, load }, owner);
    };
  });
}

function html(response, policy, body) {
  response.writeHead(200, {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Security-Policy': policy,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
  });
  response.end(body);
}

export async function serveImport(request, response, pathname, imports) {
  if (request.method !== 'GET') return false;
  const match = /^\/(imports|import-content)\/([a-f0-9]{12})$/.exec(pathname);
  if (!match) return false;
  const [, kind, id] = match;
  const load = new URL(request.url, BOARD_URL).searchParams.get('dfd-load');
  const record = /^[a-f0-9-]{36}$/.test(load) && await imports.get(id);
  if (!record) {
    response.writeHead(404);
    response.end();
    return true;
  }
  const url = BOARD_URL + '/import-content/' + id;
  if (kind === 'imports') {
    html(response, `default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; frame-src ${url}; frame-ancestors ${URL_BASE}`,
      `<!doctype html><style>html,body,iframe{width:100%;height:100%;margin:0;border:0;display:block}</style>
<script>(${shell})(${JSON.stringify(load)},${JSON.stringify(URL_BASE)})</script>
<iframe sandbox="allow-scripts" src="${url}?dfd-load=${load}"></iframe>`);
  } else {
    const source = (await imports.content(record)).toString('utf8');
    const insert = `<script>(${bridge})(${JSON.stringify(load)},${JSON.stringify(BOARD_URL)})</script>`;
    const original = source.replace(/^\uFEFF?((?:\s|<!--[\s\S]*?-->|<!doctype[^>]*>)*)/i, '$1' + insert);
    html(response, `default-src https: data: blob:; script-src 'unsafe-inline' https: data: blob:; style-src 'unsafe-inline' https: data: blob:; object-src 'none'; form-action 'none'; base-uri 'none'; sandbox allow-scripts; frame-ancestors ${URL_BASE} ${BOARD_URL}`, original);
  }
  return true;
}
