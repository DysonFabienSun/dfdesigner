import { api, element } from './dom.js';
import { renderSidebar } from './sidebar.js';

const passPane = document.querySelector('#pass');
const showHidden = document.querySelector('#show-hidden');
const sidebarStatus = document.querySelector('#sidebar-status');
let passes = [];
let state = { starred: [], hidden: [], expanded: [] };
let routeVersion = 0;
let stateQueue = Promise.resolve();

function currentRoute() {
  const match = /^#\/pass\/([a-f0-9]{12})(?:\/(.*))?$/.exec(location.hash);
  let item;
  try { item = match?.[2] && decodeURIComponent(match[2]); } catch {}
  return { id: match?.[1], item };
}

function drawSidebar() {
  renderSidebar(passes, state, currentRoute().id, showHidden.checked, updateState);
}

function updateState(field, key, enabled) {
  stateQueue = stateQueue.then(async () => {
    state = await api('/api/state', { field, key, enabled });
    sidebarStatus.textContent = '';
    drawSidebar();
  }).catch(() => { sidebarStatus.textContent = 'Could not save sidebar state.'; });
}

async function openRoute() {
  const version = ++routeVersion;
  const { id } = currentRoute();
  drawSidebar();
  if (!id) {
    passPane.replaceChildren(element('p', 'empty', 'Select a pass.'));
    return;
  }
  try {
    const pass = await api('/api/pass/' + id);
    if (version === routeVersion) passPane.replaceChildren(element('p', 'empty', pass.title));
  } catch (error) {
    if (version === routeVersion) passPane.replaceChildren(element('p', 'empty', error.message));
  }
}

showHidden.onchange = drawSidebar;
window.addEventListener('hashchange', openRoute);

try {
  const [result, saved] = await Promise.all([api('/api/passes'), api('/api/state')]);
  passes = result.passes;
  state = saved;
  await openRoute();
} catch (error) {
  sidebarStatus.textContent = error.message;
}
