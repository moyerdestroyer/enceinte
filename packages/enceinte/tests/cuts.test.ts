import { describe, expect, it } from 'vitest';
import { resolveCssLength } from '../src/geometry/cut-syntax';
import { expandCutRegionOuter, solvePlanarCuts } from '../src/geometry/cuts';
import type { Point2D } from '../src/geometry/cuts';

function pointToSegmentDistance(p: Point2D, a: Point2D, b: Point2D): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-12) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
  return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t));
}

function minPolygonClearance(polyA: readonly Point2D[], polyB: readonly Point2D[]): number {
  let minD = Infinity;
  for (const p of polyA) {
    for (let i = 0; i < polyB.length; i++) {
      minD = Math.min(minD, pointToSegmentDistance(p, polyB[i]!, polyB[(i + 1) % polyB.length]!));
    }
  }
  for (const p of polyB) {
    for (let i = 0; i < polyA.length; i++) {
      minD = Math.min(minD, pointToSegmentDistance(p, polyA[i]!, polyA[(i + 1) % polyA.length]!));
    }
  }
  return minD;
}

describe('resolveCssLength', () => {
  it('resolves px, %, 0 and nested/signed calc() expressions', () => {
    expect(resolveCssLength('0', 800)).toBe(0);
    expect(resolveCssLength('200px', 800)).toBe(200);
    expect(resolveCssLength('25%', 800)).toBe(200);
    expect(resolveCssLength('calc(50% - 8%)', 1000)).toBeCloseTo(420, 5);
    expect(resolveCssLength('calc(50% - -8%)', 1000)).toBeCloseTo(580, 5);
    expect(resolveCssLength('calc((100% - 24px) / 2)', 936)).toBeCloseTo(456, 5);
    expect(resolveCssLength('calc(50% + calc(10% - 12px))', 1000)).toBeCloseTo(588, 5);
  });

  it('rejects unsupported units, bare non-zero numbers and malformed expressions', () => {
    expect(resolveCssLength('12', 800)).toBeNull();
    expect(resolveCssLength('2rem', 800)).toBeNull();
    expect(resolveCssLength('calc(10px / 0)', 800)).toBeNull();
    expect(resolveCssLength('calc(10px * 2px)', 800)).toBeNull();
    expect(resolveCssLength('calc(50% + 4)', 800)).toBeNull();
  });
});

describe('solvePlanarCuts', () => {
  it('returns inactive empty result for none or empty input', () => {
    expect(solvePlanarCuts('none', 1000, 600, 24)).toEqual({ regions: [], error: null });
    expect(solvePlanarCuts('   ', 1000, 600, 24)).toEqual({ regions: [], error: null });
  });

  it('computes exact perpendicular normal gutter on a 2-way slanted row', () => {
    const gutter = 24;
    // Steep diagonal from (0, 150) to (800, 450): slope = 300/800 = 0.375, vertical shift > 24px
    const res = solvePlanarCuts('0% 150px, 100% 450px', 800, 600, gutter);
    expect(res.error).toBeNull();
    expect(res.regions).toHaveLength(2);
    const [top, bottom] = res.regions;
    expect(top!.x).toBeCloseTo(0, 3);
    expect(top!.y).toBeCloseTo(0, 3);
    expect(top!.width).toBeCloseTo(800, 3);
    expect(bottom!.width).toBeCloseTo(800, 3);
    expect(minPolygonClearance(top!.points, bottom!.points)).toBeCloseTo(gutter, 3);
  });

  it('orders parallel manga slashes left-to-right in LTR and right-to-left in RTL', () => {
    const raw = '38% 0%, 26% 100% / 74% 0%, 62% 100%';
    const ltr = solvePlanarCuts(raw, 1000, 500, 20, 'ltr');
    const rtl = solvePlanarCuts(raw, 1000, 500, 20, 'rtl');
    expect(ltr.error).toBeNull();
    expect(rtl.error).toBeNull();
    expect(ltr.regions).toHaveLength(3);
    expect(rtl.regions).toHaveLength(3);

    expect(ltr.regions[0]!.x).toBeCloseTo(0, 3);
    expect(ltr.regions[2]!.x + ltr.regions[2]!.width).toBeCloseTo(1000, 3);
    expect(rtl.regions[0]!.x + rtl.regions[0]!.width).toBeCloseTo(1000, 3);
    expect(rtl.regions[2]!.x).toBeCloseTo(0, 3);

    expect(minPolygonClearance(ltr.regions[0]!.points, ltr.regions[1]!.points)).toBeCloseTo(20, 3);
    expect(minPolygonClearance(ltr.regions[1]!.points, ltr.regions[2]!.points)).toBeCloseTo(20, 3);
  });

  it('resolves T-junctions with "meet" (start, end, and double-ended bridge) without manual intersection math', () => {
    const tSplit = solvePlanarCuts('0% 180px, 100% 420px / 50% 100%, 50% 0% meet', 1000, 700, 24);
    expect(tSplit.error).toBeNull();
    expect(tSplit.regions).toHaveLength(3);
    const [upper, lowerLeft, lowerRight] = tSplit.regions;
    expect(upper!.width).toBeCloseTo(1000, 3);
    expect(minPolygonClearance(upper!.points, lowerLeft!.points)).toBeCloseTo(24, 3);
    expect(minPolygonClearance(upper!.points, lowerRight!.points)).toBeCloseTo(24, 3);
    expect(minPolygonClearance(lowerLeft!.points, lowerRight!.points)).toBeCloseTo(24, 3);

    // Leading `meet` syntax produces identical geometry.
    const startMeet = solvePlanarCuts('0% 180px, 100% 420px / meet 50% 0%, 50% 100%', 1000, 700, 24);
    expect(startMeet.error).toBeNull();
    expect(startMeet.regions).toHaveLength(3);
    expect(startMeet.regions[1]!.width).toBeCloseTo(lowerLeft!.width, 3);

    // Double-ended `meet` bridges between two slanted horizontal cuts (4-panel Z/H band).
    const bridge = solvePlanarCuts(
      '0% 25%, 100% 35% / 0% 65%, 100% 75% / 50% 0% meet, 50% 100% meet',
      1000,
      800,
      20,
    );
    expect(bridge.error).toBeNull();
    expect(bridge.regions).toHaveLength(4);
    expect(bridge.regions[0]!.width).toBeCloseTo(1000, 3);
    expect(bridge.regions[3]!.width).toBeCloseTo(1000, 3);
    expect(minPolygonClearance(bridge.regions[1]!.points, bridge.regions[2]!.points)).toBeCloseTo(20, 3);
  });

  it('handles spanning bent seam and non-convex unsplit bent seam', () => {
    const crosscut = solvePlanarCuts(
      '0% 200px, 50% 380px, 100% 380px / 50% 380px, 50% 100%',
      1120,
      820,
      16,
    );
    expect(crosscut.error).toBeNull();
    expect(crosscut.regions).toHaveLength(3);
    const [upper, left, right] = crosscut.regions;
    expect(upper!.x).toBeCloseTo(0, 3);
    expect(upper!.y).toBeCloseTo(0, 3);
    expect(upper!.width).toBeCloseTo(1120, 3);
    // Right panel is flush below y = 380 with a 16px gutter -> top = 388, upper bottom on right = 372
    expect(right!.y).toBeCloseTo(388, 3);
    expect(right!.x).toBeCloseTo(568, 3);
    expect(left!.width).toBeCloseTo(552, 3);
    expect(minPolygonClearance(upper!.points, left!.points)).toBeCloseTo(16, 3);
    expect(minPolygonClearance(upper!.points, right!.points)).toBeCloseTo(16, 3);
    expect(minPolygonClearance(left!.points, right!.points)).toBeCloseTo(16, 3);

    // Without the vertical second cut, the lower face has a reflex (>180 deg) interior bend.
    const unsplitBent = solvePlanarCuts('0% 200px, 50% 380px, 100% 380px', 1120, 820, 16);
    expect(unsplitBent.error).toBeNull();
    expect(unsplitBent.regions).toHaveLength(2);
    expect(minPolygonClearance(unsplitBent.regions[0]!.points, unsplitBent.regions[1]!.points)).toBeCloseTo(16, 2);
  });

  it('handles corner cuts, 4-way X-junctions, and 0px flush splits', () => {
    const corner = solvePlanarCuts('60% 0%, 100% 45%', 1000, 600, 16, 'ltr');
    expect(corner.error).toBeNull();
    expect(corner.regions).toHaveLength(2);
    // Main panel is region 1, top-right corner inset is region 2 in LTR.
    expect(corner.regions[0]!.x).toBeCloseTo(0, 3);
    expect(corner.regions[1]!.x).toBeGreaterThan(590);
    expect(minPolygonClearance(corner.regions[0]!.points, corner.regions[1]!.points)).toBeCloseTo(16, 3);

    const xSplit = solvePlanarCuts('0% 35%, 100% 65% / 55% 0%, 45% 100%', 1000, 700, 0);
    expect(xSplit.error).toBeNull();
    expect(xSplit.regions).toHaveLength(4);
    const totalArea = xSplit.regions.reduce((acc, r) => {
      let a2 = 0;
      for (let i = 0; i < r.points.length; i++) {
        const p0 = r.points[i]!;
        const p1 = r.points[(i + 1) % r.points.length]!;
        a2 += p0.x * p1.y - p1.x * p0.y;
      }
      return acc + a2 / 2;
    }, 0);
    expect(totalArea).toBeCloseTo(1000 * 700, 1);
  });

  it('reports descriptive errors for malformed, unbounded, dangling, island, or collapsed cuts', () => {
    expect(solvePlanarCuts('0% 50%, 100% 50%', 1000, 0, 16).error).toMatch(/zero usable size/i);
    expect(solvePlanarCuts('0% 50%', 1000, 600, 16).error).toMatch(/at least two points/i);
    expect(solvePlanarCuts('50% 0% meet, 50% 100%', 1000, 600, 16).error).toMatch(/first cut.*meet/i);
    expect(solvePlanarCuts('0% 20%, 50% 40% meet, 100% 20%', 1000, 600, 16).error).toMatch(/start or end/i);
    expect(solvePlanarCuts('0% 20%, 100% 20% / 20% 80%, 80% 80% meet', 1000, 600, 16).error).toMatch(/did not intersect/i);
    // Dangling cut stopping mid-band without `meet`
    expect(solvePlanarCuts('0% 50%, 50% 50%', 1000, 600, 16).error).toMatch(/ended inside a region/i);
    // Floating inner loop (disconnected island)
    expect(solvePlanarCuts('25% 25%, 75% 25%, 75% 75%, 25% 75%, 25% 25%', 1000, 600, 16).error).toMatch(/floating inner islands/i);
    // Gutter wider than region collapses face
    expect(solvePlanarCuts('0% 20px, 100% 20px', 1000, 600, 60).error).toMatch(/collapses region/i);
  });

  it('supports anisotropic inline/block gutters and selective outer-edge bleed expansion', () => {
    const res = solvePlanarCuts(
      '0% 300px, 100% 300px / 50% 300px, 50% 100%',
      1000,
      700,
      12,
      'ltr',
      36,
    );
    expect(res.error).toBeNull();
    const [upper, lowerLeft, lowerRight] = res.regions;
    // Horizontal seam uses gutterBlock (36px); vertical seam uses gutterInline (12px).
    expect(lowerLeft!.y - (upper!.y + upper!.height)).toBeCloseTo(36, 3);
    expect(lowerRight!.x - (lowerLeft!.x + lowerLeft!.width)).toBeCloseTo(12, 3);

    // Expanding lowerLeft along its left and bottom outer boundaries preserves its inner gutters.
    const bled = expandCutRegionOuter(lowerLeft!, 1000, 700, 12, 36, { top: 0, right: 0, bottom: 24, left: 40 });
    expect(bled).not.toBeNull();
    expect(bled!.x).toBeCloseTo(-40, 3);
    expect(bled!.x + bled!.width).toBeCloseTo(lowerLeft!.x + lowerLeft!.width, 3);
    expect(bled!.y).toBeCloseTo(lowerLeft!.y, 3);
    expect(bled!.y + bled!.height).toBeCloseTo(724, 3);
  });
});
