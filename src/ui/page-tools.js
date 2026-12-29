import { element } from './dom.js';
import { localized, t } from './i18n.js';
import { createPageHistory } from './page-history.js';
import { createPageCompare } from './page-compare.js';

const sizes = [
  ['fill', 0, 0], ['phone', 390, 844], ['tablet', 820, 1180],
  ['laptop', 1440, 900], ['widescreen', 1920, 1080],
];

export function createPageTools(board, stage, preferences, updateFit, versions, navigate) {
  const { frame } = board;
  const bar = element('div', 'page-tools');
  const sizeGroup = element('div', 'page-sizes');
  const segments = localized(element('div', 'page-size-segments'), node => node.setAttribute('aria-label', t('screenSizes')));
  segments.setAttribute('role', 'group');
  const menu = localized(element('select', 'page-size-menu'), node => node.setAttribute('aria-label', t('screenSizes')));
  const rotate = localized(element('button', 'page-tool-button'), node => { node.textContent = t('rotate'); });
  const dimension = element('span', 'page-dimension');
  let index = 0;
  let rotated = false;
  const choose = value => { index = value; rotated = false; layout(); };
  const buttons = sizes.map(([key], value) => {
    const button = localized(element('button'), node => { node.textContent = t(key); });
    const option = localized(element('option'), node => { node.textContent = t(key); });
    option.value = value;
    menu.append(option);
    button.onclick = () => choose(value);
    segments.append(button);
    return button;
  });
  menu.onchange = () => choose(Number(menu.value));
  rotate.onclick = () => { rotated = !rotated; layout(); };
  sizeGroup.append(segments, menu, rotate, dimension);
  const compare = createPageCompare(board, stage, frame.src);
  const history = createPageHistory(versions, navigate, compare.update);
  history.group.append(compare.button);
  bar.append(sizeGroup, history.group);
  stage.classList.add('page-stage');

  function layout() {
    const [, w, h] = sizes[index];
    const [width, height] = rotated ? [h, w] : [w, h];
    const scale = index ? Math.max(0, Math.min(1, (stage.clientWidth - 40) / width, (stage.clientHeight - 40) / height)) : 1;
    board.scale = scale;
    board.fixed = index !== 0;
    frame.style.width = width ? width + 'px' : '';
    frame.style.height = height ? height + 'px' : '';
    frame.style.setProperty('--page-scale', scale || 1);
    frame.style.transform = index ? `translate(-50%, -50%) scale(${scale})` : '';
    stage.classList.toggle('fixed-size', board.fixed);
    dimension.textContent = width ? `${width} × ${height} · ${Math.round(scale * 100)}%` : '';
    rotate.disabled = !index;
    rotate.setAttribute('aria-pressed', String(rotated));
    menu.value = index;
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
    updateFit();
    compare.layout();
  }
  const observer = new ResizeObserver(layout);
  observer.observe(stage);

  function apply(state) {
    sizeGroup.hidden = state.screenSizes === false;
    history.show(state.versionHistory !== false);
    if (history.group.hidden) compare.close();
    bar.hidden = sizeGroup.hidden && history.group.hidden;
    if (sizeGroup.hidden && index) choose(0);
  }
  apply(preferences);
  return { bar, apply, history, compare, disconnect: () => { observer.disconnect(); compare.close(); } };
}
