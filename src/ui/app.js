import { api, route } from './dom.js';
import { currentLanguage, localized, resolveLanguage, serverText, setLanguage, t } from './i18n.js';
import { incomingShow } from './incoming.js';
import { renderSidebar } from './sidebar.js';
import { boardFrame, displayFirstRun, displayMessage, displayPass, refitHeader, setBoardFit, setCtrlHeld, setHeaderFold } from './viewer.js';

const showHidden = document.querySelector('#show-hidden');
const sidebarStatus = document.querySelector('#sidebar-status');
let passes = [];
// Passes shown while another page was in front, until they are opened.
const unopened = new Set();
let state = { starred: [], hidden: [], expanded: [], order: [], header: 'expanded', language: 'system' };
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
}

function drawSidebar() {
  renderSidebar(passes, state, currentRoute().id, showHidden.checked, updateState, reorderProjects, unopened);
}

function setStatus(message = () => '') {
  localized(sidebarStatus, node => { node.textContent = message(); });
}

function saveState(change) {
  stateQueue = stateQueue.then(async () => {
    const saved = await api('/api/state', change);
    // A reorder, fold or language switch made while this request was pending is already visible.
    state = { ...saved, order: state.order, header: state.header, language: state.language };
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
async function openRoute(updateWatch = true) {
  const version = ++routeVersion;
  if (!location.hash) {
    const mostRecent = passes.find(pass => !state.hidden.includes(pass.id) && !pass.missing && !pass.empty);
    if (mostRecent) history.replaceState(null, '', route(mostRecent.id));
  }
  const { id, item } = currentRoute();
  unopened.delete(id);
  drawSidebar();
  if (!id) {
    if (passes.length) displayMessage(() => t('selectPass'));
    else displayFirstRun();
    if (updateWatch) api('/api/watch', { id: null }).catch(console.error);
    return;
  }
  try {
    const pass = await api('/api/pass/' + id);
    if (version === routeVersion) {
      displayPass(pass, item);
      if (updateWatch) api('/api/watch', { id }).catch(console.error);
    }
  } catch (error) {
    if (version === routeVersion) {
      displayMessage(() => serverText(error.message));
      if (updateWatch) api('/api/watch', { id: null }).catch(console.error);
    }
  }
}

function backToPass() {
  const { id, item } = currentRoute();
  if (id && item) location.hash = route(id);
}

localized(document.querySelector('#show-hidden-label'), node => { node.textContent = t('showHidden'); });
localized(document.querySelector('#pass-navigation'), node => node.setAttribute('aria-label', t('passes')));
const languageSwitch = localized(document.querySelector('#language'), node => {
  node.title = t('switchLanguage');
  node.setAttribute('aria-label', node.title);
});
languageSwitch.onclick = () => {
  const value = currentLanguage() === 'en' ? 'zh-CN' : 'en';
  applyLanguage(value);
  saveState({ field: 'language', value });
};
showHidden.onchange = drawSidebar;
window.addEventListener('hashchange', () => openRoute());
window.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !event.defaultPrevented) backToPass();
});
for (const type of ['keydown', 'keyup', 'pointermove']) {
  window.addEventListener(type, event => setCtrlHeld(event.ctrlKey));
}
window.addEventListener('blur', () => setCtrlHeld(false));
window.addEventListener('message', event => {
  const board = boardFrame();
  if (!board || event.origin !== boardOrigin || event.source !== board.frame.contentWindow) return;
  const { type, question, option, text, url } = event.data ?? {};
  if (type === 'dfd-fit') return setBoardFit(event.data);
  if (type === 'dfd-ctrl') return setCtrlHeld(event.data.held === true);
  if (type === 'dfd-escape') return backToPass();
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
  selectionQueue = selectionQueue.then(async () => {
    const url = '/api/pass/' + board.id + '/selections';
    const result = type === 'dfd-restore'
      ? await api(url + '?item=' + encodeURIComponent(board.item))
      : await api(url, { item: board.item, question, ...(type === 'dfd-text' ? { text } : { option }) });
    if (board === boardFrame()) event.source.postMessage({ type: 'dfd-selections', labels: textLabels(), ...result }, boardOrigin);
  }).catch(error => {
    console.error('Could not load or save selections:', error);
    if (type === 'dfd-text' && board === boardFrame()) event.source.postMessage({ type: 'dfd-text-failed', question }, boardOrigin);
  });
});

try {
  const [result, saved] = await Promise.all([api('/api/passes'), api('/api/state')]);
  setPasses(result.passes);
  state = saved;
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
  if (currentRoute().id === JSON.parse(event.data).id) openRoute(false);
});
events.addEventListener('snapshot', event => {
  if (currentRoute().id === JSON.parse(event.data).id && document.querySelector('.item-grid')) openRoute(false);
});
events.addEventListener('show', event => {
  const { front, ...show } = JSON.parse(event.data);
  const target = route(show.id, show.item);
  const action = incomingShow({
    // The page has no focus until it is clicked, even when its window is in front.
    focused: front || document.hasFocus(), sinceLoad: performance.now(), viewing: currentRoute(), show,
  });
  if (action === 'mark') unopened.add(show.id);
  else if (action === 'refresh' || location.hash === target) openRoute();
  else location.hash = target;
  refreshPasses();
});
events.addEventListener('projects', refreshPasses);
events.addEventListener('language', event => applyLanguage(JSON.parse(event.data).language));

async function refreshPasses() {
  const version = ++passesVersion;
  try {
    const result = await api('/api/passes');
    if (version !== passesVersion) return;
    setPasses(result.passes);
    drawSidebar();
  } catch (error) {
    if (version === passesVersion) setStatus(() => serverText(error.message));
  }
}
