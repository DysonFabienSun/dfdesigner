import { api, element } from './dom.js';
import { localized, t } from './i18n.js';
import { frameScroll } from './page-history.js';
import { frameReady, loadFrame } from './frame-scroll.js';

export function createPageCompare(board, stage, liveUrl) {
  let latest;
  const button = element('button', 'page-tool-button page-compare-button');
  function renderButton() {
    button.setAttribute('aria-pressed', String(Boolean(latest)));
    button.setAttribute('aria-label', t(latest ? 'stopComparing' : 'compareLatest'));
  }
  localized(button, node => {
    node.replaceChildren(
      element('span', 'compare-long', t('compareLatest')), element('span', 'compare-short', t('compare')),
      element('span', 'compare-long compare-stop', t('stopComparing')), element('span', 'compare-short compare-stop', t('stopCompareShort')),
    );
    renderButton();
  });
  let layer;
  let handle;
  let left;
  let right;
  let percentage = 50;
  let current;
  let newest;
  let scroll;
  let maxLatest;

  function layout() {
    if (!latest) return;
    latest.style.width = board.frame.style.width;
    latest.style.height = board.frame.style.height;
    latest.style.transform = board.frame.style.transform;
    latest.style.clipPath = `inset(0 0 0 ${percentage}%)`;
    const rect = board.frame.getBoundingClientRect();
    const bounds = stage.getBoundingClientRect();
    layer.style.inset = `${rect.top - bounds.top}px auto auto ${rect.left - bounds.left}px`;
    layer.style.width = rect.width + 'px';
    layer.style.height = rect.height + 'px';
    handle.style.left = percentage + '%';
    handle.setAttribute('aria-valuenow', percentage);
    left.textContent = current.tag;
    localized(right, node => { node.textContent = t('latest') + ' · ' + newest.tag; });
  }

  function close() {
    if (!latest) return false;
    latest.remove();
    layer.remove();
    latest = undefined;
    renderButton();
    return true;
  }

  function setPercent(value) {
    percentage = Math.min(100, Math.max(0, Math.round(value)));
    layout();
  }

  function sync() {
    if (!latest) return;
    const y = Math.min(scroll.y, board.scroll?.maxY ?? Infinity, maxLatest ?? Infinity);
    scroll.y = y;
    frameScroll(board.frame, scroll);
    frameScroll(latest, scroll);
  }

  function open() {
    if (!current || current === newest) return;
    latest = element('iframe', 'compare-latest');
    latest.setAttribute('sandbox', 'allow-scripts allow-same-origin');
    latest.tabIndex = -1;
    localized(latest, node => { node.title = t('latest') + ' · ' + newest.tag; });
    loadFrame(latest, liveUrl);
    layer = element('div', 'compare-layer');
    left = element('span', 'compare-left');
    right = element('span', 'compare-right');
    handle = localized(element('div', 'compare-handle'), node => node.setAttribute('aria-label', t('compare')));
    handle.tabIndex = 0;
    handle.setAttribute('role', 'slider');
    handle.setAttribute('aria-valuemin', '0');
    handle.setAttribute('aria-valuemax', '100');
    handle.append(element('span', '', '↔'));
    layer.append(left, right, handle);
    stage.append(latest, layer);
    percentage = 50;
    maxLatest = undefined;
    scroll = { x: board.scroll?.x ?? 0, y: board.scroll?.y ?? 0 };
    let pointer;
    const drag = event => {
      const rect = layer.getBoundingClientRect();
      setPercent((event.clientX - rect.left) / rect.width * 100);
    };
    handle.onpointerdown = event => {
      pointer = event.pointerId;
      handle.setPointerCapture(pointer);
      drag(event);
    };
    handle.onpointermove = event => { if (pointer === event.pointerId) drag(event); };
    handle.onlostpointercapture = () => { pointer = undefined; };
    handle.onkeydown = event => {
      const step = event.key === 'ArrowLeft' ? -2 : event.key === 'ArrowRight' ? 2 : 0;
      if (step) { event.preventDefault(); setPercent(percentage + step); }
    };
    layer.addEventListener('wheel', event => {
      event.preventDefault();
      const multiplier = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? board.frame.offsetHeight : 1;
      scroll.y = Math.max(0, scroll.y + event.deltaY * multiplier / (board.scale || 1));
      sync();
    }, { passive: false });
    renderButton();
    layout();
    handle.focus();
  }

  button.onclick = () => { if (!close()) open(); };
  return {
    button, layout, close,
    reload() {
      if (!latest) return;
      latest.classList.add('restoring-scroll');
      loadFrame(latest, liveUrl);
    },
    theme(theme) {
      latest?.contentWindow.postMessage({ type: 'dfd-theme', theme }, new URL(liveUrl).origin);
    },
    update(selected, live) {
      current = selected;
      newest = live;
      button.disabled = !selected || selected === live;
      if (button.disabled) close();
      else layout();
    },
    message(event, fileDrag) {
      if (!latest || event.source !== latest.contentWindow || event.origin !== new URL(liveUrl).origin) return false;
      const frame = latest;
      if (event.data?.type === 'dfd-file-drag') fileDrag?.(event.data, { frame, scale: board.scale });
      if (event.data?.type === 'dfd-restore') {
        frameReady(frame);
        maxLatest = event.data.maxY;
        this.theme(document.documentElement.dataset.theme);
        api('/api/pass/' + board.id + '/selections?item=' + encodeURIComponent(board.item)).then(result => {
          if (latest === frame) event.source.postMessage({ type: 'dfd-selections', ...result }, event.origin);
        }).catch(console.error);
        sync();
        requestAnimationFrame(() => frame.classList.remove('restoring-scroll'));
      }
      return true;
    },
    sync,
  };
}
