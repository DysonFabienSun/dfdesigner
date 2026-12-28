import { element } from './dom.js';
import { localized, t } from './i18n.js';
import { landImport } from './drop-effects.js';

const maximum = 50 * 1024 * 1024;

export function wireFileDrop(refresh, status) {
  const overlay = element('div', 'drop-overlay');
  const caption = element('div', 'drop-caption');
  caption.append(localized(element('strong'), node => { node.textContent = t('dropOpen'); }),
    localized(element('span'), node => { node.textContent = t('dropRecent'); }));
  overlay.append(caption);
  overlay.hidden = true;
  document.body.append(overlay);
  let leave;
  let pending = Promise.resolve();
  const clear = () => {
    clearTimeout(leave);
    overlay.hidden = true;
  };
  function report({ phase, files, rejected, x, y }) {
    if (phase === 'over') {
      overlay.hidden = false;
      clearTimeout(leave);
      leave = setTimeout(clear, 180);
      return;
    }
    if (phase !== 'drop') return;
    clear();
    pending = pending.then(async () => {
      let id;
      let warning = rejected ? 'drop-html' : '';
      for (const file of files ?? []) {
        if (!(file instanceof File) || !/\.html?$/i.test(file.name)) warning = 'drop-html';
        else if (file.size > maximum) warning = 'drop-size';
        else {
          const response = await fetch('/api/imports?name=' + encodeURIComponent(file.name), { method: 'POST', body: file });
          const result = await response.json();
          if (result.id) id = result.id;
          else warning = result.error ?? 'drop-failed';
        }
      }
      if (id) {
        await refresh();
        const cards = document.querySelector('.recent-cards');
        if (cards) cards.scrollTop = 0;
        const target = cards?.querySelector(`[data-pass-id="${id}"]`);
        // Starred boards sit above it.
        target?.scrollIntoView({ block: 'nearest' });
        if (target) landImport(target, x, y);
      }
      status(warning ? () => t(warning) : undefined);
    }).catch(() => status(() => t('drop-failed')));
  }
  for (const type of ['dragenter', 'dragover', 'drop']) {
    window.addEventListener(type, event => {
      const transfer = event.dataTransfer;
      if (!event.isTrusted || !transfer?.types.includes('Files')) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (type !== 'drop') return report({ phase: 'over' });
      const items = Array.from(transfer.items).filter(item => item.kind === 'file');
      const directories = new Set(items.filter(item => item.webkitGetAsEntry?.()?.isDirectory));
      const rejected = directories.size > 0;
      const files = rejected ? items.filter(item => !directories.has(item)).map(item => item.getAsFile()).filter(Boolean)
        : [...transfer.files];
      report({ phase: 'drop', files, rejected, x: event.clientX, y: event.clientY });
    }, true);
  }
  return (data, board) => {
    const bounds = board.frame.getBoundingClientRect();
    const scale = board.scale ?? 1;
    report({ ...data, x: bounds.left + scale * Number(data.x || 0), y: bounds.top + scale * Number(data.y || 0) });
  };
}
