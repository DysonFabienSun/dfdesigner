(() => {
  if (window.parent === window) return;
  const viewerOrigin = new URL(document.currentScript.src).origin;
  const send = (type, values = {}) => window.parent.postMessage({ type, ...values }, viewerOrigin);

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !event.defaultPrevented) send('dfd-escape');
  });

  const optionSelector = '[data-q][data-opt]';
  let selections = {};

  function openExternal(event) {
    if (!event.isTrusted || event.defaultPrevented) return;
    if (event.type === 'auxclick' && event.button !== 1) return;
    if (!(event.target instanceof Element) || event.target.closest(optionSelector)) return;
    const link = event.target.closest('a[href], area[href]');
    if (!link || link.hasAttribute('download')) return;
    const url = URL.parse(link.getAttribute('href'), link.baseURI);
    if (!url || (url.protocol !== 'http:' && url.protocol !== 'https:')) return;
    if (url.origin === location.origin || url.origin === viewerOrigin) return;
    event.preventDefault();
    send('dfd-open-external', { url: url.href });
  }

  function applySelections() {
    const options = document.querySelectorAll(optionSelector);
    const selected = new Map();
    for (const option of options) {
      const { q, opt } = option.dataset;
      if (Object.hasOwn(selections, q) ? selections[q] === opt : option.hasAttribute('data-rec')) {
        selected.set(q, opt);
      }
    }
    for (const option of options) {
      const { q, opt } = option.dataset;
      if (selections[q] === 'deny') option.dataset.dfd = 'denied';
      else if (selected.has(q)) option.dataset.dfd = selected.get(q) === opt ? 'selected' : 'dim';
      else option.removeAttribute('data-dfd');
    }
  }

  function start() {
    const style = document.createElement('style');
    style.textContent = `
      [data-dfd="selected"] {
        outline: 3px solid #43B6C3 !important;
        outline-offset: 3px !important;
        box-shadow: 0 0 0 7px rgba(67, 182, 195, .22) !important;
      }
      [data-dfd="dim"] { opacity: .5 !important; }
      [data-dfd="dim"]:hover { opacity: .85 !important; }
      [data-dfd="denied"] {
        opacity: .4 !important;
        outline: 2px dashed #EF6A70 !important;
        outline-offset: 3px !important;
      }
    `;
    document.head.append(style);

    let pending = false;
    const observer = new MutationObserver(() => {
      if (pending) return;
      pending = true;
      requestAnimationFrame(() => {
        pending = false;
        applySelections();
      });
    });
    observer.observe(document.body, { childList: true, subtree: true });

    window.addEventListener('message', event => {
      if (event.source !== window.parent || event.origin !== viewerOrigin || event.data?.type !== 'dfd-selections') return;
      selections = event.data.selections;
      applySelections();
    });
    function pick(event) {
      const option = event.target instanceof Element && event.target.closest(optionSelector);
      if (!option) return;
      const { q, opt } = option.dataset;
      const deny = event.type === 'contextmenu';
      if (deny) event.preventDefault();
      send('dfd-select', { question: q, option: deny ? 'deny' : opt });
    }
    document.addEventListener('click', pick);
    document.addEventListener('contextmenu', pick);
    window.addEventListener('click', openExternal);
    window.addEventListener('auxclick', openExternal);
    applySelections();
    send('dfd-restore');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();
