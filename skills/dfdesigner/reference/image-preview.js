// DFDesigner board helper. See what-boards-can-do.md for usage.
// Pan and zoom follow DFDarkroom's ui/viewer.js. Positions are fractions of the photo.
window.DFDPreview = (() => {
  const style = document.createElement('style');
  style.textContent = `
    body:has(dialog.dfd-preview[open]) { overflow:hidden }
    dialog.dfd-preview { position:fixed; inset:0; margin:auto; padding:0; border:0; border-radius:0;
      background:none; color:#faf8fa; width:100%; height:100%; max-width:none; max-height:none;
      overflow:hidden; font:14px/1.4 "Segoe UI",sans-serif; color-scheme:dark }
    dialog.dfd-preview[open] { display:grid; grid-template-rows:minmax(0,1fr) auto }
    dialog.dfd-preview::backdrop { background:rgb(6 6 10 / 75%) }
    .dfd-preview .dp-stage { position:relative; overflow:clip; touch-action:none; user-select:none }
    .dfd-preview .dp-stage img { position:absolute; inset:0 auto auto 0; max-width:none; max-height:none;
      width:auto; height:auto; margin:0; transform-origin:0 0; pointer-events:auto; cursor:default }
    .dfd-preview .dp-stage.panned img { cursor:grab }
    .dfd-preview .dp-stage.dragging img { cursor:grabbing }
    .dfd-preview .dp-foot { background:#16161bee; padding:10px 14px; text-align:center; max-height:45vh; overflow:auto }
    .dfd-preview .dp-tools { display:flex; align-items:center; justify-content:center; flex-wrap:wrap; gap:6px }
    .dfd-preview .dp-tools :is(button,select) { font:inherit; padding:6px 11px; border:1px solid #48474e;
      background:#292930; color:inherit; border-radius:7px; cursor:pointer; max-width:100% }
    .dfd-preview .dp-tools button:hover { border-color:#c3bec9 }
    .dfd-preview .dp-tools button:disabled { opacity:.55; cursor:default }
    .dfd-preview .dp-tools output { min-width:5ch; font-variant-numeric:tabular-nums }
    .dfd-preview .dp-title { font-weight:600; margin:0 8px; overflow-wrap:anywhere }
    .dfd-preview .dp-hint { color:#c9c5d0; font-size:12px; margin-top:7px; overflow-wrap:anywhere }
    .dfd-preview .dp-hint:empty { display:none }
  `;
  document.head.append(style);

  function node(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text) el.textContent = text;
    return el;
  }
  function button(label, action, title = label) {
    const b = node('button', '', label);
    b.type = 'button';
    b.title = title;
    b.setAttribute('aria-label', title);
    b.onclick = action;
    return b;
  }

  // Copy the full source, independent of CSS crops, zoom and pan.
  async function png(img) {
    await img.decode();
    const url = new URL(img.currentSrc || img.src, document.baseURI);
    if (url.protocol !== 'file:') {
      const response = await fetch(url);
      if (!response.ok) throw new Error('Image unavailable');
      const blob = await response.blob();
      if (blob.type === 'image/png') return blob;
    }
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    canvas.getContext('2d').drawImage(img, 0, 0);
    return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(), 'image/png'));
  }
  function bindCopy(control, getImage) {
    let timer, revision = 0;
    const label = control.textContent;
    control.setAttribute('aria-live', 'polite');
    function reset() {
      revision++;
      clearTimeout(timer);
      control.textContent = label;
      control.disabled = false;
    }
    control.onclick = async event => {
      if (!event.isTrusted) return;
      const image = getImage();
      if (!image) return;
      const id = ++revision;
      clearTimeout(timer);
      control.disabled = true;
      control.textContent = 'Copying…';
      try {
        const data = await png(image);
        if (revision !== id) return;
        if (window.dfdCopyPng) await window.dfdCopyPng(data);
        else await navigator.clipboard.write([new ClipboardItem({ 'image/png': data })]);
        if (id === revision) control.textContent = 'Copied';
      } catch {
        if (id === revision) control.textContent = location.protocol === 'file:' ? 'Open in DFD to copy' : 'Copy failed';
      } finally {
        if (id === revision) {
          control.disabled = false;
          timer = setTimeout(reset, 2000);
        }
      }
    };
    return reset;
  }

  function create({ step, controls = [], onClose } = {}) {
    const box = node('dialog', 'dfd-preview');
    box.setAttribute('aria-label', 'Image preview');
    const stage = node('div', 'dp-stage'), foot = node('div', 'dp-foot');
    const tools = node('div', 'dp-tools'), title = node('span', 'dp-title');
    const hint = node('div', 'dp-hint'), detail = node('div', 'dp-hint');
    const level = node('output'), copy = button('Copy image', null);
    const resetCopy = bindCopy(copy, () => image);
    const minus = button('−', () => scaleTo(goal / 1.25), 'Zoom out');
    const plus = button('+', () => scaleTo(goal * 1.25), 'Zoom in');
    if (step) tools.append(button('←', () => step(-1), 'Previous image'));
    tools.append(title);
    if (step) tools.append(button('→', () => step(1), 'Next image'));
    tools.append(minus, level, plus, button('Fit', reset), button('1:1', actual, 'Actual pixels'),
      ...controls, copy, button('Close ×', () => box.close(), 'Close preview'));
    foot.append(tools, detail, hint);
    box.append(stage, foot);
    document.body.append(box);

    let image, item, first, held, token = 0, frame = 0, drag, anchor;
    let zoom = 1, goal = 1, middle = [.5, .5];
    const fit = () => Math.min(stage.clientWidth / image.naturalWidth, stage.clientHeight / image.naturalHeight);
    const size = () => [image.naturalWidth * fit() * zoom, image.naturalHeight * fit() * zoom];
    const percent = () => fit() * devicePixelRatio;
    const most = () => Math.max(4, 8 / percent());

    function place() {
      if (!box.open || !image || !stage.clientWidth || !stage.clientHeight) return;
      const screen = [stage.clientWidth, stage.clientHeight], now = size();
      middle = middle.map((part, i) => {
        const half = screen[i] / 2 / now[i];
        return half >= .5 ? .5 : Math.min(1 - half, Math.max(half, part));
      });
      const x = screen[0] / 2 - middle[0] * now[0], y = screen[1] / 2 - middle[1] * now[1];
      image.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + fit() * zoom + ')';
      const text = Math.round(percent() * zoom * 100) + '%';
      if (level.value !== text) level.value = text;
      stage.classList.toggle('panned', zoom > 1);
      minus.disabled = goal <= 1;
      plus.disabled = goal >= most();
    }
    function glide() {
      frame = 0;
      if (!image || !box.open) return;
      const left = Math.log(goal / zoom);
      zoom = Math.abs(left) < .002 ? goal : zoom * Math.exp(left * .22);
      if (anchor) {
        const now = size();
        middle = anchor.part.map((part, i) => part - anchor.offset[i] / now[i]);
      }
      place();
      if (zoom !== goal) frame = requestAnimationFrame(glide);
    }
    function scaleTo(target, event, floor = 1) {
      if (!image) return;
      anchor = null;
      if (event) {
        const area = stage.getBoundingClientRect(), now = size();
        const offset = [event.clientX - area.left - area.width / 2, event.clientY - area.top - area.height / 2];
        anchor = { offset, part: middle.map((part, i) => part + offset[i] / now[i]) };
      }
      goal = Math.min(most(), Math.max(floor, target));
      frame ||= requestAnimationFrame(glide);
    }
    function actual() { if (image) scaleTo(1 / percent(), null, 0); }
    function reset() {
      cancelAnimationFrame(frame);
      frame = 0;
      zoom = goal = 1;
      middle = [.5, .5];
      anchor = drag = null;
      stage.classList.remove('dragging');
      place();
    }
    stage.addEventListener('wheel', e => {
      e.preventDefault();
      const units = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? stage.clientHeight : 1;
      scaleTo(goal * Math.exp(-e.deltaY * units / 400), e, Math.min(1, goal));
    }, { passive: false });

    stage.onpointerdown = e => {
      if (!e.isPrimary || e.button !== 0 || !image) return;
      e.preventDefault();
      stage.setPointerCapture(e.pointerId);
      drag = { pointer:e.pointerId, x:e.clientX, y:e.clientY, start:middle, inside:e.target === image, moved:false };
    };
    stage.onpointermove = e => {
      if (drag?.pointer !== e.pointerId || !image) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (Math.hypot(dx, dy) >= 4) drag.moved = true;
      if (!drag.moved || !drag.inside) return;
      anchor = null;
      const now = size();
      middle = [drag.start[0] - dx / now[0], drag.start[1] - dy / now[1]];
      stage.classList.add('dragging');
      place();
    };
    stage.onpointerup = e => {
      if (drag?.pointer !== e.pointerId) return;
      const press = drag;
      drag = null;
      stage.classList.remove('dragging');
      if (press.moved || !image || Math.hypot(e.clientX - press.x, e.clientY - press.y) >= 4) return;
      const r = image.getBoundingClientRect();
      const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      if (!press.inside && !inside) box.close();
    };
    stage.onlostpointercapture = stage.onpointercancel = () => {
      drag = null;
      stage.classList.remove('dragging');
    };

    // Retain only the comparison baseline and nearby images. Leave the previous
    // bitmap in the stage until the requested one is decoded, even on key repeat.
    const cache = new Map();
    function preload(src) {
      if (!cache.has(src)) {
        const photo = new Image();
        photo.draggable = false;
        photo.src = src;
        cache.set(src, photo);
      }
      return cache.get(src);
    }
    async function reveal() {
      const requested = held ? first : item;
      const ticket = ++token;
      resetCopy();
      copy.disabled = true;
      const wanted = new Set([item.src, first.src, ...(item.neighbors || []).slice(0, 2)]);
      for (const src of cache.keys()) if (!wanted.has(src)) cache.delete(src);
      const next = preload(requested.src);
      for (const src of wanted) preload(src);
      next.alt = requested.label;
      try { await next.decode(); }
      catch {
        if (ticket === token) {
          image = null;
          stage.replaceChildren();
          title.textContent = 'Image unavailable';
        }
        return;
      }
      if (ticket !== token || !box.open) return;
      image = next;
      if (stage.firstChild !== image) stage.replaceChildren(image);
      title.textContent = requested.label;
      detail.textContent = requested.detail || '';
      hint.textContent = 'Wheel to zoom · Drag to pan' + (first.src !== item.src ? ' · Hold H for ' + first.label : '');
      copy.disabled = false;
      place();
    }
    function show(next) {
      if (!box.open) {
        first = next.reference || next;
        image = null;
        reset();
        box.showModal();
      }
      item = next;
      held = false;
      if (next.reset) reset();
      return reveal();
    }
    function hold(value) {
      if (box.open && held !== value && first.src !== item.src) {
        held = value;
        reveal();
      }
    }
    // Disabling a focused button after Copy or at a zoom limit can move focus
    // to the document. Keep navigation and Escape with the open preview.
    window.addEventListener('keydown', e => {
      if (!box.open || e.altKey || e.metaKey || e.ctrlKey || e.isComposing) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); box.close(); return; }
      if (e.target.closest?.('select,input,textarea,[contenteditable]')) return;
      const key = e.key.toLowerCase();
      if (key === 'h') hold(true);
      else if (step && (key === 'arrowleft' || key === 'arrowright')) step(key === 'arrowleft' ? -1 : 1);
      else if (key === '0') reset();
      else if (key === '1') actual();
      else if (key === '+' || key === '=') scaleTo(goal * 1.25);
      else if (key === '-') scaleTo(goal / 1.25);
      else return;
      e.preventDefault();
      e.stopPropagation();
    }, true);
    window.addEventListener('keyup', e => { if (e.key.toLowerCase() === 'h') hold(false); });
    window.addEventListener('blur', () => hold(false));
    new ResizeObserver(place).observe(stage);
    box.onclose = () => {
      token++;
      cache.clear();
      resetCopy();
      reset();
      image = item = first = null;
      stage.replaceChildren();
      onClose?.();
    };
    return { show, close: () => box.close(), get open() { return box.open; } };
  }
  return { create, bindCopy };
})();
