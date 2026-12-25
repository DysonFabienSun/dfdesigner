import { element, isRasterImage, itemTime, route } from './dom.js';
import { localized, t } from './i18n.js';
import { displayName, subjectName } from './names.js';

const maxZoom = 16; // Largest zoom, relative to the image's natural size.
const zoomStep = 1.25;
let lightbox;

export function closeLightbox() {
  if (!lightbox) return;
  lightbox.root.remove();
  lightbox = undefined;
  for (const node of document.body.children) node.inert = false;
}

// 16 px icons whose ink is the 9 px cap height of the 13 px UI text, so icons and digits share one centre line.
const icons = {
  previous: 'M9.5 4.25 5.75 8l3.75 3.75',
  next: 'M6.5 4.25 10.25 8 6.5 11.75',
  zoomOut: 'M4.25 8h7.5',
  zoomIn: 'M4.25 8h7.5M8 4.25v7.5',
};

function iconButton(className, icon, label) {
  const node = element('button', className);
  node.innerHTML = `<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="${icons[icon]}"/></svg>`;
  return localized(node, () => {
    node.title = t(label);
    node.setAttribute('aria-label', node.title);
  });
}

// Full-window viewer for the pass's image items; the route keeps pointing at the image shown.
// Zoom is relative to the fitted size (1 = fit) and resets for every image.
export function openLightbox(pass, item) {
  const images = pass.items.filter(entry => entry.kind === 'image');
  const root = element('div', 'lightbox');
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', t('imageViewer'));
  root.tabIndex = -1;

  const stage = element('div', 'lightbox-stage');
  const image = element('img');
  image.draggable = false;
  stage.append(image);

  const footer = element('div', 'lightbox-footer');
  const controls = element('div', 'lightbox-controls');
  const previous = iconButton('lightbox-icon lightbox-previous', 'previous', 'previousImage');
  const next = iconButton('lightbox-icon lightbox-next', 'next', 'nextImage');
  previous.hidden = next.hidden = images.length < 2;
  const counter = element('span', 'lightbox-counter');
  counter.style.minWidth = String(images.length).length * 2 + 2 + 'ch';
  const zoomOut = iconButton('lightbox-icon lightbox-zoom-out', 'zoomOut', 'zoomOut');
  const level = element('span', 'lightbox-level');
  const zoomIn = iconButton('lightbox-icon lightbox-zoom-in', 'zoomIn', 'zoomIn');
  const sizeToggle = element('button', 'lightbox-size-toggle');
  const navigation = element('div', 'lightbox-navigation');
  navigation.append(previous, counter, next);
  const zoom = element('div', 'lightbox-zoom');
  zoom.append(zoomOut, level, zoomIn, sizeToggle);
  controls.append(navigation, element('span', 'lightbox-divider'), zoom);
  const details = element('div', 'lightbox-details');
  const name = element('span', 'lightbox-name');
  const size = element('span', 'lightbox-size');
  let time = element('span');
  details.append(name, size, time);
  const source = element('div', 'lightbox-source',
    [pass.project, subjectName(pass.subject), displayName(pass.title).text].filter(Boolean).join(' / '));
  footer.append(controls, details, source);
  root.append(stage, footer);

  function labelSizeToggle(node) {
    const toFit = nearActual();
    node.textContent = toFit ? t('fit') : '1:1';
    node.title = t(toFit ? 'fitWindow' : 'actualSize');
  }

  let index = images.indexOf(item);
  let scale = 1;
  let x = 0;
  let y = 0;
  let drag;
  let dragged = false;

  // Rendered size of the fitted image over its natural size.
  const fitRatio = () => image.naturalWidth && image.offsetWidth ? image.offsetWidth / image.naturalWidth : 1;
  const actualSize = () => 1 / fitRatio();
  const nearActual = () => scale !== 1 && Math.abs(scale - actualSize()) < 1e-3;

  // Stage-local content box the image is fitted into.
  function area() {
    const style = getComputedStyle(stage);
    const left = parseFloat(style.paddingLeft);
    const top = parseFloat(style.paddingTop);
    return {
      left, top,
      width: stage.clientWidth - left - parseFloat(style.paddingRight),
      height: stage.clientHeight - top - parseFloat(style.paddingBottom),
    };
  }

  // Centre an image smaller than the area; otherwise keep its edges from moving inside it.
  function clampAxis(offset, start, scaled, areaStart, areaSize) {
    if (scaled <= areaSize) return areaStart + (areaSize - scaled) / 2 - start;
    return Math.min(areaStart - start, Math.max(areaStart + areaSize - scaled - start, offset));
  }

  function apply() {
    const box = area();
    if (scale === 1) x = y = 0;
    x = clampAxis(x, image.offsetLeft, image.offsetWidth * scale, box.left, box.width);
    y = clampAxis(y, image.offsetTop, image.offsetHeight * scale, box.top, box.height);
    image.style.transform = scale === 1 ? '' : `translate(${x}px, ${y}px) scale(${scale})`;
    const renderedScale = fitRatio() * scale;
    image.classList.toggle('pixel', renderedScale > 1 && isRasterImage(images[index]));
    level.textContent = Math.round(renderedScale * 100) + '%';
    localized(sizeToggle, labelSizeToggle);
    sizeToggle.disabled = scale === 1 && fitRatio() >= 1;
    zoomOut.disabled = scale <= 1;
    zoomIn.disabled = scale >= maxScale();
    root.classList.toggle('zoomed', scale > 1);
  }

  const maxScale = () => Math.max(1, maxZoom * actualSize());

  // Zoom keeping the stage-local point (px, py) still; defaults to the area's centre.
  function zoomTo(target, px, py) {
    if (px === undefined) {
      const box = area();
      px = box.left + box.width / 2;
      py = box.top + box.height / 2;
    }
    const clamped = Math.min(Math.max(target, 1), maxScale());
    x = px - image.offsetLeft - clamped * (px - image.offsetLeft - x) / scale;
    y = py - image.offsetTop - clamped * (py - image.offsetTop - y) / scale;
    scale = clamped;
    apply();
  }

  function show(position) {
    index = (position + images.length) % images.length;
    const current = images[index];
    scale = 1;
    x = y = 0;
    size.textContent = '';
    image.src = current.url;
    image.alt = current.title;
    name.textContent = current.file;
    const label = itemTime(current, 'lightbox-time') ?? element('span');
    time.replaceWith(label);
    time = label;
    counter.textContent = `${index + 1} / ${images.length}`;
    apply();
    const target = route(pass.id, current.file);
    if (location.hash !== target) history.replaceState(null, '', target);
  }
  image.onload = () => {
    size.textContent = `${image.naturalWidth} × ${image.naturalHeight}`;
    apply();
  };

  // Any click closes, except on the buttons or at the end of a drag.
  root.onclick = event => {
    if (dragged) dragged = false;
    else if (!event.target.closest('button')) location.hash = route(pass.id);
  };
  previous.onclick = () => show(index - 1);
  next.onclick = () => show(index + 1);
  zoomIn.onclick = () => zoomTo(scale * zoomStep);
  zoomOut.onclick = () => zoomTo(scale / zoomStep);
  sizeToggle.onclick = () => zoomTo(nearActual() ? 1 : actualSize());

  root.addEventListener('wheel', event => {
    event.preventDefault();
    const rect = stage.getBoundingClientRect();
    zoomTo(scale * Math.exp(-event.deltaY * 0.002), event.clientX - rect.left, event.clientY - rect.top);
  }, { passive: false });

  stage.addEventListener('pointerdown', event => {
    dragged = false;
    if (scale <= 1 || event.button !== 0) return;
    drag = { pointer: event.pointerId, startX: event.clientX, startY: event.clientY, x, y };
    stage.setPointerCapture(event.pointerId);
  });
  stage.addEventListener('pointermove', event => {
    if (drag?.pointer !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (Math.hypot(dx, dy) > 3) dragged = true;
    if (!dragged) return;
    stage.classList.add('dragging');
    x = drag.x + dx;
    y = drag.y + dy;
    apply();
  });
  const endDrag = () => {
    drag = undefined;
    stage.classList.remove('dragging');
  };
  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', endDrag);

  for (const node of document.body.children) node.inert = true;
  document.body.append(root);
  lightbox = {
    root, apply,
    step: offset => show(index + offset),
    zoomIn: () => zoomTo(scale * zoomStep),
    zoomOut: () => zoomTo(scale / zoomStep),
    fit: () => zoomTo(1),
    actual: () => zoomTo(actualSize()),
  };
  show(index);
  root.focus();
}

const keys = {
  ArrowLeft: box => box.step(-1),
  ArrowRight: box => box.step(1),
  '+': box => box.zoomIn(),
  '=': box => box.zoomIn(),
  '-': box => box.zoomOut(),
  '0': box => box.fit(),
  '1': box => box.actual(),
};

window.addEventListener('keydown', event => {
  const action = keys[event.key];
  if (!lightbox || !action || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
  action(lightbox);
  event.preventDefault();
});
window.addEventListener('resize', () => lightbox?.apply());
