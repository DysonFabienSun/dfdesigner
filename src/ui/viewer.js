import { element, isRasterImage, itemTime, route } from './dom.js';
import { fitHint } from './fit-hint.js';
import { closeLightbox, openLightbox } from './lightbox.js';
import { displayName, subjectName } from './names.js';
import { pixelScale } from './pixel-scale.js';

const pane = document.querySelector('#pass');
let activeFrame;

function fitThumbnail(image) {
  const preview = image.parentElement;
  const { width, height } = preview.getBoundingClientRect();
  const scale = pixelScale(image.naturalWidth, image.naturalHeight, width, height);
  image.classList.toggle('pixel', scale > 0);
  image.style.width = scale ? image.naturalWidth * scale + 'px' : '';
  image.style.height = scale ? image.naturalHeight * scale + 'px' : '';
  const badge = preview.querySelector('.thumbnail-scale');
  badge.hidden = scale <= 1;
  badge.textContent = scale > 1 ? scale + '×' : '';
}

const readableTitle = 320;
let compactHeader = false;
let saveHeader = () => {};

function labelFold(button) {
  button.setAttribute('aria-label', compactHeader ? 'Expand header' : 'Collapse header');
  button.title = button.getAttribute('aria-label');
  button.setAttribute('aria-expanded', !compactHeader);
}

// The fold only switches a class, so the header, strip and board are not rebuilt.
export function setHeaderFold(compact, save = saveHeader) {
  compactHeader = compact;
  saveHeader = save;
  pane.classList.toggle('header-compact', compact);
  const button = pane.querySelector('.header-fold');
  if (button) labelFold(button);
}

// A crowded compact row gives up the project, then the time, to keep the title readable.
// A title longer than this truncates beside them.
function fitHeader(heading) {
  if (!heading) return;
  heading.classList.remove('drop-project', 'drop-time');
  if (!compactHeader) return;
  const title = heading.querySelector('h1');
  for (const name of ['drop-project', 'drop-time']) {
    if (title.clientWidth >= Math.min(title.scrollWidth, readableTitle)) break;
    heading.classList.add(name);
  }
}

const headerObserver = new ResizeObserver(([{ target }]) => fitHeader(target));

const thumbnailObserver = new ResizeObserver(([{ target }]) => {
  target.querySelectorAll('.thumbnail-raster').forEach(fitThumbnail);
});

export function boardFrame() {
  return activeFrame;
}

export function setBoardFit(fit) {
  if (!activeFrame) return;
  const { fitEdge, fitBadge } = activeFrame;
  const { show, label, title } = fitHint(fit);
  fitBadge.textContent = label;
  fitBadge.title = title;
  fitBadge.hidden = !show;
  fitEdge.style.right = Number.isInteger(fit.scrollbar) ? fit.scrollbar + 'px' : '';
  fitEdge.hidden = !show;
  fitHeader(pane.querySelector('.pass-header'));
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

function header(pass, backLabel, shown) {
  const heading = element('header', 'pass-header');
  const labels = element('div', 'pass-labels');
  const breadcrumb = element('div', 'breadcrumb', [pass.project, subjectName(pass.subject)].filter(Boolean).join(' / '));
  breadcrumb.title = breadcrumb.textContent;
  labels.append(breadcrumb);
  const title = element('h1', '', displayName(pass.title).text);
  title.title = title.textContent;
  labels.append(title);
  // One button for both states: the full path when expanded, "Copy path" when compact.
  const copy = element('button', 'pass-path');
  copy.title = 'Copy folder path';
  const fullPath = element('span', 'path-full', pass.path);
  const shortPath = element('span', 'path-short', 'Copy path');
  shortPath.title = pass.path;
  copy.append(fullPath, shortPath);
  copy.onclick = async () => {
    await navigator.clipboard.writeText(pass.path);
    fullPath.textContent = shortPath.textContent = 'Copied';
    setTimeout(() => {
      fullPath.textContent = pass.path;
      shortPath.textContent = 'Copy path';
    }, 900);
  };
  labels.append(copy);
  if (pass.notice) {
    const notice = element('p', 'pass-notice', pass.notice);
    notice.title = pass.notice;
    labels.append(notice);
  }
  const time = shown && itemTime(shown, 'item-time');
  if (time) labels.append(time);
  heading.append(labels);
  if (backLabel) {
    const back = element('a', 'back', backLabel);
    back.href = route(pass.id);
    heading.append(back);
  }
  const fold = element('button', 'header-fold');
  fold.type = 'button';
  labelFold(fold);
  fold.onclick = () => {
    setHeaderFold(!compactHeader);
    saveHeader(compactHeader ? 'compact' : 'expanded');
  };
  heading.append(fold);
  return heading;
}

// Small raster images get the whole-number scale once loaded; the preview box must be observed.
function rasterPreview(preview, image) {
  image.classList.add('thumbnail-raster');
  image.onload = () => fitThumbnail(image);
  const badge = element('span', 'thumbnail-scale');
  badge.hidden = true;
  preview.append(badge);
}

function singleImage(pass, item) {
  const link = element('a', 'single-image');
  link.href = route(pass.id, item.file);
  const image = media(pass, item);
  link.append(image);
  if (isRasterImage(item)) rasterPreview(link, image);
  return link;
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
    if (isRasterImage(item)) rasterPreview(preview, itemPreview);
  }
  const link = element('a', 'tile-title', item.title);
  link.href = route(pass.id, item.file);
  link.title = item.title;
  if (compact || item.kind !== 'video') preview.onclick = () => link.click();
  const caption = element('div', 'tile-caption');
  caption.append(link);
  const time = itemTime(item, 'tile-time');
  if (time) caption.append(time);
  card.append(preview, caption);
  return card;
}

function clearPane() {
  closeLightbox();
  thumbnailObserver.disconnect();
  headerObserver.disconnect();
  activeFrame = undefined;
  document.title = 'DFDesigner';
}

export function displayMessage(message) {
  clearPane();
  pane.replaceChildren(element('p', 'empty', message));
}

// Shown while no pass is registered.
export function displayFirstRun() {
  clearPane();
  const request = 'Show me two layout options in DFDesigner.';
  const view = element('section', 'first-run');
  view.append(element('h1', '', 'Nothing to show yet'));
  view.append(element('p', '', 'HTML pages, images, GIFs and videos from your agent open here. Ask it for something, for example:'));
  const example = element('div', 'first-run-request');
  const copy = element('button', '', 'Copy');
  copy.type = 'button';
  copy.onclick = async () => {
    await navigator.clipboard.writeText(request);
    copy.textContent = 'Copied';
    setTimeout(() => { copy.textContent = 'Copy'; }, 900);
  };
  example.append(element('span', '', request), copy);
  view.append(example);
  pane.replaceChildren(view);
}

export function displayPass(pass, itemName) {
  clearPane();
  document.title = 'DFDesigner — ' + displayName(pass.title).text;
  const boards = pass.items.filter(item => item.kind === 'html');
  const board = boards.length === 1 ? boards[0] : undefined;
  const requested = pass.items.find(item => item.file.toLowerCase() === itemName?.toLowerCase());
  const lightboxItem = requested?.kind === 'image' ? requested : undefined;
  const focused = requested === board || lightboxItem ? undefined : requested;
  const onlyImage = pass.items.length === 1 && pass.items[0].kind === 'image' ? pass.items[0] : undefined;
  const heading = header(pass, focused && (board ? 'Back to board' : 'Back to grid'), focused ?? board ?? onlyImage);
  pane.replaceChildren(heading);
  headerObserver.observe(heading);
  if (pass.missing || !pass.items.length) {
    pane.append(element('p', 'empty', pass.missing ? 'Pass folder is missing.' : 'No viewable files in this folder.'));
  } else if (focused || board) {
    if (!focused && pass.items.length > 1) {
      const strip = element('nav', 'side-items');
      strip.setAttribute('aria-label', 'Pass media');
      strip.append(...pass.items.filter(item => item !== board).map(item => tile(pass, item, true)));
      pane.append(strip);
      thumbnailObserver.observe(strip);
    }
    const full = element('div', 'full-pane');
    full.append(media(pass, focused ?? board));
    if (activeFrame) {
      const badge = element('span', 'fit-badge');
      const edge = element('span', 'fit-edge');
      badge.hidden = edge.hidden = true;
      edge.setAttribute('aria-hidden', 'true');
      heading.querySelector('.pass-labels').after(badge);
      full.append(edge);
      activeFrame.fitBadge = badge;
      activeFrame.fitEdge = edge;
    }
    pane.append(full);
  } else if (onlyImage) {
    const full = element('div', 'full-pane');
    full.append(singleImage(pass, onlyImage));
    pane.append(full);
    thumbnailObserver.observe(full);
  } else {
    const grid = element('div', 'item-grid');
    grid.classList.toggle('two-items', pass.items.length === 2);
    grid.append(...pass.items.map(item => tile(pass, item)));
    pane.append(grid);
    thumbnailObserver.observe(grid);
  }
  if (lightboxItem && !pass.missing) openLightbox(pass, lightboxItem);
}
