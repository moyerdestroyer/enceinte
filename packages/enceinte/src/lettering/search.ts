/** Find the first discrete width whose monotonically decreasing text height fits. */
export function findFittingWidth(
  min: number, max: number, step: number, fits: (width: number) => boolean,
): number | null {
  if (![min, max, step].every((value) => Number.isFinite(value) && value > 0) || max < min) {
    throw new RangeError('Width limits and step must be positive finite numbers, with max >= min.');
  }
  const count = Math.ceil((max - min) / step);
  if (!Number.isSafeInteger(count)) throw new RangeError('The width search needs a representable number of steps.');
  const widthAt = (index: number) => Math.min(max, min + index * step);
  if (!fits(max)) return null;
  let low = 0;
  let high = count;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (fits(widthAt(middle))) high = middle;
    else low = middle + 1;
  }
  return widthAt(low);
}
