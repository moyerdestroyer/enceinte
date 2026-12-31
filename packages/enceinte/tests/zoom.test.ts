import { describe, expect, it } from 'vitest';
import { computeZoomGeometry, parseZoomTarget } from '../src/geometry/zoom.js';

describe('parseZoomTarget', () => {
  it('parses local x,y and optional radius', () => {
    expect(parseZoomTarget('28,62')).toEqual({ x: 28, y: 62 });
    expect(parseZoomTarget('28, 62, 7.5')).toEqual({ x: 28, y: 62, radius: 7.5 });
  });

  it('parses panelId:x,y and optional radius', () => {
    expect(parseZoomTarget('scene-a:42,56')).toEqual({ id: 'scene-a', x: 42, y: 56 });
    expect(parseZoomTarget('scene-a:42,56,8')).toEqual({ id: 'scene-a', x: 42, y: 56, radius: 8 });
  });

  it('rejects malformed or negative-radius inputs', () => {
    expect(parseZoomTarget('')).toBeNull();
    expect(parseZoomTarget('28')).toBeNull();
    expect(parseZoomTarget('28,62,-4')).toBeNull();
    expect(parseZoomTarget(':28,62')).toBeNull();
    expect(parseZoomTarget('a,b')).toBeNull();
    expect(parseZoomTarget('28px,62foo')).toBeNull();
    expect(parseZoomTarget('28,62,8bar')).toBeNull();
  });
});

describe('computeZoomGeometry', () => {
  it('connects a target point to the two outermost corners of a rectangular inset', () => {
    const geom = computeZoomGeometry(
      { x: 100, y: 100, radius: 20 },
      { x: 300, y: 200, width: 200, height: 150 },
    );
    expect(geom).not.toBeNull();
    expect(geom!.targetCircle).toEqual({ cx: 100, cy: 100, r: 20 });
    // Target is above-left of the inset box, so the outermost silhouette corners are top-right (500,200) and bottom-left (300,350)
    const endpoints = [geom!.end1, geom!.end2].sort((a, b) => a.x - b.x);
    expect(endpoints[0]).toEqual({ x: 300, y: 350 });
    expect(endpoints[1]).toEqual({ x: 500, y: 200 });
    // Leader lines start on the reticle circumference (distance = 20 from target)
    expect(Math.hypot(geom!.start1.x - 100, geom!.start1.y - 100)).toBeCloseTo(20, 4);
    expect(Math.hypot(geom!.start2.x - 100, geom!.start2.y - 100)).toBeCloseTo(20, 4);
    expect(geom!.conePath).toContain('M ');
    expect(geom!.conePath).toContain(' Z');
  });

  it('connects a target point to perpendicular diameter endpoints on a circular inset', () => {
    const geom = computeZoomGeometry(
      { x: 100, y: 200 },
      { x: 300, y: 150, width: 100, height: 100, isCircular: true },
    );
    expect(geom).not.toBeNull();
    expect(geom!.targetCircle).toBeUndefined();
    expect(geom!.start1).toEqual({ x: 100, y: 200 });
    expect(geom!.start2).toEqual({ x: 100, y: 200 });
    // Target is directly left of circle center (350,200), so perpendicular endpoints are (350,250) and (350,150)
    const ys = [geom!.end1.y, geom!.end2.y].sort((a, b) => a - b);
    expect(ys[0]).toBeCloseTo(150, 4);
    expect(ys[1]).toBeCloseTo(250, 4);
    expect(geom!.end1.x).toBeCloseTo(350, 4);
    expect(geom!.end2.x).toBeCloseTo(350, 4);
  });

  it('connects a target point to custom polygon vertices and rotated insets', () => {
    const polyGeom = computeZoomGeometry(
      { x: 50, y: 200 },
      {
        x: 200,
        y: 100,
        width: 160,
        height: 200,
        // From (50,200), (240,100) is at -27.76 deg and (200,260) is at +21.80 deg (wider than (320,300) at +20.32 deg).
        vertices: [{ x: 240, y: 100 }, { x: 360, y: 140 }, { x: 320, y: 300 }, { x: 200, y: 260 }],
      },
    );
    expect(polyGeom).not.toBeNull();
    const endYs = [polyGeom!.end1.y, polyGeom!.end2.y].sort((a, b) => a - b);
    expect(endYs[0]).toBeCloseTo(100, 3);
    expect(endYs[1]).toBeCloseTo(260, 3);

    const rotGeom = computeZoomGeometry(
      { x: 50, y: 200 },
      { x: 250, y: 150, width: 100, height: 100, rotate: 45 },
    );
    expect(rotGeom).not.toBeNull();
    // 100x100 square rotated 45 deg around (300,200) has top/bottom vertices at y = 200 ± 50*sqrt(2).
    const rotYs = [rotGeom!.end1.y, rotGeom!.end2.y].sort((a, b) => a - b);
    expect(rotYs[0]).toBeCloseTo(200 - 50 * Math.SQRT2, 2);
    expect(rotYs[1]).toBeCloseTo(200 + 50 * Math.SQRT2, 2);
  });
});
