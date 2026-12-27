import { api, element } from './dom.js';
import { localized, t } from './i18n.js';

export function shareAction(pass, board) {
  const control = element('div', 'share-control');
  const button = element('button', 'folder-action share-action');
  button.type = 'button';
  button.setAttribute('aria-haspopup', 'menu');
  button.innerHTML = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M5.5 3h-2v11h9V3h-2M5.5 1.8h5v2.6h-5z"/></svg>';
  const label = element('span', 'folder-action-label');
  const caret = element('span', 'share-caret');
  const glyph = element('span', 'folder-action-glyph');
  glyph.setAttribute('aria-hidden', 'true');
  caret.setAttribute('aria-hidden', 'true');
  button.append(label, caret, glyph);

  const menu = element('div', 'share-menu');
  menu.setAttribute('role', 'menu');
  menu.hidden = true;
  const choices = [['html', 'shareHtml', 'shareHtmlHelp'], ['png', 'sharePng', 'sharePngHelp']].map(([kind, key, help]) => {
    const option = element('button', 'context-action');
    option.type = 'button';
    option.setAttribute('role', 'menuitem');
    option.append(localized(element('span'), node => { node.textContent = t(key); }),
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
  const close = element('button', 'share-close');
  explorer.type = close.type = 'button';
  localized(explorer, () => { explorer.textContent = t('shareExplorer'); });
  localized(close, () => { close.textContent = t('shareDismiss'); });
  actions.append(explorer, close);
  panel.append(paste, details, actions);
  panel.hidden = true;
  control.append(button, menu, panel);

  let state = 'shareCopy', timer, notes = [], file, copied = false, menuListeners;
  const render = () => {
    label.textContent = t(state);
    button.setAttribute('aria-label', label.textContent);
    button.title = label.textContent;
    button.disabled = state === 'shareSaving';
    button.classList.toggle('flashing', ['shareCopied', 'shareSaved', 'shareNoted', 'shareFailed'].includes(state));
    glyph.textContent = { shareCopied: '✓', shareSaved: '✓', shareNoted: '!', shareFailed: '×' }[state] ?? '';
    details.replaceChildren(...notes.map(note =>
      element('li', '', t(note.code, { detail: note.detail ?? '', mb: note.mb ?? '' }))));
    details.hidden = !notes.length;
    paste.textContent = t('sharePaste');
    paste.hidden = !copied;
    explorer.hidden = !file;
  };
  localized(control, render);
  function closeMenu(focus = false) {
    menu.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    menuListeners?.abort();
    panel.hidden = !file && !notes.length;
    if (focus) button.focus();
  }
  function position() {
    control.style.setProperty('--notes-width', Math.max(120, Math.min(310, button.getBoundingClientRect().right - 12)) + 'px');
  }
  function openMenu(last = false) {
    position();
    menu.hidden = false;
    panel.hidden = true;
    button.setAttribute('aria-expanded', 'true');
    menuListeners = new AbortController();
    document.addEventListener('pointerdown', event => {
      if (!control.contains(event.target)) closeMenu();
    }, { capture: true, signal: menuListeners.signal });
    choices.at(last ? -1 : 0).focus();
  }
  const reset = () => {
    clearTimeout(timer);
    closeMenu();
    state = 'shareCopy';
    notes = [];
    file = undefined;
    copied = false;
    panel.hidden = true;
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
        panel.hidden = !file && !notes.length;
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
    else {
      closeMenu(true);
      panel.hidden = !file && !notes.length;
    }
  };
  async function save(format) {
    reset();
    const current = board();
    if (!current) return;
    const archive = current.archive;
    const { clientWidth: width, clientHeight: height } = current.frame;
    state = 'shareSaving';
    render();
    let result;
    try {
      result = await api('/api/pass/' + pass.id + '/share', { item: current.item, version: archive, format, width, height, position: format === 'png' ? current.scroll : undefined });
    } catch {
      result = { error: 'share-failed' };
    }
    if (!control.isConnected || board() !== current || current.archive !== archive) return reset();
    notes = result.error ? [{ code: result.error, mb: result.mb }] : result.notes;
    file = result.file;
    copied = Boolean(result.copied);
    state = result.error ? 'shareFailed' : result.copied ? 'shareCopied' : 'shareSaved';
    panel.hidden = !file && !notes.length;
    position();
    render();
    if (result.copied) timer = setTimeout(() => {
      state = notes.length ? 'shareNoted' : 'shareCopy';
      render();
    }, 2000);
  }
  return { control, reset };
}
