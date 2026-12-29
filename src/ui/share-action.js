import { api, element } from './dom.js';
import { localized, t } from './i18n.js';

const formats = [
  { kind: 'html', tag: 'HTML', name: 'shareHtml', help: 'shareHtmlHelp', icon: 'M5 4.5 1.5 8 5 11.5M11 4.5 14.5 8 11 11.5M9.2 3 6.8 13' },
  { kind: 'png', tag: 'IMG', name: 'sharePng', help: 'sharePngHelp', icon: 'M2 3h12v10H2zM2 11.5 6 7.5l3 3 2-2 3 3M10.5 6h.01' },
  { kind: 'pdf', tag: 'PDF', name: 'sharePdf', help: 'sharePdfHelp', icon: 'M3.5 1.5h6l3 3v10h-9zM9.5 1.5v3h3M5.5 8h5M5.5 11h5' },
];

// The copy is rendered from a fresh load, so it needs the choices the open board has saved.
function pageState({ frame, load }) {
  return new Promise(resolve => {
    const done = state => {
      clearTimeout(timer);
      window.removeEventListener('message', receive);
      resolve(state);
    };
    const receive = ({ source, data }) => {
      if (source === frame.contentWindow && data?.type === 'dfd-page-state' && data.load === load) done(data.state);
    };
    const timer = setTimeout(done, 1000);
    window.addEventListener('message', receive);
    frame.contentWindow.postMessage({ type: 'dfd-page-state' }, new URL(frame.src).origin);
  });
}

export function shareAction(pass, board) {
  const control = element('div', 'share-control');
  const button = element('button', 'folder-action share-action');
  button.type = 'button';
  button.setAttribute('aria-haspopup', 'menu');
  button.innerHTML = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M5.5 3h-2v11h9V3h-2M5.5 1.8h5v2.6h-5z"/></svg>';
  // Every label shares one cell, so the button keeps its width as they fade into each other.
  const label = element('span', 'folder-action-label share-labels');
  const labels = ['shareCopy', 'shareSaving', 'shareCopied', 'shareSaved', 'shareFailed'].map(key => {
    const text = element('span');
    text.append(localized(element('span'), node => { node.textContent = t(key); }));
    text.dataset.state = key;
    if (['shareCopied', 'shareSaved'].includes(key)) text.append(element('span', 'share-tag'));
    label.append(text);
    return text;
  });
  const caret = element('span', 'share-caret');
  const glyph = element('span', 'folder-action-glyph');
  glyph.setAttribute('aria-hidden', 'true');
  caret.setAttribute('aria-hidden', 'true');
  button.append(label, caret, glyph);

  const menu = element('div', 'share-menu');
  menu.setAttribute('role', 'menu');
  menu.hidden = true;
  const choices = formats.map(({ kind, name, help, icon }) => {
    const option = element('button', 'context-action');
    option.type = 'button';
    option.setAttribute('role', 'menuitem');
    option.dataset.format = kind;
    option.innerHTML = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="' + icon + '"/></svg>';
    option.append(localized(element('span'), node => { node.textContent = t(name); }),
      localized(element('small'), node => { node.textContent = t(help); }));
    option.onclick = () => save(kind);
    menu.append(option);
    return option;
  });
  const where = localized(element('p', 'share-where'), node => { node.textContent = t('shareWhere'); });
  where.setAttribute('role', 'presentation');
  menu.append(where);
  const panel = element('div', 'share-notes');
  const paste = element('p', 'share-paste');
  const details = element('ul');
  const actions = element('div', 'share-panel-actions');
  const explorer = element('button', 'share-close');
  const close = element('button', 'share-dismiss');
  close.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">' +
    '<circle cx="12" cy="12" r="10.5"/><circle class="share-countdown" cx="12" cy="12" r="10.5" pathLength="100"/>' +
    '<path d="m8.5 8.5 7 7m0-7-7 7"/></svg>';
  const ring = close.querySelector('.share-countdown');
  explorer.type = close.type = 'button';
  localized(explorer, () => { explorer.textContent = t('shareExplorer'); });
  localized(close, () => {
    close.title = t('shareDismiss');
    close.setAttribute('aria-label', close.title);
  });
  actions.append(explorer);
  panel.append(close, paste, details, actions);
  panel.hidden = true;
  control.append(button, menu, panel);

  let state = 'shareCopy', notes = [], file, copied = false, menuListeners, countdown, shownAt = 0, held = false;
  const render = () => {
    // The panel lists the notes, so the visible label stays short.
    const shown = state === 'shareNoted' ? 'shareCopied' : state;
    for (const text of labels) text.classList.toggle('current', text.dataset.state === shown);
    const tag = labels.find(text => text.dataset.state === shown).querySelector('.share-tag')?.textContent;
    button.title = [t(state), tag].filter(Boolean).join(' · ');
    button.setAttribute('aria-label', button.title);
    button.disabled = state === 'shareSaving';
    button.classList.toggle('copied', ['shareCopied', 'shareNoted'].includes(state));
    button.classList.toggle('flashing', ['shareCopied', 'shareSaved', 'shareNoted', 'shareFailed'].includes(state));
    glyph.textContent = { shareCopied: '✓', shareSaved: '✓', shareNoted: '!', shareFailed: '×' }[state] ?? '';
    // Keep the last result in place while the panel fades out.
    if (!file && !notes.length) return;
    details.replaceChildren(...notes.map(note =>
      element('li', '', t(note.code, { detail: note.detail ?? '', mb: note.mb ?? '' }))));
    details.hidden = !notes.length;
    paste.textContent = t('sharePaste');
    paste.hidden = !copied;
    explorer.hidden = !file;
  };
  localized(control, render);
  // The ring is the clock, so what it shows and when the panel closes cannot differ.
  function showPanel() {
    countdown?.cancel();
    countdown = undefined;
    held = false;
    panel.hidden = !menu.hidden || (!file && !notes.length);
    if (panel.hidden) return;
    shownAt = performance.now();
    countdown = ring.animate({ strokeDashoffset: [0, 100] }, { duration: notes.length ? 16000 : 8000, fill: 'forwards' });
    countdown.onfinish = reset;
  }
  function closeMenu(focus = false) {
    menu.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    menuListeners?.abort();
    showPanel();
    if (focus) button.focus();
  }
  function position() {
    control.style.setProperty('--notes-width', Math.max(120, Math.min(310, button.getBoundingClientRect().right - 12)) + 'px');
  }
  function openMenu(last = false) {
    position();
    menu.hidden = false;
    showPanel();
    button.setAttribute('aria-expanded', 'true');
    menuListeners = new AbortController();
    document.addEventListener('pointerdown', event => {
      if (!control.contains(event.target)) closeMenu();
    }, { capture: true, signal: menuListeners.signal });
    choices.at(last ? -1 : 0).focus();
  }
  const reset = () => {
    closeMenu();
    state = 'shareCopy';
    notes = [];
    file = undefined;
    copied = false;
    showPanel();
    render();
  };
  closeMenu();
  close.onclick = () => { reset(); button.focus(); };
  explorer.onclick = async () => {
    try {
      await api('/api/shared/explorer', { file });
    } catch {
      if (!notes.some(note => note.code === 'share-explorer')) notes.push({ code: 'share-explorer' });
      render();
    }
  };
  // The panel opens where the menu was, often under a resting pointer.
  // Only a pointer that comes in afterwards pauses the countdown.
  const hold = () => {
    if (held || panel.querySelector(':focus-visible')) countdown?.pause();
    else if (countdown?.playState === 'paused') countdown.play();
  };
  panel.addEventListener('pointerenter', () => { held = performance.now() - shownAt > 300; hold(); });
  panel.addEventListener('pointerleave', () => { held = false; hold(); });
  panel.addEventListener('focusin', hold);
  panel.addEventListener('focusout', () => requestAnimationFrame(hold));
  control.addEventListener('keydown', event => {
    if (event.key === 'Enter' && (event.target === button || choices.includes(event.target))) {
      event.preventDefault();
      event.target.click();
      return;
    }
    if (event.key === 'Escape' && (!menu.hidden || !panel.hidden)) {
      event.preventDefault();
      event.stopPropagation();
      if (!menu.hidden) {
        closeMenu(true);
      } else close.click();
      return;
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    if (menu.hidden && event.target !== button) return;
    event.preventDefault();
    event.stopPropagation();
    if (menu.hidden) return openMenu(event.key === 'ArrowUp' || event.key === 'End');
    const current = choices.indexOf(document.activeElement);
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? choices.length - 1
      : (current + (event.key === 'ArrowDown' ? 1 : choices.length - 1)) % choices.length;
    choices[next].focus();
  });
  button.onclick = () => {
    if (menu.hidden) openMenu();
    else closeMenu(true);
  };
  async function save(format) {
    reset();
    const current = board();
    if (!current) return;
    const archive = current.archive;
    const { clientWidth: width, clientHeight: height } = current.frame;
    const { tag } = formats.find(({ kind }) => kind === format);
    for (const node of label.querySelectorAll('.share-tag')) {
      node.dataset.format = format;
      node.textContent = tag;
    }
    state = 'shareSaving';
    render();
    let result;
    try {
      const state = await pageState(current);
      result = await api('/api/pass/' + pass.id + '/share', { item: current.item, version: archive, format, width, height, state, position: format !== 'html' ? current.scroll : undefined });
    } catch {
      result = { error: 'share-failed' };
    }
    if (!control.isConnected || board() !== current || current.archive !== archive) return reset();
    notes = result.error ? [{ code: result.error, mb: result.mb }] : result.notes;
    file = result.file;
    copied = Boolean(result.copied);
    state = result.error ? 'shareFailed' : !result.copied ? 'shareSaved' : notes.length ? 'shareNoted' : 'shareCopied';
    showPanel();
    position();
    render();
  }
  return { control, reset };
}
