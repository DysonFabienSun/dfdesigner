import { t } from './i18n.js';

export function parseDeclaredWidth(content) {
  if (typeof content !== 'string' || !/^\d+$/.test(content.trim())) return null;
  const width = Number(content);
  return width >= 320 && width <= 7680 ? width : null;
}

export function fitHint({ declared, width, clipped }) {
  if (!clipped) return { show: false, label: '', title: '' };
  const pane = Math.round(width);
  if (declared === null) {
    return {
      show: true,
      label: t('clipped', { pane }),
      title: t('clippedHint'),
    };
  }
  return {
    show: true,
    label: t('tooNarrow', { pane, declared }),
    title: t('tooNarrowHint', { declared }),
  };
}
