import { localized, t } from './i18n.js';

export function fitRecentCount(height, requested) {
  // Heading 38, handle 20 and 180 px reserved for the All boards region.
  return Math.min(requested, Math.max(0, Math.floor((height - 238 + 8) / 70)));
}

export function sizeRecent(cards, fit) {
  cards.style.height = Math.max(0, fit * 70 - 8) + 'px';
  const empty = cards.querySelector('.recent-empty');
  const remaining = fit - cards.querySelectorAll('.pass-row').length;
  if (remaining <= 2) {
    empty?.remove();
    return;
  }
  const hint = empty ?? localized(document.createElement('p'), node => { node.textContent = t('recentEmpty'); });
  hint.className = 'recent-empty';
  hint.style.height = (remaining * 70 - 8) + 'px';
  if (!empty) cards.append(hint);
}

export function wireRecentResize(handle, countOrGetter, change) {
  const currentCount = () => {
    const fit = Number(handle.closest('#pass-navigation')?.dataset.recentFit);
    return Number.isInteger(fit) && fit > 0 ? fit : typeof countOrGetter === 'function' ? countOrGetter() : countOrGetter;
  };
  const count = currentCount();
  handle.tabIndex = 0;
  handle.setAttribute('role', 'separator');
  handle.setAttribute('aria-orientation', 'horizontal');
  handle.setAttribute('aria-valuemin', 1);
  handle.setAttribute('aria-valuemax', 20);
  handle.setAttribute('aria-valuenow', count);
  localized(handle, node => node.setAttribute('aria-label', t('recentCount')));
  const save = value => change('recentCount', Math.max(1, Math.min(20, value)));
  handle.ondblclick = () => save(5);
  handle.onkeydown = event => {
    if (!['ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    save(currentCount() + (event.key === 'ArrowDown' ? 1 : -1));
    document.querySelector('.recent-resize')?.focus();
  };
  handle.onpointerdown = event => {
    if (event.button !== 0) return;
    event.preventDefault();
    const start = event.clientY;
    handle.setPointerCapture(event.pointerId);
    handle.classList.add('dragging');
    let value = currentCount();
    handle.onpointermove = move => {
      value = Math.max(1, Math.min(20, currentCount() + Math.round((move.clientY - start) / 70)));
      const cards = handle.previousElementSibling;
      const nav = handle.closest('#pass-navigation');
      sizeRecent(cards, fitRecentCount(nav.clientHeight, value));
    };
    const finish = () => {
      handle.onpointermove = null;
      handle.classList.remove('dragging');
      save(value);
    };
    handle.onpointerup = finish;
    handle.onpointercancel = finish;
  };
}

export function wirePanelResize(getState, change) {
  const handle = document.createElement('div');
  handle.className = 'panel-resize';
  handle.tabIndex = 0;
  handle.setAttribute('role', 'separator');
  handle.setAttribute('aria-orientation', 'vertical');
  handle.setAttribute('aria-valuemin', 240);
  handle.setAttribute('aria-valuemax', 520);
  localized(handle, node => node.setAttribute('aria-label', t('sidebarWidth')));
  document.querySelector('.sidebar').after(handle);
  const display = width => {
    const limited = Math.min(width, innerWidth / 2);
    document.body.style.setProperty('--sidebar-width', limited + 'px');
    handle.setAttribute('aria-valuenow', Math.round(limited));
  };
  const save = width => {
    const value = Math.max(240, Math.min(520, Math.round(width)));
    display(value);
    change('sidebarWidth', value);
  };
  handle.ondblclick = () => save(300);
  handle.onkeydown = event => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    save(getState().sidebarWidth + (event.key === 'ArrowRight' ? 16 : -16));
  };
  handle.onpointerdown = event => {
    if (event.button !== 0) return;
    event.preventDefault();
    handle.setPointerCapture(event.pointerId);
    handle.classList.add('dragging');
    let width = getState().sidebarWidth;
    handle.onpointermove = move => {
      width = Math.max(240, Math.min(520, innerWidth / 2, move.clientX));
      display(width);
    };
    const finish = () => {
      handle.onpointermove = null;
      handle.classList.remove('dragging');
      save(width);
    };
    handle.onpointerup = finish;
    handle.onpointercancel = finish;
  };
  window.addEventListener('resize', () => display(getState().sidebarWidth));
  return () => display(getState().sidebarWidth);
}
