import { element, route } from './dom.js';

const pane = document.querySelector('#pass');
let activeFrame;

export function boardFrame() {
  return activeFrame;
}

function media(pass, item, miniature = false) {
  const url = '/p/' + pass.id + '/' + encodeURIComponent(item.file);
  if (item.kind === 'html') {
    const frame = element('iframe', miniature ? 'live-preview' : 'board-frame');
    frame.title = item.title;
    frame.setAttribute('sandbox', 'allow-scripts');
    if (miniature) {
      frame.tabIndex = -1;
      frame.setAttribute('aria-hidden', 'true');
    } else {
      activeFrame = { frame, id: pass.id, item: item.file };
    }
    frame.src = url;
    return frame;
  }
  if (item.kind === 'video') {
    const video = element('video');
    video.src = url;
    video.controls = true;
    video.muted = true;
    video.preload = 'metadata';
    video.setAttribute('aria-label', item.title);
    return video;
  }
  const image = element('img');
  image.src = url;
  image.alt = item.title;
  return image;
}

function header(pass, focused) {
  const heading = element('header', 'pass-header');
  const labels = element('div', 'pass-labels');
  labels.append(element('div', 'breadcrumb', [pass.project, pass.subject].filter(Boolean).join(' / ')));
  labels.append(element('h1', '', pass.title));
  const copy = element('button', 'pass-path', pass.path);
  copy.title = 'Copy folder path';
  copy.onclick = async () => {
    await navigator.clipboard.writeText(pass.path);
    copy.textContent = 'Copied';
    setTimeout(() => { copy.textContent = pass.path; }, 900);
  };
  labels.append(copy);
  if (pass.notice) labels.append(element('p', 'pass-notice', pass.notice));
  heading.append(labels);
  if (focused) {
    const back = element('a', 'back', 'Back to grid');
    back.href = route(pass.id);
    heading.append(back);
  }
  return heading;
}

function tile(pass, item) {
  const card = element('article', 'tile');
  const preview = element('div', 'thumbnail');
  if (item.snapshot) {
    const snapshot = element('img');
    snapshot.alt = item.title;
    snapshot.onerror = () => snapshot.replaceWith(media(pass, item, true));
    snapshot.src = '/p/' + pass.id + '/' + item.snapshot;
    preview.append(snapshot);
  } else {
    preview.append(media(pass, item, true));
  }
  const link = element('a', 'tile-title', item.title);
  link.href = route(pass.id, item.file);
  if (item.kind !== 'video') preview.onclick = () => link.click();
  card.append(preview, link);
  return card;
}

export function displayMessage(message) {
  activeFrame = undefined;
  document.title = 'DFDesigner';
  pane.replaceChildren(element('p', 'empty', message));
}

export function displayPass(pass, itemName) {
  activeFrame = undefined;
  document.title = 'DFDesigner — ' + pass.title;
  const focused = pass.items.find(item => item.file.toLowerCase() === itemName?.toLowerCase());
  const single = pass.items.length === 1 && pass.items[0].kind === 'html';
  pane.replaceChildren(header(pass, focused));
  if (pass.missing || !pass.items.length) {
    pane.append(element('p', 'empty', pass.missing ? 'Pass folder is missing.' : 'No viewable files in this folder.'));
  } else if (focused || single) {
    const full = element('div', 'full-pane');
    full.append(media(pass, focused ?? pass.items[0]));
    pane.append(full);
  } else {
    const grid = element('div', 'item-grid');
    grid.append(...pass.items.map(item => tile(pass, item)));
    pane.append(grid);
  }
}
