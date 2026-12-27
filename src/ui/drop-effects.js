import { element } from './dom.js';

export function landImport(target, x, y) {
  const r = target.getBoundingClientRect();
  const tx = r.left + r.width / 2 - x;
  const ty = r.top + r.height / 2 - y;
  const layer = element('div', 'drop-effects');
  layer.setAttribute('aria-hidden', 'true');
  document.body.append(layer);
  const play = (className, frames, duration, easing) => {
    const node = element('div', 'drop-fx ' + className);
    node.style.left = x + 'px';
    node.style.top = y + 'px';
    layer.append(node);
    node.animate(frames, { duration, easing, fill: 'both' }).finished.then(() => node.remove(), () => node.remove());
    return node;
  };
  play('drop-ring', [
    { transform: 'scale(.4) rotate(45deg)', opacity: 1 },
    { transform: 'scale(9) rotate(45deg)', opacity: 0 },
  ], 700, 'cubic-bezier(.1,.7,.3,1)');
  for (let i = 0; i < 34; i++) {
    const angle = i / 34 * Math.PI * 2 + Math.random() * .3;
    const distance = 90 + Math.random() * 190;
    const size = 4 + Math.random() * 7;
    const dot = play('drop-particle', [
      { transform: 'translate(0,0)', opacity: 1 },
      { transform: `translate(${Math.cos(angle) * distance}px,${Math.sin(angle) * distance}px) rotate(${Math.random() * 360}deg)`, opacity: 1, offset: .6 },
      { transform: `translate(${tx}px,${ty}px) scale(.3)`, opacity: 0 },
    ], 850 + Math.random() * 250, 'cubic-bezier(.2,.6,.4,1)');
    dot.style.width = dot.style.height = size + 'px';
    dot.style.backgroundColor = ['var(--dfs-lead)', 'var(--dfs-second)', 'var(--dfs-focus)'][i % 3];
  }
  play('drop-sheet', [
    { transform: 'scale(.7) rotate(-6deg)', opacity: 0 },
    { transform: 'scale(1.1) rotate(2deg)', opacity: 1, offset: .3 },
    { transform: 'scale(1)', opacity: 1, offset: .5 },
    { transform: `translate(${tx}px,${ty}px) scale(.18)`, opacity: .2 },
  ], 900, 'ease-in-out');
  target.animate([
    { boxShadow: '0 0 0 0 transparent' },
    { boxShadow: '0 0 0 0 transparent', offset: .55 },
    { boxShadow: '0 0 34px 4px var(--dfs-lead)', offset: .7 },
    { boxShadow: '0 0 0 0 transparent' },
  ], 1500);
  setTimeout(() => layer.remove(), 1300);
}
