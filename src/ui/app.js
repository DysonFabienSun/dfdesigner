import { wireContextMenu } from './context-menu.js';
import { wirePanelResize } from './sidebar-resize.js';
import { wireSettings } from './settings.js';
import { api, route } from './dom.js';
import { currentLanguage, localized, resolveLanguage, serverText, setLanguage, t } from './i18n.js';
import { incomingShow, linkedView } from './incoming.js';
import { recentForSidebar, renderSidebar } from './sidebar.js';
import { activeCardToDismiss, availableBoard, dismissCards, nextRecentCard, recentTime } from './sidebar-groups.js';
import { boardFrame, displayFirstRun, displayMessage, displayPass, pageComparison, refitHeader, refreshPassLabels, reloadOpenBoard, restorePageScroll, revealFrame, sendBoardTheme, setBoardFit, setHeaderFold, setPagePreferences, stepPage, updateOpenPage } from './viewer.js';
import { bracketDirection } from './page-history.js';
import { wireFileDrop } from './drop-page.js';
import { cancelFrameRestore } from './frame-scroll.js';

const sidebarStatus = document.querySelector('#sidebar-status');
let passes = [];
// Dismissal belongs to this viewer. A fresh show or a pull into Recent gets a new timestamp.
const dismissalKey = 'dfd-dismissed';
let dismissed = new Map();
try { dismissed = new Map(JSON.parse(localStorage.getItem(dismissalKey))); } catch { /* Storage may be unavailable. */ }
let openId;
let importReturn = '';
// The open board, when it was marked as unread while open. It stays unread until it is opened again.
let keptUnread;
let state = { starred: [], expanded: [], order: [], header: 'expanded', language: 'system', theme: 'dark', recentCount: 5, sort: 'project', sidebarWidth: 300 };
let routeVersion = 0;
let passesVersion = 0;
let stateQueue = Promise.resolve();
let selectionQueue = Promise.resolve();
const boardOrigin = document.querySelector('meta[name=dfd-board-origin]')?.content ?? 'http://127.0.0.1:47801';
let windowId;
if (window.chrome?.webview) {
  const url = new URL(location.href);
  const launchId = url.searchParams.get('dfd-window');
  if (launchId) {
    sessionStorage.setItem('dfd-window', launchId);
    url.searchParams.delete('dfd-window');
    history.replaceState(null, '', url);
  }
  windowId = launchId ?? sessionStorage.getItem('dfd-window');
}
let windowConnected = false;

function updateWindowTitle() {
  if (windowId && windowConnected) {
    const title = document.title.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim();
    api('/api/window-title', { viewer: windowId, title }).catch(console.error);
  }
}
if (windowId) {
  new MutationObserver(updateWindowTitle).observe(document.querySelector('title'), { childList: true });
}

function currentRoute() {
  const match = /^#\/pass\/([a-f0-9]{12})(?:\/(.*))?$/.exec(location.hash);
  let item;
  try { item = match?.[2] && decodeURIComponent(match[2]); } catch {}
  return { id: match?.[1], item };
}

function setPasses(records) {
  passes = records.sort((a, b) => b.lastShownAt.localeCompare(a.lastShownAt));
  dismissed = new Map(passes.filter(pass => dismissed.get(pass.id) === recentTime(pass))
    .map(pass => [pass.id, recentTime(pass)]));
}

function drawSidebar() {
  renderSidebar(passes, state, currentRoute().id, dismissed, {
    update: updateState, reorder: reorderProjects, preference: changePreference, dismiss,
  });
}

function setStatus(message = () => '') {
  localized(sidebarStatus, node => { node.textContent = message(); });
}

function saveState(change) {
  stateQueue = stateQueue.then(async () => {
    const saved = await api('/api/state', change);
    // A reorder, fold or language switch made while this request was pending is already visible.
    state = { ...saved, ...Object.fromEntries(['order', 'header', 'language', 'theme', 'recentCount', 'sort', 'sidebarWidth', 'resolvedTheme', 'screenSizes', 'versionHistory'].map(field => [field, state[field]])) };
    if (change.field === 'theme') {
      state.resolvedTheme = (await api('/api/state')).resolvedTheme;
      applyTheme();
    }
    setStatus();
    drawSidebar();
  }).catch(() => { setStatus(() => t('saveStateFailed')); });
}

function updateState(field, key, enabled) {
  saveState({ field, key, enabled });
}

function reorderProjects(value) {
  state = { ...state, order: value };
  drawSidebar();
  saveState({ field: 'order', value });
}

const textLabels = () => ({ saved: t('textSaved'), notSaved: t('textNotSaved') });

function applyLanguage(setting) {
  state = { ...state, language: setting };
  setLanguage(resolveLanguage(setting, navigator.languages));
  drawSidebar();
  refitHeader();
  boardFrame()?.frame.contentWindow.postMessage({ type: 'dfd-labels', labels: textLabels() }, boardOrigin);
}

function foldHeader(value) {
  state = { ...state, header: value };
  saveState({ field: 'header', value });
}
async function openRoute(updateWatch = true, refresh = false, loadedPass) {
  const version = ++routeVersion;
  if (!location.hash) {
    const mostRecent = passes.find(pass => !pass.imported && availableBoard(pass));
    if (mostRecent) history.replaceState(null, '', route(mostRecent.id));
  }
  const { id, item } = currentRoute();
  openId = id;
  drawSidebar();
  if (!id) {
    if (passes.length) displayMessage(() => t('selectPass'));
    else displayFirstRun();
    if (updateWatch) api('/api/watch', { id: null }).catch(console.error);
    return;
  }
  try {
    const pass = loadedPass ?? await api('/api/pass/' + id);
    if (version === routeVersion) {
      if (!refresh || !reloadOpenBoard(pass)) displayPass(pass, item);
      const board = boardFrame();
      if (board?.version) board.frame.addEventListener('load', () => reportOpened(board), { once: true });
      if (updateWatch) api('/api/watch', { id }).catch(console.error);
    }
  } catch (error) {
    if (version === routeVersion) {
      displayMessage(() => serverText(error.message));
      if (updateWatch) api('/api/watch', { id: null }).catch(console.error);
    }
  }
}

function reportOpened(board = boardFrame()) {
  if (board?.version && !board.archive && board === boardFrame() && document.hasFocus() && !document.hidden) {
    api('/api/pass/' + board.id + '/opened', { version: board.version }).catch(console.error);
  }
}
// Tells the server that the open pass has been looked at, so the next show of it counts as an update.
function reportSeen(present = document.hasFocus()) {
  const pass = passes.find(pass => pass.id === openId);
  if (!present || document.hidden || !pass?.mark || pass.imported || pass.seen || staysUnread(pass)) return;
  pass.seen = true;
  api('/api/pass/' + pass.id + '/seen', {}).catch(console.error);
}
function staysUnread(pass) {
  return pass.mark === 'unread' && pass.id === keptUnread;
}
async function markUnread(pass, unread) {
  // The list can be replaced while the menu is open.
  pass = passes.find(entry => entry.id === pass.id) ?? pass;
  if (!unread) {
    clearStamp(pass);
    drawSidebar();
    return;
  }
  const card = () => document.querySelector(`.recent-cards [data-pass-id="${pass.id}"]`);
  // Search includes older and dismissed boards that aren't in Recent.
  const pull = !recentForSidebar(passes, state, dismissed).cards.includes(pass);
  if (pass.id === openId) keptUnread = pass.id;
  pass.mark = 'unread';
  delete pass.seen;
  let failed = false;
  try { await api('/api/pass/' + pass.id + '/unread', { pull }); } catch { failed = true; }
  await refreshPasses();
  setStatus(failed ? () => t('saveStateFailed') : undefined);
  card()?.scrollIntoView({ block: 'nearest' });
}
function clearStamp(pass) {
  delete pass.mark;
  api('/api/pass/' + pass.id + '/left', {}).catch(console.error);
}
function dismissActive(id) {
  if (!id || id !== currentRoute().id) return;
  if (document.querySelector('dialog[open], [role=dialog], [role=menu]:not([hidden])')) return;
  const recent = recentForSidebar(passes, state, dismissed);
  const card = activeCardToDismiss(recent, id);
  if (card) dismiss([card], recent.cards);
}
function dismiss(cards, recent = recentForSidebar(passes, state, dismissed).cards) {
  const { id } = currentRoute();
  dismissCards(cards, dismissed);
  if (cards.some(card => card.id === id)) {
    const next = nextRecentCard(recent, id);
    // Dismissing preserves the badge. Normal navigation marks the previous board as read.
    resetSearch();
    keptUnread = undefined;
    importReturn = '#/select';
    history.replaceState(null, '', next ? route(next.id) : '#/select');
    openRoute();
    reportSeen();
    document.querySelector('.recent-cards .pass-row.active')?.scrollIntoView({ block: 'nearest' });
  } else {
    drawSidebar();
  }
  try {
    localStorage.setItem(dismissalKey, JSON.stringify([...dismissed]));
    setStatus();
  } catch {
    setStatus(() => t('saveStateFailed'));
  }
}
// Leaving the window counts as leaving the open board. While focus is inside the board's frame
// this page gets no blur event, so compare the focus instead.
let present = document.hasFocus();
setInterval(() => {
  const left = present && !document.hasFocus();
  present = document.hasFocus();
  reportSeen();
  const pass = left && passes.find(pass => pass.id === openId);
  if (!pass?.mark || !pass.seen || pass.imported) return;
  clearStamp(pass);
  drawSidebar();
}, 500);
window.addEventListener('focus', () => {
  reportOpened();
  reportSeen(true);
});

function backToPass() {
  const { id, item } = currentRoute();
  if (boardFrame()?.imported) {
    location.hash = importReturn;
    return;
  }
  if (id && item) location.hash = route(id);
}

const navigation = localized(document.querySelector('#pass-navigation'), node => node.setAttribute('aria-label', t('passes')));
// Only an explicit Project or Feed selection restores a card. Leave normal link navigation intact.
navigation.addEventListener('click', async event => {
  const link = event.target.closest('.pass-tree .pass-link');
  if (!link || event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  const id = link.closest('.pass-row').dataset.passId;
  const card = () => navigation.querySelector(`.recent:not(.board-results) [data-pass-id="${id}"]`);
  if (!card()) {
    try {
      await api('/api/pass/' + id + '/recent', {});
    } catch {
      setStatus(() => t('saveStateFailed'));
      return;
    }
    await refreshPasses();
    if (currentRoute().id !== id) return;
  }
  card()?.scrollIntoView({ block: 'nearest' });
});
const search = localized(document.querySelector('#board-search'), node => {
  node.placeholder = t('searchBoards');
  node.setAttribute('aria-label', node.placeholder);
});
const clearSearch = localized(document.querySelector('#clear-search'), node => {
  node.title = t('clearSearch');
  node.setAttribute('aria-label', node.title);
});
function resetSearch() {
  search.value = '';
  clearSearch.hidden = true;
}
search.oninput = () => {
  clearSearch.hidden = !search.value;
  drawSidebar();
};
clearSearch.onclick = () => {
  resetSearch();
  search.focus();
  drawSidebar();
};
search.onkeydown = event => {
  if (event.isComposing) {
    event.stopPropagation();
    return;
  }
  if (event.key === 'Escape') {
    event.preventDefault();
    clearSearch.click();
  } else if (event.key === 'ArrowDown' || event.key === 'Enter') {
    const result = document.querySelector('.board-results .pass-link');
    if (!result) return;
    event.preventDefault();
    if (event.key === 'Enter') result.click();
    else result.focus();
  }
};
function changePreference(field, value) {
  state = { ...state, [field]: value };
  setPagePreferences(state);
  if (field === 'language') applyLanguage(value);
  if (field === 'theme') {
    applyTheme();

  }
  drawSidebar();
  saveState({ field, value });
}
function applyTheme() {
  document.documentElement.dataset.theme = state.theme === 'system' ? state.resolvedTheme : state.theme;
  sendBoardTheme(document.documentElement.dataset.theme);
}
wireSettings(() => state, changePreference);
const resizePanel = wirePanelResize(() => state, changePreference);
window.addEventListener('focus', async () => {
  if (state.theme !== 'system') return;
  try {
    state.resolvedTheme = (await api('/api/state')).resolvedTheme;
    applyTheme();
    drawSidebar();
  } catch (error) { console.error(error); }
});
const contextMenu = wireContextMenu(() => ({ passes, state, id: currentRoute().id }), async () => {
  state = await api('/api/state');
  await refreshPasses();
}, updateState, markUnread);
function changeRoute(oldURL, loadedPass) {
  const left = passes.find(pass => pass.id === openId && pass.id !== currentRoute().id);
  if (!left?.imported && passes.some(pass => pass.id === currentRoute().id && pass.imported)) {
    importReturn = new URL(oldURL).hash;
  }
  if (left?.mark && !left.imported && !staysUnread(left)) clearStamp(left);
  if (left) keptUnread = undefined;
  openRoute(true, false, loadedPass);
  reportSeen();
}
window.addEventListener('hashchange', event => changeRoute(event.oldURL));
for (const type of ['pointerdown', 'wheel', 'keydown']) {
  window.addEventListener(type, event => {
    if (!event.isTrusted) return;
    cancelFrameRestore(boardFrame());
    reportSeen(true);
  }, { capture: true, passive: true });
}
window.addEventListener('keydown', event => {
  if (event.isTrusted && !event.defaultPrevented && !event.isComposing &&
      event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey && event.key.toLowerCase() === 'w' &&
      !event.target.closest?.('input,textarea,select,[contenteditable],[role=textbox]')) {
    event.preventDefault();
    if (!event.repeat) dismissActive(openId);
    return;
  }
  if (event.key === 'Escape' && !event.defaultPrevented) {
    if (pageComparison()) event.preventDefault();
    else backToPass();
  }
  if (!event.defaultPrevented && stepFromKey(bracketDirection(event))) event.preventDefault();
});
function stepFromKey(direction) {
  return direction && !document.querySelector('dialog[open],.context-menu') && stepPage(direction);
}
const fileDrag = wireFileDrop(() => {
  resetSearch();
  return refreshPasses();
}, setStatus);
window.addEventListener('message', async event => {
  if (pageComparison(event, fileDrag)) return;
  const board = boardFrame();
  if (!board || event.origin !== boardOrigin || event.source !== board.frame.contentWindow) return;
  const { type, question, option, text, url } = event.data ?? {};
  if (event.data?.load !== board.load) return;
  if (type === 'dfd-file-drag') return fileDrag(event.data, board);
  if (board.imported) {
    if (type === 'dfd-escape') {
      if (document.querySelector('.context-menu')) contextMenu.close();
      else backToPass();
    }
    if (type === 'dfd-import-link' && typeof url === 'string') {
      const link = URL.parse(url);
      if (link && ['https:', 'http:'].includes(link.protocol) && ![location.origin, boardOrigin].includes(link.origin)) {
        api('/api/open-external', { url: link.href }).catch(console.error);
      }
    }
    return;
  }
  if (type === 'dfd-dismiss') {
    if (document.activeElement === board.frame && navigator.userActivation?.isActive) dismissActive(board.id);
    return;
  }
  if (type === 'dfd-copy-png') {
    const port = event.ports[0];
    if (!port) return;
    const { png } = event.data;
    try {
      if (board.archive || document.activeElement !== board.frame || !document.hasFocus() ||
          !navigator.userActivation?.isActive || !(png instanceof Blob) ||
          png.type !== 'image/png' || !png.size || png.size > 50_000_000) {
        return port.postMessage(false);
      }
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
      port.postMessage(true);
    } catch {
      port.postMessage(false);
    } finally {
      port.close();
    }
    return;
  }
  if (type === 'dfd-step' && [1, -1].includes(event.data.direction)) return stepFromKey(event.data.direction);
  if (type === 'dfd-scroll') {
    const { x, y, target, maxY } = event.data;
    board.scroll = { x, y, target, maxY };
    return;
  }
  if (type === 'dfd-scroll-restored') return revealFrame(board, event.data.finished === true);
  if (board.archive && ['dfd-select', 'dfd-text', 'dfd-open-external', 'dfd-explorer'].includes(type)) return;
  if (type === 'dfd-close-menu') {
    reportSeen(true);
    return contextMenu.close();
  }
  if (type === 'dfd-context') {
    const pass = passes.find(pass => pass.id === board.id);
    const rect = board.frame.getBoundingClientRect();
    const scale = board.scale ?? 1;
    if (pass) contextMenu.open(pass, pass.project, rect.left + scale * Number(event.data.x || 0), rect.top + scale * Number(event.data.y || 0));
    return;
  }
  if (type === 'dfd-fit') return setBoardFit(event.data);
  if (type === 'dfd-escape') return pageComparison() || backToPass();
  if (type === 'dfd-open-external') {
    api('/api/open-external', { url }).catch(error => console.error('Could not open the external link:', error));
    return;
  }
  if (type === 'dfd-explorer') {
    if (!navigator.userActivation?.isActive || typeof event.data.id !== 'string') return;
    const { id } = event.data;
    const reply = error => {
      if (board === boardFrame()) {
        event.source.postMessage({ type: 'dfd-explorer-result', id, error }, boardOrigin);
      }
    };
    api('/api/pass/' + board.id + '/explorer', { item: board.item, id })
      .then(() => reply(''), error => reply(serverText(error.message)));
    return;
  }
  if (type !== 'dfd-restore' && type !== 'dfd-select' && type !== 'dfd-text') return;
  if (type === 'dfd-restore') restorePageScroll(board);
  const load = board.load;
  const archive = board.archive;
  selectionQueue = selectionQueue.then(async () => {
    const url = '/api/pass/' + board.id + '/selections';
    const result = type === 'dfd-restore'
      ? await api(url + '?item=' + encodeURIComponent(board.item) + (archive ? '&version=' + encodeURIComponent(archive) : ''))
      : await api(url, { item: board.item, question, ...(type === 'dfd-text' ? { text } : { option }) });
    if (board === boardFrame() && load === board.load) {
      event.source.postMessage({ type: 'dfd-selections', labels: textLabels(), ...result }, boardOrigin);
      if (type === 'dfd-restore') {
        reportOpened(board);
        sendBoardTheme(document.documentElement.dataset.theme);
      }
    }
  }).catch(error => {
    console.error('Could not load or save selections:', error);
    if (type === 'dfd-text' && board === boardFrame() && load === board.load) event.source.postMessage({ type: 'dfd-text-failed', question }, boardOrigin);
  });
});

try {
  const [result, saved] = await Promise.all([api('/api/passes'), api('/api/state')]);
  setPasses([...result.passes, ...(result.imports ?? [])]);
  state = saved;
  setPagePreferences(state);
  resizePanel();
  applyTheme();
  setHeaderFold(state.header === 'compact', foldHeader);
  applyLanguage(state.language);
  await openRoute();
} catch (error) {
  setStatus(() => serverText(error.message));
}

const events = new EventSource('/api/events' + (windowId ? '?viewer=' + encodeURIComponent(windowId) : ''));
setInterval(drawSidebar, 60_000);
let serverVersion;
events.addEventListener('hello', event => {
  const { version } = JSON.parse(event.data);
  if (serverVersion === undefined) serverVersion = version;
  else if (version !== serverVersion) {
    events.close();
    location.reload();
  }
});
events.addEventListener('open', () => {
  windowConnected = true;
  updateWindowTitle();
  api('/api/watch', { id: currentRoute().id ?? null }).catch(console.error);
});
events.addEventListener('error', () => { windowConnected = false; });
events.addEventListener('reload', event => {
  if (currentRoute().id === JSON.parse(event.data).id) openRoute(false, true);
});
events.addEventListener('snapshot', event => {
  if (currentRoute().id === JSON.parse(event.data).id && document.querySelector('.item-grid')) openRoute(false);
});
let latestLink;
events.addEventListener('select', async event => {
  const target = JSON.parse(event.data);
  if (!windowId || Date.now() >= target.expiresAt) return;
  latestLink = target;
  // Resolve the current files before changing the hash or acknowledging the old board.
  const pass = await api('/api/pass/' + target.id).catch(() => null);
  if (latestLink !== target || Date.now() >= target.expiresAt) return;
  const action = pass ? linkedView(currentRoute(), target, pass, boardFrame()?.archive) : 'missing';
  if (action !== 'missing') {
    resetSearch();
    contextMenu.close();
    pageComparison();
    const hash = route(target.id, target.item);
    if (action === 'keep') {
      if (hash !== location.hash) history.replaceState(null, '', hash);
      drawSidebar();
      reportSeen();
    } else {
      const oldURL = location.href;
      if (hash !== location.hash) history.pushState(null, '', hash);
      changeRoute(oldURL, pass);
    }
    refreshPasses();
  }
  api('/api/selected', { viewer: windowId, token: target.token, ok: action !== 'missing' }).catch(console.error);
});
events.addEventListener('show', event => {
  const { front, ...show } = JSON.parse(event.data);
  const action = incomingShow({ viewing: currentRoute(), show });
  if (action === 'refresh') {
    // A background update can refresh the current item without counting as a view.
    if ((front || document.hasFocus()) && !document.hidden) {
      api('/api/pass/' + show.id + '/seen', { again: true }).then(refreshPasses, console.error);
    }
    openRoute(true, true);
  } else if (action === 'open') {
    location.replace(route(show.id, show.item));
  }
  refreshPasses();
});
events.addEventListener('projects', refreshPasses);
events.addEventListener('versions', event => {
  const { id } = JSON.parse(event.data);
  if (currentRoute().id === id) api('/api/pass/' + id).then(pass => {
    if (updateOpenPage(pass)) reportOpened();
  }).catch(console.error);
  refreshPasses();
});
events.addEventListener('language', event => applyLanguage(JSON.parse(event.data).language));

async function refreshPasses() {
  const version = ++passesVersion;
  try {
    const result = await api('/api/passes');
    if (version !== passesVersion) return;
    setPasses([...result.passes, ...(result.imports ?? [])]);
    const current = passes.find(pass => pass.id === currentRoute().id);
    if (current) refreshPassLabels(current);
    else if (boardFrame()?.imported && route(boardFrame().id) === location.hash) {
      location.hash = '#/select';
    }
    reportSeen();
    const board = boardFrame();
    if (current && board?.id === current.id && Boolean(board.page) !== current.page) openRoute(false);
    drawSidebar();
  } catch (error) {
    if (version === passesVersion) setStatus(() => serverText(error.message));
  }
}

new ResizeObserver(drawSidebar).observe(document.querySelector('#pass-navigation'));
