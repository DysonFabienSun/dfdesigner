export function clippedContent() {
  const root = document.documentElement;
  const edge = root.clientWidth;
  const rootClips = root.scrollWidth - edge >= 2;
  const rawWidth = document.querySelector('meta[name="dfd-min-width"]')?.content.trim();
  const declared = /^\d+$/.test(rawWidth ?? '') ? Number(rawWidth) : 0;
  if (declared >= 320 && declared <= 7680 && innerWidth >= declared) return [];
  const names = new Set();
  const elements = document.body.querySelectorAll('*');
  for (let i = 0; i < Math.min(elements.length, 5000) && names.size < 3; i++) {
    const node = elements[i];
    if (!node.getClientRects().length) continue;
    const { overflowX, visibility, textOverflow } = getComputedStyle(node);
    if (visibility === 'hidden') continue;
    const box = node.getBoundingClientRect();
    const spills = rootClips && (box.right > edge + 1 || box.left < -1) &&
      !(node.parentElement?.getBoundingClientRect().right > edge + 1);
    const clips = node.scrollWidth - node.clientWidth >= 2 && textOverflow !== 'ellipsis' &&
      (overflowX === 'hidden' || overflowX === 'clip');
    if (spills || clips) names.add(node.id ? '#' + node.id : node.classList.length ? '.' + node.classList[0] : node.localName);
  }
  if ((rootClips || (declared > innerWidth && declared <= 7680)) && !names.size) names.add('html');
  return [...names];
}
