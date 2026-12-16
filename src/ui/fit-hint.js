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
      label: `${pane} px · clipped ⟷`,
      title: 'Content is clipped at this width. Widen the window to see everything.',
    };
  }
  return {
    show: true,
    label: `${pane} / ${declared} px ⟷`,
    title: `Designed for ${declared} px. Widen the window to see everything.`,
  };
}
