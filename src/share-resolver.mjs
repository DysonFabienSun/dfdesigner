export function installShareResolver({ resources, frames, base, virtual }) {
  // Each same-origin srcdoc inherits the package, with its own relative base.
  let bundle = resources && { resources, frames };
  if (!bundle) {
    try { bundle = parent.__dfdPacked; } catch {}
  }
  bundle ??= { resources: {}, frames: {} };
  window.__dfdPacked = bundle;
  ({ resources, frames } = bundle);
  const NativeURL = window.URL;
  const origin = new NativeURL(virtual).origin;
  window.URL = new Proxy(NativeURL, {
    construct(target, args, receiver) {
      if (args.length > 1 && String(args[1]) === location.href) args[1] = base;
      return Reflect.construct(target, args, receiver);
    },
  });
  const get = Element.prototype.getAttribute;
  const set = Element.prototype.setAttribute;
  const remove = Element.prototype.removeAttribute;
  const urls = new Map();
  const reported = new Set();
  function report(name) {
    if (reported.has(name)) return;
    reported.add(name);
    console.warn('DFD missing resource', name);
  }
  function address(value) {
    const url = URL.parse(String(value), base);
    if (url?.origin !== origin) return;
    return { key: url.pathname.slice(1), hash: url.hash, search: url.search };
  }
  function bytes(data) {
    return Uint8Array.from(atob(data), value => value.charCodeAt(0));
  }
  function resource(value, blob = false, navigation = false) {
    if (!value || String(value).startsWith('#')) return value;
    const target = address(value);
    if (!target) return value;
    const { key, hash } = target;
    const file = Object.hasOwn(resources, key) && resources[key];
    if (!file) {
      if (navigation) return value;
      report(key);
      return 'data:application/x-dfd-missing,' + encodeURIComponent(key);
    }
    const [type, data] = file;
    if (!blob) return 'data:' + type + ';base64,' + data + hash;
    if (!urls.has(key)) urls.set(key, URL.createObjectURL(new Blob([bytes(data)], { type })));
    return urls.get(key) + hash;
  }
  function srcset(value) {
    let input = String(value), output = [];
    while ((input = input.replace(/^[,\s]+/, ''))) {
      const token = /^\S+/.exec(input)[0];
      const descriptor = token.endsWith(',') ? '' : /^[^,]*/.exec(input.slice(token.length))[0];
      output.push(resource(token.replace(/,+$/, ''), true) + descriptor);
      input = input.slice(token.length + descriptor.length);
    }
    return output.join(', ');
  }
  function css(value) {
    return typeof value === 'string' ? value.replace(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^\s)]+))\s*\)/gi,
      (_, a, b, c) => 'url(' + JSON.stringify(resource(a ?? b ?? c)) + ')') : value;
  }
  function rewrite(element, key, value) {
    if (key === 'src' && /^(?:iframe|frame)$/.test(element.localName)) {
      const target = address(value);
      if (target && Object.hasOwn(frames, target.key)) {
        // Insert after the doctype so the child stays in standards mode.
        const search = JSON.stringify(target.search).replaceAll('<', '\\u003c');
        set.call(element, 'srcdoc', frames[target.key].replace('<head>', '<head><script>globalThis.__dfdFrameSearch=' + search + '</scr' + 'ipt>'));
        return true;
      }
    }
    let next = value;
    if (key === 'srcset') next = srcset(value);
    else if (key === 'style') next = css(value);
    else if (['src', 'href', 'poster', 'background', 'xlink:href'].includes(key)) {
      const navigation = key === 'href' && ['a', 'area'].includes(element.localName);
      next = resource(value, false, navigation);
    }
    if (next === value) return false;
    set.call(element, key, next);
    return true;
  }
  Element.prototype.setAttribute = function (name, value) {
    if (!rewrite(this, String(name).toLowerCase(), String(value))) set.call(this, name, value);
  };
  function setter(prototype, key, map) {
    const descriptor = Object.getOwnPropertyDescriptor(prototype, key);
    if (!descriptor?.set || !descriptor.configurable) return;
    Object.defineProperty(prototype, key, { ...descriptor, set(value) {
      if (!map.call(this, value)) descriptor.set.call(this, value);
    } });
  }
  for (const [constructor, keys] of [
    [HTMLImageElement, ['src', 'srcset']], [HTMLSourceElement, ['src', 'srcset']],
    [HTMLIFrameElement, ['src']], [HTMLMediaElement, ['src']], [HTMLVideoElement, ['poster']],
    [HTMLLinkElement, ['href']], [HTMLAnchorElement, ['href']], [HTMLScriptElement, ['src']],
  ]) {
    for (const key of keys) setter(constructor.prototype, key, function (value) {
      if (this.localName === 'iframe' && !address(value)) remove.call(this, 'srcdoc');
      return rewrite(this, key, String(value));
    });
  }
  const style = CSSStyleDeclaration.prototype;
  const styles = new WeakMap();
  for (const constructor of [HTMLElement, SVGElement]) {
    const owner = constructor.prototype;
    const descriptor = Object.getOwnPropertyDescriptor(owner, 'style');
    if (!descriptor?.get || !descriptor.configurable) continue;
    Object.defineProperty(owner, 'style', { ...descriptor, get() {
      const target = descriptor.get.call(this);
      if (!styles.has(target)) styles.set(target, new Proxy(target, {
        get(style, key) {
          const value = Reflect.get(style, key, style);
          return typeof value === 'function' ? value.bind(style) : value;
        },
        set(style, key, value) { return Reflect.set(style, key, css(value), style); },
      }));
      return styles.get(target);
    } });
  }
  const setProperty = style.setProperty;
  style.setProperty = function (key, value, priority) {
    return setProperty.call(this, key, css(value), priority);
  };
  function scan(node) {
    if (node.nodeType !== 1) return;
    for (const element of [node, ...node.querySelectorAll('[src],[href],[srcset],[poster],[background],[style],[data-dfd-copy-src],[data-dfd-copy-poster],[data-dfd-copy-background]')]) {
      for (const key of ['src', 'poster', 'background']) {
        const marker = 'data-dfd-copy-' + key;
        const packed = get.call(element, marker);
        if (packed === null) continue;
        remove.call(element, marker);
        if (!element.hasAttribute(key)) rewrite(element, key, packed);
      }
      for (const key of ['src', 'href', 'srcset', 'poster', 'background', 'style']) {
        const value = get.call(element, key);
        if (value !== null) rewrite(element, key, value);
      }
    }
  }
  const markup = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');
  function rewriteMarkup(value) {
    const template = document.createElement('template');
    markup.set.call(template, value);
    for (const node of template.content.children) scan(node);
    return markup.get.call(template);
  }
  setter(Element.prototype, 'innerHTML', function (value) {
    if (!/<(?:img|source|audio|video|iframe|link)\b|\bstyle\s*=/.test(String(value))) return false;
    markup.set.call(this, rewriteMarkup(value));
    return true;
  });
  const insert = Element.prototype.insertAdjacentHTML;
  Element.prototype.insertAdjacentHTML = function (position, value) {
    return insert.call(this, position, /<(?:img|source|audio|video|iframe|link)\b|\bstyle\s*=/.test(String(value)) ? rewriteMarkup(value) : value);
  };
  new MutationObserver(records => {
    for (const { addedNodes } of records) for (const node of addedNodes) scan(node);
  }).observe(document, { childList: true, subtree: true });
  const fetch = window.fetch.bind(window);
  window.fetch = (input, init) => {
    const target = address(input instanceof Request ? input.url : input);
    if (!target) return fetch(input, init);
    const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
    const file = Object.hasOwn(resources, target.key) && resources[target.key];
    if (!file || !['GET', 'HEAD'].includes(method)) {
      report(target.key);
      return Promise.reject(new TypeError('Failed to fetch'));
    }
    const [type, data] = file;
    return Promise.resolve(new Response(method === 'HEAD' ? null : bytes(data), { headers: { 'Content-Type': type } }));
  };
  const open = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    return open.call(this, method, resource(url), ...rest);
  };
  const AudioConstructor = window.Audio;
  window.Audio = new Proxy(AudioConstructor, {
    construct(target, args, receiver) {
      return Reflect.construct(target, args.length ? [resource(args[0])] : [], receiver);
    },
  });
}
