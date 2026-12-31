import { describe, expect, it } from 'vitest';
import {
  candidateWidths,
  computeIdealOuterWidth,
  resolveTargetAspect,
  scoreAutoSizeCandidate,
} from '../src/lettering/auto-size.js';

describe('balloon auto-sizing solver', () => {
  it('resolves shape-specific default target aspects and honors overrides or opt-out', () => {
    expect(resolveTargetAspect('oval', 'auto')).toBeCloseTo(1.55, 2);
    expect(resolveTargetAspect('cloud', '')).toBeCloseTo(1.55, 2);
    expect(resolveTargetAspect('rounded-rectangle', 'auto')).toBeCloseTo(1.85, 2);
    expect(resolveTargetAspect('oval', '1.4')).toBeCloseTo(1.4, 2);
    expect(resolveTargetAspect('oval', 'none')).toBeNull();
  });

  it('keeps short utterances single-line and respects explicit manual line breaks', () => {
    const shortW = computeIdealOuterWidth({
      singleLineOuterW: 160,
      singleLineOuterH: 78,
      minOuterW: 110,
      maxOuterW: 480,
      padX: 62,
      padY: 42,
      lineHeight: 34.5,
      hasExplicitBreak: false,
    }, 1.65);
    expect(shortW).toBe(160);

    const manualBreakW = computeIdealOuterWidth({
      singleLineOuterW: 310,
      singleLineOuterH: 112,
      minOuterW: 140,
      maxOuterW: 480,
      padX: 62,
      padY: 42,
      lineHeight: 34.5,
      hasExplicitBreak: true,
    }, 1.65);
    expect(manualBreakW).toBe(310);
  });

  it('computes a balanced comic width for multi-line dialogue', () => {
    const outerW = computeIdealOuterWidth({
      singleLineOuterW: 942,
      singleLineOuterH: 76.5,
      minOuterW: 180,
      maxOuterW: 600,
      padX: 62,
      padY: 42,
      lineHeight: 34.5,
      hasExplicitBreak: false,
    }, 1.65);
    expect(outerW).toBeGreaterThanOrEqual(270);
    expect(outerW).toBeLessThanOrEqual(320);
  });

  it('generates deduplicated clamped candidate widths and penalizes widows and interior orphans', () => {
    const widths = candidateWidths(280, 200, 300);
    expect(widths.every((w) => w >= 200 && w <= 300)).toBe(true);
    expect(new Set(widths).size).toBe(widths.length);

    const balanced = scoreAutoSizeCandidate({
      width: 260,
      height: 150,
      lineWidths: [145, 192, 140],
    }, 62, 1.8, true);
    const widow = scoreAutoSizeCandidate({
      width: 260,
      height: 150,
      lineWidths: [185, 192, 36],
    }, 62, 1.8, true);
    const interiorOrphan = scoreAutoSizeCandidate({
      width: 310,
      height: 215,
      lineWidths: [75, 220, 235, 55, 240],
    }, 62, 1.8, true);
    const cleanThreeLine = scoreAutoSizeCandidate({
      width: 390,
      height: 148,
      lineWidths: [300, 315, 240],
    }, 62, 1.8, true);

    expect(balanced.score).toBeLessThan(widow.score);
    expect(cleanThreeLine.score).toBeLessThan(interiorOrphan.score);
    expect(balanced.snappedWidth).toBe(254);
  });
});
