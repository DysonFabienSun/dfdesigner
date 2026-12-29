import { api, element, isRasterImage, itemTime, route } from './dom.js';
import { fitHint } from './fit-hint.js';
import { localized, serverText, t } from './i18n.js';
import { closeLightbox, openLightbox } from './lightbox.js';
import { boardName, subjectName } from './names.js';
import { pixelScale } from './pixel-scale.js';
import { createPageTools } from './page-tools.js';
import { navigateFrame, restoreFrame, revealFrame } from './frame-scroll.js';
import { shareAction } from './share-action.js';
export { restoreFrame as restorePageScroll, revealFrame };

const pane = document.querySelector('#pass');
let activeFrame;
let viewedPass;
let pageTools;
let resetShare;
let pagePreferences = {};

export function setPagePreferences(state) {
  pagePreferences = state;
  pageTools?.apply(state);
}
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
  button.setAttribute('aria-label', t(compactHeader ? 'expandHeader' : 'collapseHeader'));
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
  heading.classList.remove('drop-project', 'drop-time', 'drop-folder-labels');
  if (!compactHeader) return;
  const title = heading.querySelector('h1');
  for (const name of ['drop-project', 'drop-time', 'drop-folder-labels']) {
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

export function stepPage(direction) {
  return pageTools?.history.step(direction);
}

export function pageComparison(event, fileDrag) {
  return event ? pageTools?.compare.message(event, fileDrag) : pageTools?.compare.close();
}

export function sendBoardTheme(theme) {
  for (const frame of pane.querySelectorAll('.board-frame,.live-preview')) {
    frame.contentWindow?.postMessage({ type: 'dfd-theme', theme }, new URL(frame.src).origin);
  }
  pageTools?.compare.theme(theme);
}

export function updateOpenPage(pass) {
  if (pass.id !== activeFrame?.id || !pageTools || !pass.page) return false;
  viewedPass = pass;
  activeFrame.version = pass.versions.at(-1)?.id;
  pageTools.history.update(pass.versions);
  pageTools.apply(pagePreferences);
  return true;
}

function setPageVersion(version) {
  if (!activeFrame || !viewedPass?.page) return;
  const live = viewedPass.items.find(item => item.file === activeFrame.item).url;
  const url = new URL(live);
  if (version) url.pathname = url.pathname.replace('/p/' + viewedPass.id + '/', '/v/' + viewedPass.id + '/' + version + '/');
  resetShare?.();
  activeFrame.archive = version;
  navigateFrame(activeFrame, url.href);
}

export function reloadOpenBoard(pass) {
  const board = activeFrame;
  if (!board || board.id !== pass.id || board.page !== pass.page ||
      pass.items.filter(item => item.kind === 'html').length !== viewedPass.items.filter(item => item.kind === 'html').length) return false;
  const item = pass.items.find(item => item.file === board.item);
  if (!item) return false;
  if (pass.page) updateOpenPage(pass);
  refreshPassLabels(pass);
  if (board.archive) pageTools?.compare.reload();
  else navigateFrame(board, item.url);
  return true;
}

export function refreshPassLabels(pass) {
  const title = pane.querySelector('.pass-header h1');
  if (!title || pane.dataset.passId !== pass.id) return;
  const { text, tag } = boardName(pass);
  title.textContent = title.title = text;
  const breadcrumb = pane.querySelector('.breadcrumb');
  const place = [pass.project, subjectName(pass.subject)].filter(Boolean).join(' / ');
  breadcrumb.textContent = breadcrumb.title = [place, tag].filter(Boolean).join(' · ');
  document.title = 'DFDesigner — ' + text;
  refitHeader();
}

// Translated labels change width, so the compact header has to be fitted again.
export function refitHeader() {
  fitHeader(pane.querySelector('.pass-header'));
}

export function setBoardFit(fit) {
  if (!activeFrame) return;
  activeFrame.fit = fit;
  const { fitEdge, fitBadge } = activeFrame;
  const { show } = fitHint(fit);
  localized(fitBadge, () => {
    const { label, title } = fitHint(fit);
    fitBadge.textContent = label;
    fitBadge.title = title;
  });
  fitBadge.hidden = !show || activeFrame.fixed;
  fitEdge.style.right = Number.isInteger(fit.scrollbar) ? fit.scrollbar + 'px' : '';
  fitEdge.hidden = !show || activeFrame.fixed;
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
      activeFrame = { frame, id: pass.id, item: item.file, version: pass.versions?.at(-1)?.id, page: pass.page, imported: pass.imported };
      navigateFrame(activeFrame, url);
      return frame;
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

function folderRow(path, label) {
  const row = element('div', 'folder-row');
  if (label) row.append(localized(element('span', 'folder-label'), node => {
    node.textContent = t(label);
  }));
  const button = element('button', 'pass-path');
  button.type = 'button';
  button.title = path;
  const value = element('span', '', path);
  const feedback = element('span', 'path-feedback');
  button.append(value, feedback);
  let timer;
  localized(button, () => { feedback.textContent = t('copied'); });
  button.onclick = async () => {
    await navigator.clipboard.writeText(path);
    button.classList.add('flashing');
    clearTimeout(timer);
    timer = setTimeout(() => button.classList.remove('flashing'), 900);
  };
  row.append(button);
  return row;
}

function folderAction(key, icon, path, action, disabled = false) {
  const button = element('button', 'folder-action');
  button.type = 'button';
  button.disabled = disabled;
  button.innerHTML = '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">' +
    '<path d="' + icon + '"/></svg>';
  const label = element('span', 'folder-action-label');
  const feedback = element('span', 'folder-action-feedback');
  const glyph = element('span', 'folder-action-glyph');
  glyph.setAttribute('aria-hidden', 'true');
  button.append(label, feedback, glyph);
  let result, timer;
  const render = () => {
    label.textContent = t(key);
    feedback.textContent = result ? t(result) : '';
    glyph.textContent = result === 'copied' ? '✓' : '✕';
    button.classList.toggle('flashing', Boolean(result));
    button.title = t(disabled ? 'folderNotFound' : key) + ': ' + path;
    button.setAttribute('aria-label', t(result ?? key));
  };
  localized(button, render);
  button.onclick = () => action(key => {
    result = key;
    render();
    clearTimeout(timer);
    timer = setTimeout(() => {
      result = undefined;
      render();
    }, 900);
  });
  return button;
}

function header(pass, backLabel, shown) {
  const heading = element('header', 'pass-header');
  const labels = element('div', 'pass-labels');
  const { text, tag } = boardName(pass);
  const breadcrumb = localized(element('div', 'breadcrumb'), node => {
    const place = [pass.imported ? t('imported') : pass.project, subjectName(pass.subject)].filter(Boolean).join(' / ');
    node.title = node.textContent = [place, tag].filter(Boolean).join(' · ');
  });
  const projectLine = element('div', 'project-line');
  projectLine.append(breadcrumb);
  labels.append(projectLine);
  const title = element('h1', '', text);
  title.title = title.textContent;
  labels.append(title);
  const folder = pass.files ?? { path: pass.path };
  const open = folderAction('openFolder', 'M2 12.5v-9h4l1.5 2H14v7z', folder.path, async flash => {
    try {
      await api(pass.imported ? '/api/imports/' + pass.id + '/explorer' : '/api/pass/' + pass.id + '/open-folder', {});
    } catch {
      flash('notOpened');
    }
  }, folder.missing);
  const copy = folderAction(pass.imported ? 'copyFilePath' : 'copyFolderPath', 'M5.5 5.5h7v8h-7zM3.5 10.5v-8h7', folder.path,
    async flash => {
      await navigator.clipboard.writeText(folder.path);
      flash('copied');
    });
  const actions = element('div', 'folder-actions');
  actions.append(open, copy);
  if (shown?.kind === 'html' && !pass.imported) {
    const share = shareAction(pass, boardFrame, refitHeader);
    resetShare = share.reset;
    actions.append(share.control);
  }
  const row = folderRow(folder.path, pass.files && 'filesLabel');
  if (folder.missing) row.append(localized(element('span', 'folder-missing'), node => {
    node.textContent = t('folderNotFound');
  }));
  row.append(actions);
  labels.append(row);
  if (pass.files) labels.append(folderRow(pass.path, 'boardLabel'));
  if (pass.notice) {
    const notice = localized(element('p', 'pass-notice'), node => {
      node.title = node.textContent = serverText(pass.notice);
    });
    labels.append(notice);
  }
  const time = shown && itemTime(shown, 'item-time');
  if (time) labels.append(time);
  heading.append(labels);
  if (backLabel) {
    const back = localized(element('a', 'back'), node => { node.textContent = t(backLabel); });
    back.href = route(pass.id);
    heading.append(back);
  }
  const fold = element('button', 'header-fold');
  fold.type = 'button';
  localized(fold, labelFold);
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
  delete pane.dataset.passId;
  resetShare?.();
  resetShare = undefined;
  pageTools?.disconnect();
  pageTools = undefined;
  closeLightbox();
  thumbnailObserver.disconnect();
  headerObserver.disconnect();
  activeFrame = undefined;
  viewedPass = undefined;
  document.title = 'DFDesigner';
}

// `message` returns the text, so it can follow a language switch.
export function displayMessage(message) {
  clearPane();
  pane.replaceChildren(localized(element('p', 'empty'), node => { node.textContent = message(); }));
}

// Shown while no pass is registered.
export function displayFirstRun() {
  clearPane();
  const view = element('section', 'first-run');
  const text = (tag, key) => localized(element(tag), node => { node.textContent = t(key); });
  view.append(text('h1', 'firstRunTitle'), text('p', 'firstRunText'));
  const example = element('div', 'first-run-request');
  let copied = false;
  const labelCopy = node => { node.textContent = t(copied ? 'copied' : 'copy'); };
  const copy = localized(element('button'), labelCopy);
  copy.type = 'button';
  copy.onclick = async () => {
    await navigator.clipboard.writeText(t('firstRunRequest'));
    copied = true;
    labelCopy(copy);
    setTimeout(() => {
      copied = false;
      labelCopy(copy);
    }, 900);
  };
  example.append(text('span', 'firstRunRequest'), copy);
  view.append(example);
  pane.replaceChildren(view);
}

export function displayPass(pass, itemName) {
  clearPane();
  pane.dataset.passId = pass.id;
  viewedPass = pass;
  document.title = 'DFDesigner — ' + boardName(pass).text;
  const boards = pass.items.filter(item => item.kind === 'html');
  const board = boards.length === 1 ? boards[0] : undefined;
  const requested = pass.items.find(item => item.file.toLowerCase() === itemName?.toLowerCase());
  const lightboxItem = requested?.kind === 'image' ? requested : undefined;
  const focused = requested === board || lightboxItem ? undefined : requested;
  const onlyImage = pass.items.length === 1 && pass.items[0].kind === 'image' ? pass.items[0] : undefined;
  const heading = header(pass, focused && (board ? 'backToBoard' : 'backToGrid'), focused ?? board ?? onlyImage);
  pane.replaceChildren(heading);
  headerObserver.observe(heading);
  if (pass.missing || !pass.items.length) {
    pane.append(localized(element('p', 'empty'), node => { node.textContent = t(pass.missing ? 'folderMissing' : 'noFiles'); }));
  } else if (focused || board) {
    if (!focused && pass.items.length > 1) {
      const strip = localized(element('nav', 'side-items'), node => node.setAttribute('aria-label', t('passMedia')));
      strip.append(...pass.items.filter(item => item !== board).map(item => tile(pass, item, true)));
      pane.append(strip);
      thumbnailObserver.observe(strip);
    }
    const full = element('div', 'full-pane');
    full.append(media(pass, focused ?? board));
    if (activeFrame && !activeFrame.imported) {
      const badge = element('span', 'fit-badge');
      const edge = element('span', 'fit-edge');
      badge.hidden = edge.hidden = true;
      edge.setAttribute('aria-hidden', 'true');
      heading.querySelector('.project-line').append(badge);
      full.append(edge);
      activeFrame.fitBadge = badge;
      activeFrame.fitEdge = edge;
      if (pass.page) {
        const boardFrame = activeFrame;
        pageTools = createPageTools(boardFrame, full, pagePreferences, () => {
          if (boardFrame === activeFrame && boardFrame.fit) setBoardFit(boardFrame.fit);
        }, pass.versions, setPageVersion);
        pane.append(pageTools.bar);
      }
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
