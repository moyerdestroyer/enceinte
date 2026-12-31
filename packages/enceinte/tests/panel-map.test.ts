import { describe, expect, it } from 'vitest';
import { panelPointToStage, parseRef, stagePointToPanel } from '../src/geometry/panel-map';

describe('panel reference parsing', () => {
  it.each([
    ['p4:100,50', { id: 'p4', x: 100, y: 50 }],
    ['panel-one:12.5,87.5', { id: 'panel-one', x: 12.5, y: 87.5 }],
  ])('parses %s', (ref, expected) => {
    expect(parseRef(ref)).toEqual(expected);
  });
  it.each(['', 'p4', 'p4:100', 'p4:100-50', ':10,10', 'p4:10,10 p5:0,0'])('rejects %s', (ref) => {
    expect(parseRef(ref)).toBeNull();
  });
});

describe('panel-to-stage point mapping', () => {
  const flat = { x: 520, y: 400, width: 440, height: 320, rotate: 0 };
  it('maps local points through an untransformed panel', () => {
    expect(panelPointToStage(flat, 440, 160)).toEqual({ x: 960, y: 560 });
    expect(panelPointToStage(flat, 0, 0)).toEqual({ x: 520, y: 400 });
  });
  it('rotates points about the panel center', () => {
    const rotated = { ...flat, rotate: -3 };
    const radians = (-3 * Math.PI) / 180;
    const point = panelPointToStage(rotated, 440, 160);
    expect(point.x).toBeCloseTo(740 + 220 * Math.cos(radians), 5);
    expect(point.y).toBeCloseTo(560 + 220 * Math.sin(radians), 5);
  });
  it('keeps the panel center fixed under rotation', () => {
    const rotated = { ...flat, rotate: 37 };
    expect(panelPointToStage(rotated, 220, 160)).toEqual({ x: 740, y: 560 });
  });
  it('maps a point about an authored off-center transform origin', () => {
    expect(panelPointToStage({ ...flat, rotate: 90, originX: 0, originY: 0 }, 100, 20)).toEqual({ x: 500, y: 500 });
  });
  it('inverts panelPointToStage cleanly across flat, centered and off-center rotated panels', () => {
    const cases = [
      flat,
      { ...flat, rotate: -14 },
      { ...flat, rotate: 37, originX: 0, originY: 0 },
      { ...flat, rotate: -90, originX: 80, originY: 40 },
    ];
    for (const metrics of cases) {
      const stagePt = panelPointToStage(metrics, 312.5, 118.25);
      const back = stagePointToPanel(metrics, stagePt.x, stagePt.y);
      expect(back.x).toBeCloseTo(312.5, 5);
      expect(back.y).toBeCloseTo(118.25, 5);
    }
  });
});
