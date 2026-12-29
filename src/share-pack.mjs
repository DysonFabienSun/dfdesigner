import { installShareResolver } from './share-resolver.mjs';
import { evaluateInBrowser } from './capture.mjs';
import { applyPageState } from './share-state.mjs';

export const MAX_SHARE_BYTES = 50 * 1024 * 1024;

export function shareSize(bytes) {
  if (bytes > MAX_SHARE_BYTES) {
    throw Object.assign(new Error('Share exceeds size limit'), { code: 'share-size', mb: Math.ceil(bytes / 1048576) });
  }
}

export function jsValue(value) {
  return JSON.stringify(value).replaceAll('<', '\\u003c');
}

export async function packPage({ main, files, prefix, theme, picks, state, signal, viewerOrigin, runtimeFiles = [] }) {
  let bytes = 0;
  const payload = [...files].sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0)
    .map(([name, { body, type }]) => {
      bytes += body.length;
      shareSize(bytes);
      return [name, type, body.toString('base64')];
    });
  const orderedPicks = Object.fromEntries(Object.keys(picks).sort().map(question => {
    const answer = picks[question];
    return [question, typeof answer === 'string' ? { option: answer } : { option: answer.option, text: answer.text }];
  }));
  const html = await evaluateInBrowser(
    `(${packDocument})(${jsValue({ main, payload, prefix, theme, picks: orderedPicks, state, viewerOrigin, runtimeFiles })}, ${installShareResolver}, ${applyPageState})`, signal);
  shareSize(Buffer.byteLength(html));
  return html;
}

// Runs on a blank DevTools page. DOMParser documents are inert.
function packDocument({ main, payload, prefix, theme, picks, state, viewerOrigin, runtimeFiles }, resolver, applyState) {
  const parser = new DOMParser();
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const root = new URL(prefix);
  const virtual = 'https://dfd-copy.invalid/';
  const files = new Map(payload.map(([name, type, data]) => [name, { type, data }]));
  const inlined = new Set([main]);
  const runtime = new Set(runtimeFiles);
  const dynamicMarkup = payload.some(([name, type]) =>
    /javascript|html/.test(type) && /\.src\s*=|innerHTML|insertAdjacentHTML|new\s+Image/.test(read(name)));
  function dataUrl(type, data) {
    return `data:${type};base64,${data}`;
  }
  function encode(value) {
    const bytes = encoder.encode(value);
    let binary = '';
    for (let offset = 0; offset < bytes.length; offset += 8192) {
      binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
    }
    return btoa(binary);
  }
  function read(name) {
    const file = files.get(name);
    if (file) return decoder.decode(Uint8Array.from(atob(file.data), character => character.charCodeAt(0)));
  }
  function resolve(value, base) {
    const url = URL.parse(value, base);
    if (!url || !['http:', 'https:'].includes(url.protocol)) return;
    if (url.origin === viewerOrigin) return { blocked: true };
    if (url.origin !== root.origin) return { external: url.href };
    if (!url.pathname.startsWith(root.pathname)) return { blocked: true };
    return { name: url.pathname.slice(root.pathname.length), hash: url.hash };
  }
  const missing = name => 'data:application/x-dfd-missing,' + encodeURIComponent(name ?? '');
  const resolvingCss = new Set();
  const cssCache = new Map();
  function stylesheet(name) {
    if (cssCache.has(name)) return cssCache.get(name);
    if (resolvingCss.has(name)) return 'data:text/css,';
    const source = read(name);
    if (source === undefined) return missing(name);
    resolvingCss.add(name);
    inlined.add(name);
    const url = dataUrl('text/css;charset=utf-8', encode(css(source, new URL(name, prefix))));
    resolvingCss.delete(name);
    cssCache.set(name, url);
    return url;
  }
  function css(source, base) {
    return source.replace(/\/\*[\s\S]*?\*\/|(@import\s+)(?:url\(\s*(?:"([^"]*)"|'([^']*)'|([^\s)]+))\s*\)|"([^"]*)"|'([^']*)')|\burl\(\s*(?:"([^"]*)"|'([^']*)'|([^\s)]+))\s*\)/gi,
      (match, directive, doubleImport, singleImport, bareImport, doubleString, singleString, doubleUrl, singleUrl, bareUrl) => {
        if (match.startsWith('/*')) return match;
        const value = doubleImport ?? singleImport ?? bareImport ?? doubleString ?? singleString ?? doubleUrl ?? singleUrl ?? bareUrl;
        const target = resolve(value, base);
        if (!target || value.startsWith('#')) return match;
        const url = target.external ?? (directive && !target.blocked ? stylesheet(target.name) : asset(target));
        return (directive ?? '') + 'url(' + JSON.stringify(url) + ')';
      });
  }
  function asset(target) {
    if (target.external) return target.external;
    const file = files.get(target.name);
    if (file) inlined.add(target.name);
    return file ? dataUrl(file.type, file.data) + target.hash : missing(target.name);
  }
  function moduleId(name) {
    return 'dfd-module:' + name;
  }
  function moduleCode(source, base) {
    const sourceAddress = virtual + base.pathname.slice(root.pathname.length);
    source = source.replace(/\/\*[\s\S]*?\*\/|\/\/[^\r\n]*|(["'])(?:\\[\s\S]|(?!\1)[^\\])*?\1|\bimport\.meta\.url\b/g,
      match => match === 'import.meta.url' ? JSON.stringify(sourceAddress) : match);
    return source.replace(/\/\*[\s\S]*?\*\/|\/\/[^\r\n]*|(["'`])(?:\\[\s\S]|(?!\1)[^\\])*?\1|\b(import\s*(?:\(\s*|(?=["'])|[^;"'\n]*?\bfrom\s*)|export\s+[^;"'\n]*?\bfrom\s*)(["'])([^"'\r\n]+)\3/g,
      (match, ignored, start, quote, name) => {
        if (!start || !/^(?:[./]|https?:)/.test(name)) return match;
        const target = resolve(name, base);
        if (!target) return match;
        return start + quote + (target.external ?? (target.blocked ? missing() : moduleId(target.name))) + quote;
      });
  }
  const imports = {};
  for (const [name, { type }] of files) {
    if (!/javascript|ecmascript/.test(type)) continue;
    inlined.add(name);
    imports[moduleId(name)] = dataUrl('text/javascript', encode(moduleCode(read(name), new URL(name, prefix))));
  }
  function srcset(value, base) {
    const candidates = [];
    while ((value = value.replace(/^[,\s]+/, ''))) {
      const token = /^\S+/.exec(value)[0];
      const url = token.replace(/,+$/, '');
      const descriptor = token.endsWith(',') ? '' : /^[^,]*/.exec(value.slice(token.length))[0];
      const target = resolve(url, base);
      const packed = target && dynamicMarkup && files.has(target.name);
      if (packed) runtime.add(target.name);
      candidates.push((packed ? virtual + target.name + target.hash : target ? asset(target) : url) + descriptor);
      value = value.slice(token.length + descriptor.length);
    }
    return candidates.join(', ');
  }
  function inlineSvg(doc, use, value, base) {
    const target = resolve(value, base);
    if (!target || target.external || target.blocked || !target.hash) return false;
    inlined.add(target.name);
    const original = read(target.name);
    if (!original) return false;
    const source = parser.parseFromString(original, 'image/svg+xml');
    if (!source.getElementById(decodeURIComponent(target.hash.slice(1)))) return false;
    const svg = doc.importNode(source.documentElement, true);
    const ids = new Map([...svg.querySelectorAll('[id]')].map(node => [node.id, 'dfd-svg-' + doc.querySelectorAll('svg[data-dfd-symbols]').length + '-' + node.id]));
    for (const node of svg.querySelectorAll('*')) {
      if (node.id) node.id = ids.get(node.id);
      for (const attribute of [...node.attributes]) {
        if (attribute.value.startsWith('#') && ids.has(attribute.value.slice(1))) {
          attribute.value = '#' + ids.get(attribute.value.slice(1));
        }
        attribute.value = attribute.value.replace(/url\(#([^)]*)\)/g, (match, id) => ids.has(id) ? 'url(#' + ids.get(id) + ')' : match);
      }
    }
    svg.setAttribute('data-dfd-symbols', '');
    svg.setAttribute('style', 'position:absolute;width:0;height:0;overflow:hidden');
    doc.body.append(svg);
    use.removeAttribute('xlink:href');
    use.setAttribute('href', '#' + ids.get(decodeURIComponent(target.hash.slice(1))));
    return true;
  }
  const scriptJson = object => JSON.stringify(object).replaceAll('<', '\\u003c');
  function makeDocument(source, name, levels, frame = false) {
    const doc = parser.parseFromString(source, 'text/html');
    const url = new URL(name, prefix);
    const base = URL.parse(doc.querySelector('base[href]')?.getAttribute('href') ?? '', url) ?? url;
    doc.querySelectorAll('base, meta[http-equiv="content-security-policy" i]').forEach(node => node.remove());
    doc.documentElement.dataset.dfdTheme = theme;
    for (const element of doc.querySelectorAll('*')) {
      if (element.localName === 'style') element.textContent = css(element.textContent, base);
      if (element.hasAttribute('style')) element.setAttribute('style', css(element.getAttribute('style'), base));
      if (element.hasAttribute('srcset')) {
        element.setAttribute('data-dfd-copy-srcset', srcset(element.getAttribute('srcset'), base));
        element.removeAttribute('srcset');
      }
      if (frame && element.localName === 'script' && !element.hasAttribute('src')) {
        element.textContent = element.textContent.replace(/\blocation\.search\b/g, '(globalThis.__dfdFrameSearch ?? "")');
      }
      if (element.localName === 'script' && element.type === 'module' && !element.hasAttribute('src')) {
        element.textContent = moduleCode(element.textContent, base);
      }
      for (const key of ['src', 'href', 'xlink:href', 'poster', 'data', 'background']) {
        const value = element.getAttribute(key);
        if (!value || value.startsWith('#')) continue;
        const target = resolve(value, base);
        if (!target) continue;
        if (target.external) {
          element.setAttribute(key, target.external);
          continue;
        }
        if (element.localName === 'use' && inlineSvg(doc, element, value, base)) continue;
        const file = files.get(target.name);
        if (file && dynamicMarkup && ['src', 'poster', 'background'].includes(key) &&
            /^(?:image|audio|video)\//.test(file.type)) {
          runtime.add(target.name);
          element.setAttribute('data-dfd-copy-' + key, virtual + target.name + target.hash);
          element.removeAttribute(key);
          continue;
        }
        let replacement;
        if ((element.localName === 'iframe' || element.localName === 'frame') && file && levels) {
          inlined.add(target.name);
          element.setAttribute('srcdoc', makeDocument(read(target.name), target.name, levels - 1, true));
          element.removeAttribute(key);
          continue;
        } else if (element.localName === 'iframe' || element.localName === 'frame') {
          replacement = missing(target.name);
        } else if (element.localName === 'link' && element.relList.contains('stylesheet')) {
          replacement = target.blocked ? missing() : stylesheet(target.name);
        } else if ((element.localName === 'script' && element.type === 'module') ||
            (element.localName === 'link' && element.rel === 'modulepreload')) {
          replacement = imports[moduleId(target.name)] ?? missing(target.name);
        } else if ((element.localName === 'a' || element.localName === 'area') && target.name === name && target.hash) {
          replacement = target.hash;
        } else {
          replacement = asset(target);
        }
        element.removeAttribute('integrity');
        element.setAttribute(key, replacement);
      }
    }
    const overlay = doc.createElement('style');
    overlay.textContent = `
      [data-q][data-opt] { cursor: default !important; }
      [data-dfd="selected"] { outline: 3px solid #43B6C3 !important; outline-offset: 3px !important;
        box-shadow: 0 0 0 7px rgba(67, 182, 195, .22) !important; }
      [data-dfd="dim"] { opacity: .75 !important; }
      [data-dfd="dim"]:hover { opacity: 1 !important; }
      [data-dfd="denied"] { opacity: .4 !important; outline: 2px dashed #EF6A70 !important; outline-offset: 3px !important; }
      :where(textarea,input)[data-dfd="selected"] { outline-width: 2px !important; outline-offset: 0 !important; box-shadow: none !important; }
      :where([data-q][data-text]) { box-sizing: border-box; display: block; width: 100%; padding: 8px 10px;
        border: 1px solid color-mix(in srgb, currentColor 32%, transparent); border-radius: 6px;
        background: color-mix(in srgb, currentColor 6%, transparent); color: inherit; font: inherit; resize: vertical; }
      :where(textarea[data-q][data-text]) { field-sizing: content; min-height: 2.9em; max-height: 60vh; }
      :where([data-q][data-text])::placeholder { color: inherit; opacity: .55; }
      :where([data-q][data-text]:focus-visible) { outline: 2px solid #43B6C3; outline-offset: 0; }
    `;
    doc.head.append(overlay);
    const map = doc.createElement('script');
    map.type = 'importmap';
    map.textContent = scriptJson({ imports });
    const setup = doc.createElement('script');
    const config = { base: virtual + (base.pathname.startsWith(root.pathname) ? base.pathname.slice(root.pathname.length) : name), virtual };
    setup.textContent = `(${resolver})(${scriptJson(config)});(${sharedRuntime})(${scriptJson({ picks })});`;
    if (!frame) {
      const frames = Object.fromEntries([...files].filter(([key, entry]) =>
        key !== main && /text\/html/.test(entry.type) && (!inlined.has(key) || runtime.has(key)))
        .map(([key]) => {
          inlined.add(key);
          return [key, makeDocument(read(key), key, 2, true)];
        }));
      config.frames = frames;
      const compiledCss = new Map(payload.filter(([key, type]) => /^text\/css/.test(type) && (!inlined.has(key) || runtime.has(key)))
        .map(([key]) => [key, stylesheet(key).split(',')[1]]));
      config.resources = Object.fromEntries(payload.filter(([key]) => compiledCss.has(key) || !inlined.has(key) || (runtime.has(key) && !Object.hasOwn(frames, key) && key !== main))
        .map(([key, type, data]) => [key, [type, compiledCss.get(key) ?? data]]));
      setup.textContent = `(${applyState})(${scriptJson(state)});(${resolver})(${scriptJson(config)});(${sharedRuntime})(${scriptJson({ picks })});`;
    }
    const charset = doc.createElement('meta');
    charset.setAttribute('charset', 'utf-8');
    doc.head.prepend(charset, map, setup);
    return '<!DOCTYPE html>\n' + doc.documentElement.outerHTML;
  }

  function sharedRuntime({ picks }) {
    // Chromium may pick the largest data-URL candidate even at device scale 1.
    // Blob URLs let it select by the authored width or density descriptors.
    const candidateUrls = new Map();
    function restoreSrcset() {
      for (const node of document.querySelectorAll('[data-dfd-copy-srcset]')) {
        const value = node.getAttribute('data-dfd-copy-srcset').replace(
          /data:([^,]+);base64,([A-Za-z0-9+/=]+)(#[^\s,]+)?/g,
          (url, type, data, fragment = '') => {
            if (!candidateUrls.has(url)) {
              const bytes = Uint8Array.from(atob(data), character => character.charCodeAt(0));
              candidateUrls.set(url, URL.createObjectURL(new Blob([bytes], { type })) + fragment);
            }
            return candidateUrls.get(url);
          });
        node.setAttribute('srcset', value);
        node.removeAttribute('data-dfd-copy-srcset');
      }
    }
    const options = '[data-q][data-opt]';
    const text = 'textarea[data-q][data-text],input[data-q][data-text]';
    const attribute = (node, name, value) => {
      if (value === null) {
        if (node.hasAttribute(name)) node.removeAttribute(name);
      } else if (node.getAttribute(name) !== value) node.setAttribute(name, value);
    };
    const apply = () => {
      const answer = question => Object.hasOwn(picks, question) ? picks[question] : {};
      const nodes = document.querySelectorAll(options);
      const selected = new Map();
      for (const { dataset, attributes } of nodes) {
        if (Object.hasOwn(picks, dataset.q) ? answer(dataset.q).option === dataset.opt : attributes.getNamedItem('data-rec')) {
          selected.set(dataset.q, dataset.opt);
        }
      }
      for (const node of nodes) {
        const { q, opt } = node.dataset;
        const saved = answer(q);
        attribute(node, 'data-dfd-explicit', saved.option === opt ? '' : null);
        attribute(node, 'data-dfd', saved.option === 'deny' ? 'denied' :
          selected.has(q) || saved.text ? (selected.get(q) === opt ? 'selected' : 'dim') : null);
      }
      for (const node of document.querySelectorAll(text)) {
        if (!node.readOnly) node.readOnly = true;
        const value = answer(node.dataset.q).text ?? '';
        if (node.value !== value) node.value = value;
        attribute(node, 'data-dfd', value ? 'selected' : null);
      }
    };
    window.addEventListener('click', event => {
      if (!event.target.closest?.(options)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    }, true);
    document.addEventListener('DOMContentLoaded', () => {
      restoreSrcset();
      apply();
      new MutationObserver(apply).observe(document.body, { childList: true, subtree: true });
    }, { once: true });
  }

  return makeDocument(read(main), main, 3);
}
