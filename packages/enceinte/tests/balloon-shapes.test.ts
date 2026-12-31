import { describe, expect, it } from 'vitest';
import { resolveBalloonShape } from '../src/lettering/box';
import { balloonGeometry, balloonShapes } from '../src/lettering/shapes';

describe('balloon shape resolution and tiny bounds', () => {
  const resolve = (shapeVar: string, classes: string[]) => {
    const style = { getPropertyValue: (name: string) => name === '--enc-balloon-shape' ? shapeVar : '' } as unknown as CSSStyleDeclaration;
    const el = { classList: { contains: (name: string) => classes.includes(name) } } as unknown as HTMLElement;
    return resolveBalloonShape(el, style);
  };

  it('maps voice presets to default silhouettes unless a shape overrides them', () => {
    expect(resolve('auto', [])).toBe('oval');
    expect(resolve('', [])).toBe('oval');
    expect(resolve('capsule', [])).toBe('capsule');
    expect(resolve('auto', ['enc-balloon--thought'])).toBe('cloud');
    expect(resolve('auto', ['enc-balloon--shout'])).toBe('burst');
    expect(resolve('auto', ['enc-balloon--electronic'])).toBe('angular');
    expect(resolve('oval', ['enc-balloon--thought', 'enc-balloon--shout'])).toBe('oval');
    expect(resolve('burst', ['enc-balloon--thought'])).toBe('burst');
    expect(resolve('blob', [])).toBeNull();
  });

  it('keeps closed paths inside tiny 10x10 bounds with inset 3', () => {
    for (const shape of balloonShapes) {
      const path = balloonGeometry(shape, 10, 10, { inset: 3 }).path;
      expect(path.startsWith('M')).toBe(true);
      expect(path.endsWith('Z')).toBe(true);
      for (const match of path.matchAll(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g)) {
        expect(Number(match[1])).toBeGreaterThanOrEqual(0);
        expect(Number(match[1])).toBeLessThanOrEqual(10);
        expect(Number(match[2])).toBeGreaterThanOrEqual(0);
        expect(Number(match[2])).toBeLessThanOrEqual(10);
      }
    }
  });
});

describe('independent balloon shapes', () => {
  for (const shape of balloonShapes) {
    it.each([[420.5, 220.25], [180, 420], [12, 12]])(`${shape} has bounded geometry and a conservative interior at %ix%i`, (width, height) => {
      const { path, safeBounds: safe } = balloonGeometry(shape, width, height, { stroke: 5, radius: 30 });
      expect(path.startsWith('M')).toBe(true);
      expect(path.endsWith('Z')).toBe(true);
      expect(path).not.toMatch(/NaN|Infinity/);
      for (const match of path.matchAll(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g)) {
        expect(Number(match[1])).toBeGreaterThanOrEqual(0);
        expect(Number(match[1])).toBeLessThanOrEqual(width);
        expect(Number(match[2])).toBeGreaterThanOrEqual(0);
        expect(Number(match[2])).toBeLessThanOrEqual(height);
      }
      expect(safe.x).toBeGreaterThan(0);
      expect(safe.y).toBeGreaterThan(0);
      expect(safe.width).toBeGreaterThan(0);
      expect(safe.height).toBeGreaterThan(0);
      expect(safe.x + safe.width).toBeLessThan(width);
      expect(safe.y + safe.height).toBeLessThan(height);
    });
  }
  it('only rounded rectangles respond to the corner radius input', () => {
    for (const shape of balloonShapes) {
      const square = balloonGeometry(shape, 420, 220, { radius: 0 });
      const round = balloonGeometry(shape, 420, 220, { radius: 80 });
      if (shape === 'rounded-rectangle') expect(square.path).not.toBe(round.path);
      else expect(square.path).toBe(round.path);
    }
  });
  it('rejects invalid paint geometry without making invalid SVG paths', () => {
    for (const value of [-1, NaN, Infinity]) {
      expect(() => balloonGeometry('oval', value, 220)).toThrow(RangeError);
      expect(() => balloonGeometry('oval', 420, 220, { stroke: value })).toThrow(RangeError);
      expect(() => balloonGeometry('oval', 420, 220, { radius: value })).toThrow(RangeError);
    }
  });
});
