// The colours offered in the right-click menu and to agents.
export const PALETTE = ['#FF7A59', '#F2B544', '#B8D94C', '#4FC98A', '#43B6C3', '#4C9BFF', '#8B8CFF', '#C07BF0', '#E3A1B8', '#E05561', '#B99A7A'];

// Below this distance two project colours are hard to tell apart in the sidebar.
const tooClose = .05;
const minimumContrast = 4.5;

function channels(hex) {
  const full = /^#[\da-f]{3}$/i.test(hex) ? '#' + [...hex.slice(1)].map(value => value + value).join('') : hex;
  return /^#[\da-f]{6}$/i.test(full) ? [1, 3, 5].map(index => parseInt(full.slice(index, index + 2), 16)) : null;
}

const linear = value => {
  const channel = value / 255;
  return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4;
};

const toHex = rgb => '#' + rgb.map(value => Math.round(value).toString(16).padStart(2, '0')).join('');

function luminance(rgb) {
  const [r, g, b] = rgb.map(linear);
  return r * .2126 + g * .7152 + b * .0722;
}

export function contrast(first, second) {
  const [dark, light] = [luminance(channels(first)), luminance(channels(second))].sort((a, b) => a - b);
  return (light + .05) / (dark + .05);
}

// OKLab, where equal distances look about equally different.
function oklab(rgb) {
  const [r, g, b] = rgb.map(linear);
  const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b);
  const m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b);
  const s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
  return [
    .2104542553 * l + .793617785 * m - .0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + .4505937099 * s,
    .0259040371 * l + .7827717662 * m - .808675766 * s,
  ];
}

// The entry whose colour is nearly the same, or undefined. Entries are { name, color }.
export function similarColour(color, entries) {
  const rgb = channels(color);
  if (!rgb) return;
  const own = oklab(rgb);
  const distance = entry => Math.hypot(...oklab(channels(entry.color)).map((value, index) => value - own[index]));
  return entries.filter(entry => channels(entry.color)).map(entry => ({ entry, distance: distance(entry) }))
    .filter(found => found.distance < tooClose).sort((a, b) => a.distance - b.distance)[0]?.entry;
}

export function freeColours(entries) {
  return PALETTE.filter(color => !similarColour(color, entries));
}

export function lightProjectColour(hex) {
  let rgb = channels(hex);
  if (!rgb) return '#35404C';
  const background = '#d3dae2';
  while (contrast(background, toHex(rgb)) < minimumContrast) rgb = rgb.map(value => Math.floor(value * .95));
  return toHex(rgb);
}

// Names in a dim project colour are lightened until they can be read on the selected card.
export function darkProjectText(hex) {
  const rgb = channels(hex);
  if (!rgb) return hex;
  const background = '#262e38';
  const peak = Math.max(...rgb);
  const vivid = peak ? rgb.map(value => value * 255 / peak) : [255, 255, 255];
  const mix = (from, to, part) => from.map((value, index) => value + (to[index] - value) * part);
  // Brighten and soften together: brightening alone turns a dim red into another project's bright one.
  for (let part = 0; part <= 1; part += .02) {
    const text = toHex(mix(mix(rgb, vivid, part), [255, 255, 255], part / 2));
    if (contrast(background, text) >= minimumContrast) return text;
  }
  return '#ffffff';
}

export function setProjectColours(node, { colour, ground }) {
  if (colour) {
    const root = document.documentElement;
    const token = /^var\((--[^)]+)\)$/.exec(colour);
    const hex = token ? getComputedStyle(root).getPropertyValue(token[1]).trim() : colour;
    const light = root.dataset.theme === 'light';
    node.style.setProperty('--project-colour', light ? lightProjectColour(hex) : colour);
    node.style.setProperty('--project-text', light ? lightProjectColour(hex) : darkProjectText(hex));
  }
  if (ground) node.style.setProperty('--project-ground', ground);
}
