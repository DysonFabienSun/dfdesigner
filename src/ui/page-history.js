import { element } from './dom.js';
import { localized, t } from './i18n.js';
import { ago } from './names.js';

const svgNamespace = 'http://www.w3.org/2000/svg';

function drawing(kind, direction) {
  const svg = document.createElementNS(svgNamespace, 'svg');
  const width = kind === 'arrow' ? 7 : 5;
  svg.setAttribute('viewBox', `0 0 ${width} 12`);
  svg.setAttribute('width', width);
  svg.setAttribute('height', 12);
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('page-' + kind);
  const path = document.createElementNS(svgNamespace, 'path');
  path.setAttribute('d', kind === 'arrow'
    ? (direction < 0 ? 'M6 1 1 6l5 5' : 'm1 1 5 5-5 5')
    : (direction < 0 ? 'M4.5 1H1v10h3.5' : 'M.5 1H4v10H.5'));
  svg.append(path);
  return svg;
}

function historyButton(direction, step) {
  const label = direction < 0 ? 'olderArrow' : 'newerArrow';
  const button = localized(element('button'), node => {
    node.title = t(label);
    node.setAttribute('aria-label', node.title);
  });
  button.setAttribute('aria-keyshortcuts', direction < 0 ? '[' : ']');
  const arrow = drawing('arrow', direction);
  const bracket = drawing('bracket', direction);
  button.append(...(direction < 0 ? [arrow, bracket] : [bracket, arrow]));
  button.onclick = () => step(direction);
  return button;
}

export function createPageHistory(initial, navigate, onSelection) {
  const group = element('div', 'page-history');
  const joined = element('div', 'page-history-joined');
  const tag = element('span', 'page-version-tag');
  const age = element('span', 'page-version-age');
  const status = localized(element('span', 'page-older'), node => { node.textContent = t('olderVersion'); });
  let versions = initial;
  let archive;
  let enabled = true;
  const selected = () => archive ? versions.findIndex(version => version.id === archive) : versions.length - 1;

  function render() {
    const index = selected();
    group.hidden = !enabled || !versions.length;
    previous.disabled = index <= 0;
    next.disabled = index < 0 || index >= versions.length - 1;
    status.hidden = !archive;
    const version = versions[index];
    onSelection(version, versions.at(-1));
    tag.textContent = version?.tag ?? '';
    localized(age, node => { node.textContent = version ? ' · ' + ago(version.savedAt, Date.now()) : ''; });
  }
  function step(direction) {
    if (group.hidden) return false;
    const index = selected() + direction;
    if (index < 0 || index >= versions.length) return false;
    archive = index === versions.length - 1 ? undefined : versions[index].id;
    navigate(archive);
    render();
    return true;
  }
  const previous = historyButton(-1, step);
  const next = historyButton(1, step);
  const text = element('span', 'page-version');
  text.append(tag, age);
  joined.append(previous, text, next);
  group.append(status, joined);
  render();
  return {
    group, step,
    show(value) { enabled = value; render(); },
    update(value) {
      versions = value;
      if (archive && !versions.some(version => version.id === archive)) {
        archive = undefined;
        navigate();
      }
      render();
    },
  };
}

export function frameScroll(frame, scroll, type = 'dfd-scroll-to') {
  if (!scroll) return;
  frame.contentWindow.postMessage({ type, ...scroll }, new URL(frame.src).origin);
}

export function bracketDirection(event) {
  if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey ||
      event.target?.closest?.('input:not([type=checkbox]):not([type=radio]),textarea,[contenteditable],select,[role=textbox]')) return 0;
  return event.code === 'BracketLeft' ? -1 : event.code === 'BracketRight' ? 1 : 0;
}
