import { describe, expect, it } from 'vitest';
import { buildContourRailPolygons, contourChordWidth, shouldContourWrap } from '../src/lettering/contour-rails';

describe('contour-rails', () => {
  it('computes narrower chord widths near top/bottom arcs than at the vertical center', () => {
    const center = contourChordWidth('oval', 300, 160, 15, 20, 260, 65);
    const top = contourChordWidth('oval', 300, 160, 15, 20, 260, 4);
    const burstTop = contourChordWidth('burst', 300, 160, 18, 28, 244, 4);
    expect(center).toBeGreaterThan(top);
    expect(top).toBeGreaterThan(0);
    expect(burstTop).toBeLessThan(center);
  });
  it('enables contour wrapping automatically on oval, cloud and burst unless opted out', () => {
    expect(shouldContourWrap('oval', 'auto')).toBe(true);
    expect(shouldContourWrap('cloud', '')).toBe(true);
    expect(shouldContourWrap('burst', 'auto')).toBe(true);
    expect(shouldContourWrap('rounded-rectangle', 'auto')).toBe(false);
    expect(shouldContourWrap('capsule', 'auto')).toBe(false);
    expect(shouldContourWrap('angular', 'auto')).toBe(false);
    expect(shouldContourWrap('oval', 'box')).toBe(false);
    expect(shouldContourWrap('capsule', 'contour')).toBe(true);
  });

  it('tapers top and bottom chords inward while leaving widest space at the equator', () => {
    const built = buildContourRailPolygons('oval', 400, 240, 27, 39, 322, 186);
    expect(built).not.toBeNull();
    expect(built!.halfWidth).toBeCloseTo(161, 3);
    const matches = [...built!.leftPolygon.matchAll(/([\d.]+)px\s+([\d.]+)px/g)]
      .map((m) => ({ x: Number(m[1]), y: Number(m[2]) }));
    // Exclude first (0,0) and last (0,H) outer rail spine points; compare top sample, mid sample, bottom sample.
    const topSample = matches[1]!;
    const midSample = matches[6]!;
    const bottomSample = matches[11]!;
    expect(topSample.x).toBeGreaterThan(midSample.x + 15);
    expect(bottomSample.x).toBeGreaterThan(midSample.x + 15);
    expect(midSample.x).toBeLessThan(5);
  });

  it('scales intrusion back automatically so wide unbreakable words never clear float rails', () => {
    const gentle = buildContourRailPolygons('oval', 300, 180, 15, 20, 260, 150, 1, 210);
    expect(gentle).not.toBeNull();
    const skipped = buildContourRailPolygons('oval', 300, 180, 15, 20, 260, 150, 1, 252);
    expect(skipped).toBeNull();
  });
});
