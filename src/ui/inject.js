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
      option.toggleAttribute('data-dfd-explicit', selections[q] === opt);
      if (selections[q] === 'deny') option.dataset.dfd = 'denied';
      else if (selected.has(q)) option.dataset.dfd = selected.get(q) === opt ? 'selected' : 'dim';
      else option.removeAttribute('data-dfd');
    }
  }

  function declaredWidth() {
    // Keep the classic-script parser in sync with parseDeclaredWidth in fit-hint.js.
    const content = document.querySelector('meta[name="dfd-min-width"]')?.content.trim();
    if (!content || !/^\d+$/.test(content)) return null;
    const width = Number(content);
    return width >= 320 && width <= 7680 ? width : null;
  }

  function clipsSideways() {
    const root = document.documentElement;
    if (root.scrollWidth - root.clientWidth >= 2) return true;
    const elements = document.body.querySelectorAll('*');
    const count = Math.min(elements.length, 5000);
    for (let i = 0; i < count; i++) {
      const element = elements[i];
      if (element.scrollWidth - element.clientWidth < 2 || !element.getClientRects().length) continue;
      const { overflowX, visibility, textOverflow } = getComputedStyle(element);
      if (visibility !== 'hidden' && textOverflow !== 'ellipsis' &&
          (overflowX === 'hidden' || overflowX === 'clip')) return true;
    }
    return false;
  }

  let lastFit;
  function reportFit() {
    const declared = declaredWidth();
    const width = window.innerWidth;
    const scrollbar = width - document.documentElement.clientWidth;
    const clipped = declared === null ? clipsSideways() : width < declared;
    if (lastFit?.declared === declared && lastFit.width === width &&
        lastFit.clipped === clipped && lastFit.scrollbar === scrollbar) return;
    lastFit = { declared, width, clipped, scrollbar };
    send('dfd-fit', lastFit);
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
    let selectionsDirty = false;
    function scheduleFit() {
      if (pending) return;
      pending = true;
      requestAnimationFrame(() => {
        pending = false;
        if (selectionsDirty) {
          selectionsDirty = false;
          applySelections();
        }
        reportFit();
      });
    }
    const observer = new MutationObserver(records => {
      selectionsDirty ||= records.some(record => record.type === 'childList' && document.body.contains(record.target));
      scheduleFit();
    });
    observer.observe(document.documentElement, { childList: true, attributes: true, characterData: true, subtree: true });
    // The root can gain or lose a scrollbar without a DOM mutation or frame resize.
    new ResizeObserver(scheduleFit).observe(document.documentElement);
    window.addEventListener('resize', scheduleFit);
    if (document.readyState === 'complete') scheduleFit();
    else window.addEventListener('load', scheduleFit, { once: true });
    document.fonts.ready.then(scheduleFit);

    const explorerStatus = new Map();
    function addExplorerActions(actions) {
      for (const { id, label } of actions) {
        let slot = document.querySelector('[data-dfd-explorer-slot="' + CSS.escape(id) + '"]');
        if (!slot && /^tiff-[0-9]+$/.test(id)) {
          slot = document.querySelectorAll('.review-row')[Number(id.slice(5))]?.querySelector('header');
        }
        if (!slot && /^roll-L[0-9]+$/.test(id)) slot = document.querySelector('.step-header .controls');
        if (!slot || explorerStatus.has(id)) continue;
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = label;
        const status = document.createElement('small');
        status.setAttribute('role', 'status');
        explorerStatus.set(id, status);
        button.addEventListener('click', event => {
          if (!event.isTrusted) return;
          status.textContent = '';
          send('dfd-explorer', { id });
        });
        slot.append(button, status);
      }
    }
    window.addEventListener('message', event => {
      if (event.source !== window.parent || event.origin !== viewerOrigin) return;
      if (event.data?.type === 'dfd-selections') {
        selections = event.data.selections;
        applySelections();
        if (event.data.explorer) addExplorerActions(event.data.explorer);
      } else if (event.data?.type === 'dfd-explorer-result') {
        const status = explorerStatus.get(event.data.id);
        if (status) status.textContent = event.data.error;
      }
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
