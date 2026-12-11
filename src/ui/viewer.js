import { element, route } from './dom.js';

const pane = document.querySelector('#pass');
let activeFrame;

export function boardFrame() {
  return activeFrame;
}

function media(pass, item, miniature = false) {
  const url = item.url;
  if (item.kind === 'html') {
    const frame = element('iframe', miniature ? 'live-preview' : 'board-frame');
    frame.title = item.title;
    frame.setAttribute('sandbox', 'allow-scripts allow-same-origin');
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

const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// When the item was first generated, e.g. "9 Dec 13:24" (year added outside the current year).
function itemTime(item, className) {
  if (!item.firstSeenAt) return null;
  const time = new Date(item.firstSeenAt);
  const pad = value => String(value).padStart(2, '0');
  const year = time.getFullYear() === new Date().getFullYear() ? '' : ' ' + time.getFullYear();
  const label = element('time', className,
    `${time.getDate()} ${monthNames[time.getMonth()]}${year} ${pad(time.getHours())}:${pad(time.getMinutes())}`);
  label.dateTime = item.firstSeenAt;
  label.title = 'First generated ' + time.toLocaleString();
  return label;
}

function header(pass, backLabel, shown) {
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
  const time = shown && itemTime(shown, 'item-time');
  if (time) labels.append(time);
  heading.append(labels);
  if (backLabel) {
    const back = element('a', 'back', backLabel);
    back.href = route(pass.id);
    heading.append(back);
  }
  return heading;
}

function tile(pass, item, compact = false) {
  const card = element('article', 'tile');
  const preview = element('div', 'thumbnail');
  if (item.snapshot) {
    const snapshot = element('img');
    snapshot.alt = item.title;
    snapshot.onerror = () => snapshot.replaceWith(media(pass, item, true));
    snapshot.src = item.snapshot;
    preview.append(snapshot);
  } else {
    const itemPreview = media(pass, item, true);
    if (compact && item.kind === 'video') itemPreview.controls = false;
    preview.append(itemPreview);
  }
  const link = element('a', 'tile-title', item.title);
  link.href = route(pass.id, item.file);
  if (compact || item.kind !== 'video') preview.onclick = () => link.click();
  const caption = element('div', 'tile-caption');
  caption.append(link);
  const time = itemTime(item, 'tile-time');
  if (time) caption.append(time);
  card.append(preview, caption);
  return card;
}

let lightbox;

function closeLightbox() {
  if (!lightbox) return;
  lightbox.root.remove();
  lightbox = undefined;
  for (const node of document.body.children) node.inert = false;
}

// Full-window viewer for the pass's image items; the route keeps pointing at the image shown.
function openLightbox(pass, item) {
  const images = pass.items.filter(entry => entry.kind === 'image');
  const root = element('div', 'lightbox');
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'Image viewer');
  root.tabIndex = -1;

  const bar = element('div', 'lightbox-bar');
  const name = element('span', 'lightbox-name');
  let time = element('span');
  const close = element('button', 'lightbox-close', '×');
  close.title = 'Close';
  close.setAttribute('aria-label', 'Close');
  bar.append(name, time, close);

  const stage = element('div', 'lightbox-stage');
  const image = element('img');
  stage.append(image);

  const previous = element('button', 'lightbox-nav previous', '‹');
  const next = element('button', 'lightbox-nav next', '›');
  previous.title = 'Previous image';
  next.title = 'Next image';
  previous.hidden = next.hidden = images.length < 2;

  const counter = element('div', 'lightbox-counter');
  const input = element('input');
  input.type = 'text';
  input.inputMode = 'numeric';
  input.setAttribute('aria-label', 'Image number');
  input.style.width = String(images.length).length + 1 + 'ch';
  counter.append(input, element('span', '', '/ ' + images.length));
  root.append(bar, stage, previous, next, counter);

  let index = images.indexOf(item);
  function show(position) {
    index = (position + images.length) % images.length;
    const current = images[index];
    image.src = current.url;
    image.alt = current.title;
    name.textContent = current.file;
    name.title = current.file;
    const label = itemTime(current, 'lightbox-time') ?? element('span');
    time.replaceWith(label);
    time = label;
    input.value = index + 1;
    const target = route(pass.id, current.file);
    if (location.hash !== target) history.replaceState(null, '', target);
  }

  const exit = () => { location.hash = route(pass.id); };
  close.onclick = exit;
  root.onclick = event => { if (event.target === root || event.target === stage) exit(); };
  previous.onclick = () => show(index - 1);
  next.onclick = () => show(index + 1);
  input.onchange = () => {
    const number = Number.parseInt(input.value, 10);
    if (Number.isNaN(number)) input.value = index + 1;
    else show(Math.min(Math.max(number, 1), images.length) - 1);
  };
  input.onfocus = () => input.select();

  for (const node of document.body.children) node.inert = true;
  document.body.append(root);
  lightbox = { root, step: offset => show(index + offset) };
  show(index);
  root.focus();
}

window.addEventListener('keydown', event => {
  if (!lightbox || event.defaultPrevented || event.target instanceof HTMLInputElement) return;
  if (event.key === 'ArrowLeft') lightbox.step(-1);
  else if (event.key === 'ArrowRight') lightbox.step(1);
  else return;
  event.preventDefault();
});

export function displayMessage(message) {
  closeLightbox();
  activeFrame = undefined;
  document.title = 'DFDesigner';
  pane.replaceChildren(element('p', 'empty', message));
}

export function displayPass(pass, itemName) {
  closeLightbox();
  activeFrame = undefined;
  document.title = 'DFDesigner — ' + pass.title;
  const boards = pass.items.filter(item => item.kind === 'html');
  const board = boards.length === 1 ? boards[0] : undefined;
  const requested = pass.items.find(item => item.file.toLowerCase() === itemName?.toLowerCase());
  const lightboxItem = requested?.kind === 'image' ? requested : undefined;
  const focused = requested === board || lightboxItem ? undefined : requested;
  pane.replaceChildren(header(pass, focused && (board ? 'Back to board' : 'Back to grid'), focused ?? board));
  if (pass.missing || !pass.items.length) {
    pane.append(element('p', 'empty', pass.missing ? 'Pass folder is missing.' : 'No viewable files in this folder.'));
  } else if (focused || board) {
    if (!focused && pass.items.length > 1) {
      const strip = element('nav', 'side-items');
      strip.setAttribute('aria-label', 'Pass media');
      strip.append(...pass.items.filter(item => item !== board).map(item => tile(pass, item, true)));
      pane.append(strip);
    }
    const full = element('div', 'full-pane');
    full.append(media(pass, focused ?? board));
    pane.append(full);
  } else {
    const grid = element('div', 'item-grid');
    grid.append(...pass.items.map(item => tile(pass, item)));
    pane.append(grid);
  }
  if (lightboxItem && !pass.missing) openLightbox(pass, lightboxItem);
}
