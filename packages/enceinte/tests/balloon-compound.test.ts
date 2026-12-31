import { describe, expect, it } from 'vitest';
import { bridgeTwoContours, compoundBalloonGeometry, unionPolygons } from '../src/lettering/compound';
import { buildShapeContour } from '../src/lettering/tails';

describe('compound balloon geometry', () => {
  it('fuses two overlapping polygons into one clockwise outer boundary without interior seams', () => {
    const a = [
      { x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 },
    ];
    const b = [
      { x: 60, y: 40 }, { x: 160, y: 40 }, { x: 160, y: 140 }, { x: 60, y: 140 },
    ];
    const fused = unionPolygons([a, b]);
    expect(fused).not.toBeNull();
    expect(fused!.length).toBe(8);
    // Outer corners of both squares remain; interior overlap corners (60,100) and (100,40) are the 2 intersection vertices.
    const xs = fused!.map((p) => p.x);
    const ys = fused!.map((p) => p.y);
    expect(Math.min(...xs)).toBeCloseTo(0, 2);
    expect(Math.max(...xs)).toBeCloseTo(160, 2);
    expect(Math.min(...ys)).toBeCloseTo(0, 2);
    expect(Math.max(...ys)).toBeCloseTo(140, 2);
  });

  it('merges overlapping ovals into a single closed SVG path with a tail', () => {
    const result = compoundBalloonGeometry([
      { x: 0, y: 0, width: 260, height: 110, shape: 'oval', stroke: 3, radius: 24 },
      { x: 170, y: 65, width: 240, height: 110, shape: 'oval', stroke: 3, radius: 24 },
    ], {
      stroke: 3,
      tails: [{ x: 120, y: 260 }],
      tailStyle: 'curved',
    });
    expect(result.rejectedMemberIndices).toEqual([]);
    expect(result.rejectedTailIndices).toEqual([]);
    expect(result.renderedTails).toBe(1);
    expect(result.path).not.toMatch(/NaN|Infinity/);
    expect(result.path.match(/\bM/g)).toHaveLength(1);
    expect(result.path.match(/Z\b/g)).toHaveLength(1);
    expect(result.path).toContain('120.00,260.00');
  });

  it('bridges two separated balloons with a seamless concave neck and tail', () => {
    const contourA = buildShapeContour('oval', 240, 110, 2, 24);
    const contourB = buildShapeContour('rounded-rectangle', 240, 110, 2, 24)
      .map((seg) => seg.kind === 'line'
        ? { ...seg, x0: seg.x0 + 280, y0: seg.y0 + 30, x1: seg.x1 + 280, y1: seg.y1 + 30 }
        : seg.kind === 'arc'
          ? { ...seg, cx: seg.cx + 280, cy: seg.cy + 30 }
          : { ...seg, x0: seg.x0 + 280, y0: seg.y0 + 30, cx1: seg.cx1 + 280, cy1: seg.cy1 + 30, cx2: seg.cx2 + 280, cy2: seg.cy2 + 30, x1: seg.x1 + 280, y1: seg.y1 + 30 });
    const bridged = bridgeTwoContours(contourA, contourB, 24);
    expect(bridged.length).toBeGreaterThan(contourA.length);

    const result = compoundBalloonGeometry([
      { x: 0, y: 0, width: 240, height: 110, shape: 'oval', stroke: 3, radius: 24 },
      { x: 280, y: 40, width: 240, height: 110, shape: 'rounded-rectangle', stroke: 3, radius: 24 },
    ], {
      stroke: 3,
      bridgeWidth: 24,
      tails: [{ x: 120, y: 240 }],
      tailStyle: 'curved',
    });
    expect(result.rejectedMemberIndices).toEqual([]);
    expect(result.renderedTails).toBe(1);
    expect(result.path.match(/\bM/g)).toHaveLength(1);
    expect(result.path.match(/Z\b/g)).toHaveLength(1);
    expect(result.path).toContain('120.00,240.00');
  });

  it('supports mixed 3-balloon compound chains (two merged + one bridged) and thought trails', () => {
    const chain = compoundBalloonGeometry([
      { x: 0, y: 0, width: 220, height: 100, shape: 'oval', stroke: 3, radius: 24 },
      { x: 140, y: 55, width: 220, height: 100, shape: 'oval', stroke: 3, radius: 24 },
      { x: 180, y: 205, width: 220, height: 100, shape: 'capsule', stroke: 3, radius: 24 },
    ], {
      stroke: 3,
      bridgeWidth: 22,
      tails: [{ x: 280, y: 400 }],
      tailStyle: 'curved',
    });
    expect(chain.rejectedMemberIndices).toEqual([]);
    expect(chain.renderedTails).toBe(1);
    expect(chain.path.match(/\bM/g)).toHaveLength(1);
    expect(chain.path.match(/Z\b/g)).toHaveLength(1);

    const thought = compoundBalloonGeometry([
      { x: 0, y: 0, width: 220, height: 110, shape: 'cloud', stroke: 3, radius: 24 },
      { x: 160, y: 65, width: 220, height: 110, shape: 'cloud', stroke: 3, radius: 24 },
    ], {
      stroke: 3,
      tails: [{ x: 100, y: 260 }],
      tailStyle: 'thought',
    });
    expect(thought.rejectedMemberIndices).toEqual([]);
    expect(thought.renderedTails).toBe(1);
    expect(thought.path.match(/\bM/g)!.length).toBeGreaterThanOrEqual(3);
  });

  it('rejects a balloon completely swallowed inside another member without corrupting the outline', () => {
    const result = compoundBalloonGeometry([
      { x: 0, y: 0, width: 320, height: 180, shape: 'oval', stroke: 3, radius: 24 },
      { x: 110, y: 60, width: 80, height: 50, shape: 'oval', stroke: 3, radius: 24 },
    ], { stroke: 3 });
    expect(result.rejectedMemberIndices).toEqual([1]);
    expect(result.unfusedMemberIndices).toEqual([]);
    expect(result.path.match(/\bM/g)).toHaveLength(1);
  });

  it('fuses overlapping rounded-rectangle balloons that share collinear top and bottom edges', () => {
    const result = compoundBalloonGeometry([
      { x: 0, y: 0, width: 240, height: 110, shape: 'rounded-rectangle', stroke: 3, radius: 24 },
      { x: 180, y: 0, width: 240, height: 110, shape: 'rounded-rectangle', stroke: 3, radius: 24 },
    ], { stroke: 3 });
    expect(result.rejectedMemberIndices).toEqual([]);
    expect(result.unfusedMemberIndices).toEqual([]);
    expect(result.path.match(/\bM/g)).toHaveLength(1);
    expect(result.path.match(/Z\b/g)).toHaveLength(1);
  });

  it('uses the true group centre when a connected member sits at negative offset from the anchor', () => {
    // Same pair translated by -300px in anchor-local coordinates: both have tip at (groupCenterX + 90, 240).
    const leftAnchor = compoundBalloonGeometry([
      { x: 0, y: 0, width: 200, height: 100, shape: 'oval', stroke: 3, radius: 24 },
      { x: 300, y: 0, width: 200, height: 100, shape: 'oval', stroke: 3, radius: 24 },
    ], { stroke: 3, tails: [{ x: 340, y: 240 }], tailStyle: 'curved' });
    const rightAnchor = compoundBalloonGeometry([
      { x: 0, y: 0, width: 200, height: 100, shape: 'oval', stroke: 3, radius: 24 },
      { x: -300, y: 0, width: 200, height: 100, shape: 'oval', stroke: 3, radius: 24 },
    ], { stroke: 3, tails: [{ x: 40, y: 240 }], tailStyle: 'curved' });
    expect(leftAnchor.renderedTails).toBe(1);
    expect(rightAnchor.renderedTails).toBe(1);
    // Extract quadratic control point x relative to the tail tip x; both should bend to the same side.
    const ctrlOffset = (path: string, tipX: number) => {
      const m = /Q(-?[\d.]+),(-?[\d.]+)/.exec(path);
      return m ? Number(m[1]) - tipX : NaN;
    };
    expect(Math.sign(ctrlOffset(rightAnchor.path, 40))).toBe(Math.sign(ctrlOffset(leftAnchor.path, 340)));
  });
});
