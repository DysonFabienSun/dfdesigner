(() => {
  if (window.parent === window) return;
  const script = new URL(document.currentScript.src);
  const viewerOrigin = script.origin;
  const load = script.searchParams.get('load');
  const send = (type, values = {}) => window.parent.postMessage({ type, load, ...values }, viewerOrigin);
  for (const name of ['dragenter', 'dragover', 'drop']) {
    window.addEventListener(name, event => {
      const transfer = event.dataTransfer;
      if (!event.isTrusted || !transfer?.types.includes('Files')) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (name !== 'drop') return send('dfd-file-drag', { phase: 'over' });
      const items = Array.from(transfer.items).filter(item => item.kind === 'file');
      const directories = new Set(items.filter(item => item.webkitGetAsEntry?.()?.isDirectory));
      const rejected = directories.size > 0;
      const files = rejected ? items.filter(item => !directories.has(item)).map(item => item.getAsFile()).filter(Boolean)
        : [...transfer.files];
      send('dfd-file-drag', { phase: 'drop', files, rejected, x: event.clientX, y: event.clientY });
    }, true);
  }
  const readOnly = script.searchParams.has('archive');
  // Keep the board sandbox intact. Only the focused viewer can write a PNG.
  if (!readOnly && load) {
    window.dfdCopyPng = png => new Promise((resolve, reject) => {
      const { port1, port2 } = new MessageChannel();
      function finish(ok) {
        clearTimeout(timer);
        port1.close();
        if (ok) resolve();
        else reject(new Error('PNG copy failed'));
      }
      const timer = setTimeout(() => finish(false), 10000);
      port1.onmessage = event => finish(event.data === true);
      window.parent.postMessage({ type: 'dfd-copy-png', load, png }, viewerOrigin, [port2]);
    });
  }
  const optionSelector = '[data-q][data-opt]';
  const textSelector = 'textarea[data-q][data-text], input[data-q][data-text]';
  const rootScroller = () => document.scrollingElement;
  const maxScroll = node => Math.max(0, node.scrollHeight - node.clientHeight);
  const scrollPath = node => {
    if (node === rootScroller()) return '';
    if (node.id) return '#' + CSS.escape(node.id);
    const parts = [];
    for (; node && node !== document.body; node = node.parentElement) {
      const index = Array.prototype.indexOf.call(node.parentElement.children, node);
      parts.unshift(':nth-child(' + (index + 1) + ')');
    }
    return 'body' + (parts.length ? ' > ' + parts.join(' > ') : '');
  };
  const notifyScrolled = node => send('dfd-scroll', {
    x: node.scrollLeft, y: node.scrollTop, target: scrollPath(node),
    maxY: maxScroll(node),
  });
  let scrollTarget;
  let pendingScroll;
  let userInteracted = false;
  let animation;
  const reveal = finished => send('dfd-scroll-restored', { finished });
  function cancelRestore() {
    userInteracted = true;
    cancelAnimationFrame(animation);
    if (pendingScroll) {
      pendingScroll = undefined;
      reveal(true);
    }
  }
  for (const type of ['wheel', 'pointerdown', 'touchstart', 'keydown', 'beforeinput']) {
    window.addEventListener(type, event => { if (event.isTrusted) cancelRestore(); }, { capture: true, passive: true });
  }
  document.addEventListener('scroll', event => {
    const root = rootScroller();
    const node = event.target === document ? root : event.target;
    if (!(node instanceof Element) || (node !== root && maxScroll(root))) return;
    scrollTarget = node;
    notifyScrolled(node);
  }, { capture: true, passive: true });
  function moveScroll({ x, y, target }) {
    const node = target ? document.querySelector(target) : rootScroller();
    if (node) {
      scrollTarget = node;
      node.scrollTo({ left: x, top: y, behavior: 'instant' });
    }
    return node;
  }
  function restoreScroll(position) {
    if (userInteracted) return reveal(true);
    pendingScroll = position;
    const deadline = performance.now() + 2000;
    let shown = false;
    const tick = () => {
      const node = moveScroll(position);
      const finished = performance.now() >= deadline;
      if (finished || (!shown && node && (Math.abs(node.scrollTop - position.y) <= 2 || document.readyState === 'complete'))) {
        reveal(finished);
        shown = true;
      }
      if (finished) {
        pendingScroll = undefined;
        if (node) notifyScrolled(node);
      } else animation = requestAnimationFrame(tick);
    };
    tick();
  }
  if (readOnly || script.searchParams.has('page')) {
    document.addEventListener('keydown', event => {
      if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey ||
          event.target?.closest?.('input:not([type=checkbox]):not([type=radio]),textarea,[contenteditable],select,[role=textbox]')) return;
      const direction = event.code === 'BracketLeft' ? -1 : event.code === 'BracketRight' ? 1 : 0;
      if (direction) send('dfd-step', { direction });
    });
  }
  if (readOnly) {
    const block = event => {
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    window.navigation?.addEventListener('navigate', event => {
      if (!event.destination.sameDocument || event.downloadRequest != null) event.preventDefault();
    });
    for (const type of ['click', 'auxclick']) {
      window.addEventListener(type, event => {
        const target = event.target;
        if (!(target instanceof Element)) return;
        const link = target.closest('a[href],area[href]');
        if (target.closest(optionSelector) || (link && (!link.getAttribute('href').startsWith('#') || link.hasAttribute('download')))) block(event);
      }, true);
    }
    for (const type of ['beforeinput', 'drop']) {
      window.addEventListener(type, event => { if (event.target.closest?.(textSelector)) block(event); }, true);
    }
    window.addEventListener('submit', block, true);
  }

  document.addEventListener('keydown', event => {
    // Board keystrokes do not bubble to the viewer. Keep Ctrl+W in sync with app.js.
    if (event.isTrusted && !event.defaultPrevented && !event.isComposing &&
        event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey && event.key.toLowerCase() === 'w' &&
        !event.target.closest?.('input,textarea,select,[contenteditable],[role=textbox]')) {
      event.preventDefault();
      if (!event.repeat) send('dfd-dismiss');
      return;
    }
    if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return;
    // Escape leaves a text answer before it leaves the board.
    if (event.target instanceof Element && event.target.matches(textSelector)) event.target.blur();
    else send('dfd-escape');
  });

  let selections = {};
  const answer = q => {
    const saved = Object.hasOwn(selections, q) ? selections[q] : {};
    return typeof saved === 'string' ? { option: saved } : saved;
  };
  // Text the viewer hasn't confirmed yet, by question.
  const unsaved = new Map();
  const textTimers = new Map();
  // The viewer sends these in its own language.
  let labels = { saved: 'Saved', notSaved: 'Not saved. Copy this text before leaving.' };

  function saveText(field) {
    if (readOnly) return;
    const { q } = field.dataset;
    clearTimeout(textTimers.get(q));
    textTimers.delete(q);
    if (unsaved.has(q)) send('dfd-text', { question: q, text: unsaved.get(q) });
  }

  function typed(event) {
    if (readOnly) return;
    const field = event.target;
    // Wait for the input method to finish a word, so half-typed pinyin is never saved.
    if (!(field instanceof Element) || !field.matches(textSelector) || event.isComposing) return;
    const { q } = field.dataset;
    unsaved.set(q, field.value);
    showText(field, '');
    clearTimeout(textTimers.get(q));
    textTimers.set(q, setTimeout(saveText, 400, field));
  }

  function showText(field, label) {
    let status = field.nextElementSibling;
    if (!status?.hasAttribute('data-dfd-text-status')) {
      if (!label) return;
      status = document.createElement('small');
      status.setAttribute('data-dfd-text-status', '');
      status.setAttribute('role', 'status');
      field.after(status);
    }
    status.setAttribute('data-dfd-text-status', label);
    const message = labels[label] ?? '';
    if (status.textContent !== message) status.textContent = message;
  }

  // Boards may redraw children in response to even a same-value attribute write.
  function setHighlight(element, state) {
    if (element.dataset.dfd === state) return;
    if (state === undefined) element.removeAttribute('data-dfd');
    else element.dataset.dfd = state;
  }

  function applyText() {
    for (const field of document.querySelectorAll(textSelector)) {
      if (readOnly) field.readOnly = true;
      const { q } = field.dataset;
      const { text = '' } = answer(q);
      if (unsaved.get(q)?.trim() === text) {
        unsaved.delete(q);
        showText(field, text ? 'saved' : '');
      }
      // Never replace what the owner is typing.
      if (!unsaved.has(q) && field !== document.activeElement && field.value !== text) field.value = text;
      setHighlight(field, text ? 'selected' : undefined);
    }
  }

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
      if (Object.hasOwn(selections, q) ? answer(q).option === opt : option.hasAttribute('data-rec')) {
        selected.set(q, opt);
      }
    }
    for (const option of options) {
      const { q, opt } = option.dataset;
      const saved = answer(q);
      option.toggleAttribute('data-dfd-explicit', saved.option === opt);
      let state;
      if (saved.option === 'deny') state = 'denied';
      else if (selected.has(q) || saved.text) state = selected.get(q) === opt ? 'selected' : 'dim';
      setHighlight(option, state);
    }
    applyText();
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
    // Panning intentionally clips the zoomed photo. Keep the underlying board's fit.
    if (document.querySelector('dialog.dfd-preview[open]')?.open) return;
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
      ${optionSelector} { cursor: default !important; }
      [data-dfd="selected"] {
        outline: 3px solid #43B6C3 !important;
        outline-offset: 3px !important;
        box-shadow: 0 0 0 7px rgba(67, 182, 195, .22) !important;
      }
      [data-dfd="dim"] { opacity: .75 !important; }
      [data-dfd="dim"]:hover { opacity: 1 !important; }
      [data-dfd="denied"] {
        opacity: .4 !important;
        outline: 2px dashed #EF6A70 !important;
        outline-offset: 3px !important;
      }
      :where(textarea, input)[data-dfd="selected"] {
        outline-width: 2px !important;
        outline-offset: 0 !important;
        box-shadow: none !important;
      }
      :where([data-q][data-text]) {
        box-sizing: border-box;
        display: block;
        width: 100%;
        padding: 8px 10px;
        border: 1px solid color-mix(in srgb, currentColor 32%, transparent);
        border-radius: 6px;
        background: color-mix(in srgb, currentColor 6%, transparent);
        color: inherit;
        font: inherit;
        resize: vertical;
      }
      :where(textarea[data-q][data-text]) { field-sizing: content; min-height: 2.9em; max-height: 60vh; }
      :where([data-q][data-text])::placeholder { color: inherit; opacity: .55; }
      :where([data-q][data-text]:focus-visible) { outline: 2px solid #43B6C3; outline-offset: 0; }
      [data-dfd-text-status] { display: block; min-height: 1.4em; font-size: 12px; opacity: .7; }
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
      if (event.data?.type === 'dfd-theme' && ['light', 'dark'].includes(event.data.theme)) {
        document.documentElement.dataset.dfdTheme = event.data.theme;
      } else if (event.data?.type === 'dfd-restore-scroll') {
        restoreScroll(event.data);
      } else if (event.data?.type === 'dfd-cancel-scroll') {
        cancelRestore();
      } else if (event.data?.type === 'dfd-page-state') {
        const read = name => {
          try { return { ...window[name] }; } catch { return {}; }
        };
        send('dfd-page-state', { state: { local: read('localStorage'), session: read('sessionStorage'), languages: [...navigator.languages] } });
      } else if (event.data?.type === 'dfd-scroll-to') {
        moveScroll(event.data);
      } else if (event.data?.type === 'dfd-selections') {
        selections = event.data.selections;
        labels = event.data.labels ?? labels;
        applySelections();
        if (event.data.explorer) addExplorerActions(event.data.explorer);
      } else if (event.data?.type === 'dfd-labels') {
        labels = event.data.labels;
        for (const status of document.querySelectorAll('[data-dfd-text-status]')) {
          showText(status.previousElementSibling, status.getAttribute('data-dfd-text-status'));
        }
      } else if (event.data?.type === 'dfd-text-failed') {
        for (const field of document.querySelectorAll(textSelector)) {
          if (field.dataset.q === event.data.question && unsaved.has(field.dataset.q)) showText(field, 'notSaved');
        }
      } else if (event.data?.type === 'dfd-explorer-result') {
        const status = explorerStatus.get(event.data.id);
        if (status) status.textContent = event.data.error;
      }
    });
    function pick(event) {
      if (readOnly) return;
      if (!(event.target instanceof Element) || event.target.closest(textSelector)) return;
      const option = event.target.closest(optionSelector);
      if (!option) return;
      const { q, opt } = option.dataset;
      const deny = event.type === 'contextmenu';
      if (deny) event.preventDefault();
      send('dfd-select', { question: q, option: deny ? 'deny' : opt });
    }
    document.addEventListener('pointerdown', () => send('dfd-close-menu'));
    document.addEventListener('scroll', () => send('dfd-close-menu'), true);
    document.addEventListener('click', pick);
    document.addEventListener('contextmenu', event => {
      pick(event);
      if (event.defaultPrevented || getSelection()?.toString() || event.target.closest('input,textarea,[contenteditable],a[href],img,video')) return;
      event.preventDefault();
      send('dfd-context', { x: event.clientX, y: event.clientY });
    });
    document.addEventListener('keydown', event => {
      if ((event.key === 'F10' && event.shiftKey) || event.key === 'ContextMenu') {
        if (event.target.closest('input,textarea,[contenteditable]')) return;
        event.preventDefault();
        const rect = event.target.getBoundingClientRect();
        send('dfd-context', { x: rect.left + 10, y: rect.top + 10 });
      }
    });
    document.addEventListener('input', typed);
    document.addEventListener('compositionend', typed);
    document.addEventListener('focusout', event => {
      if (event.target instanceof Element && event.target.matches(textSelector)) saveText(event.target);
    });
    window.addEventListener('click', openExternal);
    window.addEventListener('auxclick', openExternal);
    applySelections();
    send('dfd-restore', { maxY: maxScroll(scrollTarget ?? rootScroller()) });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();
