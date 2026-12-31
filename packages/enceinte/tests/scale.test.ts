import { describe, expect, it } from 'vitest';
import { computeScale, fitScale, parseReaderZoom } from '../src/geometry/scale';

describe('uniform canvas scaling', () => {
  it.each([[1000, 1], [600, 0.6], [400, 0.4], [1600, 1], [0, 0]])(
    'fits a 1000px canvas into %ipx', (available, expected) => {
      expect(fitScale(available, 1000)).toBe(expected);
    },
  );
  it.each([0, -1, NaN, Infinity])('rejects invalid authored width %s', (width) => {
    expect(() => fitScale(400, width)).toThrow(RangeError);
  });
  it.each([-1, NaN, Infinity])('rejects invalid viewport width %s', (width) => {
    expect(() => fitScale(width, 1000)).toThrow(RangeError);
  });

  it('computes fit-width, fit-composition, actual and numeric zoom while protecting elongated stages', () => {
    expect(computeScale('fit-width', 800, 600, 1000, 1500)).toBeCloseTo(0.8, 5);
    expect(computeScale('fit-composition', 1200, 750, 1000, 1500)).toBeCloseTo(0.5, 5);
    // Elongated 1:3 webtoon stays fit-width under fit-composition rather than shrinking to a tiny strip.
    expect(computeScale('fit-composition', 800, 600, 1000, 3000)).toBeCloseTo(0.8, 5);
    // Non-finite heights fall back to fit-width rather than producing NaN.
    expect(computeScale('fit-composition', 800, Number.NaN, 1000, 1500)).toBeCloseTo(0.8, 5);
    expect(computeScale('fit-composition', 800, 600, 1000, Number.NaN)).toBeCloseTo(0.8, 5);
    expect(computeScale('actual', 400, 600, 1000, 1500)).toBe(1);
    expect(computeScale(1.5, 400, 600, 1000, 1500)).toBe(1.5);
    expect(computeScale(10, 400, 600, 1000, 1500)).toBe(4);
    expect(computeScale(0.05, 400, 600, 1000, 1500)).toBe(0.1);
  });

  it('rejects non-finite or non-positive numeric zoom factors', () => {
    for (const zoom of [0, -1, NaN, Infinity]) {
      expect(() => computeScale(zoom, 400, 600, 1000, 1500)).toThrow(RangeError);
    }
  });

  it('parses zoom attributes and numeric factors cleanly', () => {
    expect(parseReaderZoom(undefined)).toBe('fit-width');
    expect(parseReaderZoom('fit-composition')).toBe('fit-composition');
    expect(parseReaderZoom('actual')).toBe('actual');
    expect(parseReaderZoom('1.25')).toBe(1.25);
    expect(parseReaderZoom('bad')).toBeNull();
    expect(parseReaderZoom(0)).toBeNull();
  });
});
