(() => {
  if (window.parent === window) return;
  const viewerOrigin = new URL(document.currentScript.src).origin;
  const send = (type, values = {}) => window.parent.postMessage({ type, ...values }, viewerOrigin);

  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return;
    // Escape leaves a text answer before it leaves the board.
    if (event.target instanceof Element && event.target.matches(textSelector)) event.target.blur();
    else send('dfd-escape');
  });

  const optionSelector = '[data-q][data-opt]';
  const textSelector = 'textarea[data-q][data-text], input[data-q][data-text]';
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
    const { q } = field.dataset;
    clearTimeout(textTimers.get(q));
    textTimers.delete(q);
    if (unsaved.has(q)) send('dfd-text', { question: q, text: unsaved.get(q) });
  }

  function typed(event) {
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

  function applyText() {
    for (const field of document.querySelectorAll(textSelector)) {
      const { q } = field.dataset;
      const { text = '' } = answer(q);
      if (unsaved.get(q)?.trim() === text) {
        unsaved.delete(q);
        showText(field, text ? 'saved' : '');
      }
      // Never replace what the owner is typing.
      if (!unsaved.has(q) && field !== document.activeElement && field.value !== text) field.value = text;
      if (text) field.dataset.dfd = 'selected';
      else field.removeAttribute('data-dfd');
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
      if (saved.option === 'deny') option.dataset.dfd = 'denied';
      else if (selected.has(q) || saved.text) option.dataset.dfd = selected.get(q) === opt ? 'selected' : 'dim';
      else option.removeAttribute('data-dfd');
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
      if (event.data?.type === 'dfd-selections') {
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
      if (!(event.target instanceof Element) || event.target.closest(textSelector)) return;
      const option = event.target.closest(optionSelector);
      if (!option) return;
      const { q, opt } = option.dataset;
      const deny = event.type === 'contextmenu';
      if (deny) event.preventDefault();
      send('dfd-select', { question: q, option: deny ? 'deny' : opt, keepDefault: !deny && option.hasAttribute('data-rec') });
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
    send('dfd-restore');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();
