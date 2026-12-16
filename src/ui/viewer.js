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
  labels.append(element('div', 'breadcrumb', [pass.project, subjectName(pass.subject)].filter(Boolean).join(' / ')));
  labels.append(element('h1', '', displayName(pass.title).text));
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
    if (isRasterImage(item)) {
      itemPreview.classList.add('thumbnail-raster');
      itemPreview.onload = () => fitThumbnail(itemPreview);
      const badge = element('span', 'thumbnail-scale');
      badge.hidden = true;
      preview.append(badge);
    }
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

export function displayMessage(message) {
  closeLightbox();
  thumbnailObserver.disconnect();
  activeFrame = undefined;
  document.title = 'DFDesigner';
  pane.replaceChildren(element('p', 'empty', message));
}

export function displayPass(pass, itemName) {
  closeLightbox();
  thumbnailObserver.disconnect();
  activeFrame = undefined;
  document.title = 'DFDesigner — ' + displayName(pass.title).text;
  const boards = pass.items.filter(item => item.kind === 'html');
  const board = boards.length === 1 ? boards[0] : undefined;
  const requested = pass.items.find(item => item.file.toLowerCase() === itemName?.toLowerCase());
  const lightboxItem = requested?.kind === 'image' ? requested : undefined;
  const focused = requested === board || lightboxItem ? undefined : requested;
  const heading = header(pass, focused && (board ? 'Back to board' : 'Back to grid'), focused ?? board);
  pane.replaceChildren(heading);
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
  } else {
    const grid = element('div', 'item-grid');
    grid.append(...pass.items.map(item => tile(pass, item)));
    pane.append(grid);
    thumbnailObserver.observe(grid);
  }
  if (lightboxItem && !pass.missing) openLightbox(pass, lightboxItem);
}
