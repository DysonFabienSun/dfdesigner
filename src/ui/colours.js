function luminance(channels) {
  const linear = channels.map(value => {
    const channel = value / 255;
    return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4;
  });
  return linear[0] * .2126 + linear[1] * .7152 + linear[2] * .0722;
}

export function lightProjectColour(hex) {
  const full = /^#[\da-f]{3}$/i.test(hex) ? '#' + [...hex.slice(1)].map(value => value + value).join('') : hex;
  if (!/^#[\da-f]{6}$/i.test(full)) return '#35404C';
  let channels = [1, 3, 5].map(index => parseInt(full.slice(index, index + 2), 16));
  const background = luminance([211, 218, 226]);
  while ((background + .05) / (luminance(channels) + .05) < 4.5) channels = channels.map(value => Math.floor(value * .95));
  return '#' + channels.map(value => value.toString(16).padStart(2, '0')).join('');
}
