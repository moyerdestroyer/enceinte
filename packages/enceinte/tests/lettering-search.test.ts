import { describe, expect, it } from 'vitest';
import { findFittingWidth } from '../src/lettering/search';

describe('width suggestions at a fixed type size and height', () => {
  it('finds the narrowest allowed width with enough line capacity', () => {
    const fits = (width: number) => Math.ceil(1800 / width) * 46 <= 180;
    expect(findFittingWidth(280, 880, 1, fits)).toBe(600);
  });
  it('includes a maximum that is not aligned to the step', () => {
    expect(findFittingWidth(280, 297, 10, (width) => width >= 295)).toBe(297);
  });
  it('retains fractional width steps', () => {
    expect(findFittingWidth(400, 420, 0.25, (width) => width >= 411.25)).toBe(411.25);
  });
  it('reports no solution rather than changing type size or exceeding author limits', () => {
    expect(findFittingWidth(280, 880, 1, () => false)).toBeNull();
  });
  it('accepts the minimum and a single-width range', () => {
    expect(findFittingWidth(280, 880, 1, () => true)).toBe(280);
    expect(findFittingWidth(420, 420, 1, () => true)).toBe(420);
  });
  it('evaluates a large candidate range with bounded measurements', () => {
    let calls = 0;
    const width = findFittingWidth(1, 10000, 1, (candidate) => { calls++; return candidate >= 7234; });
    expect(width).toBe(7234);
    expect(calls).toBeLessThan(20);
  });
  it.each([[0, 880, 1], [880, 280, 1], [280, Infinity, 1], [280, 880, 0], [280, 880, NaN], [1, 1e308, 1e-308]])('rejects invalid or unrepresentable ranges %s/%s/%s', (min, max, step) => {
    expect(() => findFittingWidth(min, max, step, () => true)).toThrow(RangeError);
  });
});
