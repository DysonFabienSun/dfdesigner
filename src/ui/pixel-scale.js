export function pixelScale(naturalW, naturalH, boxW, boxH, cap = 4) {
  if (!(naturalW > 0 && naturalH > 0 && naturalW < boxW && naturalH < boxH)) return 0;
  return Math.floor(Math.min(boxW / naturalW, boxH / naturalH, cap));
}
