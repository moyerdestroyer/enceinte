import { describe, expect, it } from 'vitest';
import { balloonGeometry, balloonShapes } from '../src/lettering/shapes';
import { parseTailTarget, parseTailTargets } from '../src/lettering/tails';

describe('tail target parsing', () => {
  it.each([
    ['78,67', { id: null, x: 78, y: 67 }],
    ['-12.5,115', { id: null, x: -12.5, y: 115 }],
    ['p2:82,52', { id: 'p2', x: 82, y: 52 }],
    ['panel-one:12.5,87.5', { id: 'panel-one', x: 12.5, y: 87.5 }],
  ])('parses %s', (raw, expected) => {
    expect(parseTailTarget(raw)).toEqual(expected);
  });

  it.each(['', 'p2', 'p2:100', '78', '78 67', ':10,20', 'p2:abc,50', '10,NaN'])('rejects %s', (raw) => {
    expect(parseTailTarget(raw)).toBeNull();
  });

  it('parses multi-target lists and preserves invalid tokens for diagnostics', () => {
    expect(parseTailTargets('p1:50,75 bad p2:30,80')).toEqual([
      { token: 'p1:50,75', target: { id: 'p1', x: 50, y: 75 } },
      { token: 'bad', target: null },
      { token: 'p2:30,80', target: { id: 'p2', x: 30, y: 80 } },
    ]);
  });
});

describe('seamless balloon tail geometry', () => {
  const directions = [
    { name: 'bottom', x: 200, y: 310 },
    { name: 'top', x: 200, y: -110 },
    { name: 'right', x: 520, y: 100 },
    { name: 'left', x: -120, y: 100 },
    { name: 'bottom-left', x: 40, y: 300 },
    { name: 'top-right', x: 480, y: -90 },
  ];

  for (const shape of balloonShapes) {
    it(`splices a single closed seamless tail into ${shape} across all directions`, () => {
      const base = balloonGeometry(shape, 400, 200, { stroke: 3, radius: 24 });
      for (const dir of directions) {
        const result = balloonGeometry(shape, 400, 200, {
          stroke: 3,
          radius: 24,
          tails: [{ x: dir.x, y: dir.y }],
          tailStyle: shape === 'burst' || shape === 'angular' ? 'straight' : 'curved',
        });
        expect(result.renderedTails).toBe(1);
        expect(result.rejectedTailIndices).toEqual([]);
        expect(result.safeBounds).toEqual(base.safeBounds);
        expect(result.path).not.toMatch(/NaN|Infinity/);
        // One M and one Z proves a single unified closed outline with zero interior seam.
        expect(result.path.match(/\bM/g)).toHaveLength(1);
        expect(result.path.match(/Z\b/g)).toHaveLength(1);
        expect(result.path).toContain(`${dir.x.toFixed(2)},${dir.y.toFixed(2)}`);
      }
    });
  }

  it('handles rounded-rectangle with zero corner radius and a tail', () => {
    const result = balloonGeometry('rounded-rectangle', 320, 140, {
      radius: 0,
      tails: [{ x: 160, y: 240 }],
      tailStyle: 'curved',
    });
    expect(result.renderedTails).toBe(1);
    expect(result.path).not.toMatch(/NaN|Infinity/);
    expect(result.path.match(/\bM/g)).toHaveLength(1);
    expect(result.path).toContain('160.00,240.00');
  });

  it('splices multiple tails into a single closed outline without interior seams', () => {
    const result = balloonGeometry('oval', 360, 160, {
      tails: [{ x: 60, y: 290 }, { x: 300, y: 290 }, { x: 180, y: -110 }],
      tailStyle: 'curved',
    });
    expect(result.renderedTails).toBe(3);
    expect(result.rejectedTailIndices).toEqual([]);
    expect(result.path.match(/\bM/g)).toHaveLength(1);
    expect(result.path.match(/Z\b/g)).toHaveLength(1);
    expect(result.path).toContain('60.00,290.00');
    expect(result.path).toContain('300.00,290.00');
    expect(result.path).toContain('180.00,-110.00');
  });

  it('renders thought-bubble trails as detached circular subpaths without cutting the cloud', () => {
    const base = balloonGeometry('cloud', 320, 180);
    const result = balloonGeometry('cloud', 320, 180, {
      tails: [{ x: 80, y: 290 }],
      tailStyle: 'thought',
    });
    expect(result.renderedTails).toBe(1);
    expect(result.rejectedTailIndices).toEqual([]);
    expect(result.path.startsWith(base.path)).toBe(true);
    // Body + 3 trailing bubbles = 4 closed subpaths.
    expect(result.path.match(/\bM/g)).toHaveLength(4);
    expect(result.path.match(/Z\b/g)).toHaveLength(4);
  });

  it('omits impossible targets inside the balloon or colliding duplicates and reports their indices', () => {
    const inside = balloonGeometry('oval', 300, 150, {
      tails: [{ x: 150, y: 75 }, { x: 150, y: 260 }],
      tailStyle: 'curved',
    });
    expect(inside.renderedTails).toBe(1);
    expect(inside.rejectedTailIndices).toEqual([0]);

    const colliding = balloonGeometry('oval', 300, 150, {
      tails: [{ x: 150, y: 260 }, { x: 151, y: 261 }],
      tailStyle: 'curved',
    });
    expect(colliding.renderedTails).toBe(1);
    expect(colliding.rejectedTailIndices).toHaveLength(1);
  });

  it('keeps a full lateral base width on jagged burst shapes instead of pinching on one spike', () => {
    const tip = { x: 300, y: 310 };
    const result = balloonGeometry('burst', 440, 130, {
      stroke: 3,
      tails: [tip],
      tailStyle: 'straight',
      tailWidth: 26,
    });
    expect(result.renderedTails).toBe(1);
    // Extract the two base points immediately before and after the tip command.
    const match = /([-\d.]+),([-\d.]+) L300\.00,310\.00 L([-\d.]+),([-\d.]+)/.exec(result.path);
    expect(match).not.toBeNull();
    const ax = Number(match![1]);
    const ay = Number(match![2]);
    const bx = Number(match![3]);
    const by = Number(match![4]);
    expect(Math.hypot(bx - ax, by - ay)).toBeGreaterThanOrEqual(20);
  });

  it('clamps stem length along the target direction when tailLength is set', () => {
    const result = balloonGeometry('oval', 300, 120, {
      stroke: 3,
      tails: [{ x: -200, y: 60 }],
      tailStyle: 'straight',
      tailWidth: 18,
      tailLength: 30,
    });
    expect(result.renderedTails).toBe(1);
    // Oval left contour sits near x = 2 (inset = 2), so a 30px stem ends near x = -28, y = 60.
    const match = /L(-?\d+\.\d+),(-?\d+\.\d+) L/.exec(result.path);
    expect(match).not.toBeNull();
    expect(Number(match![1])).toBeCloseTo(-28, 0);
    expect(Number(match![2])).toBeCloseTo(60, 0);
  });

  it('reaches uncapped coordinate targets and caps only the distance from the outline', () => {
    const uncapped = balloonGeometry('oval', 200, 120, {
      stroke: 2,
      tails: [{ x: -500, y: 60 }],
      tailStyle: 'straight',
      tailWidth: 18,
    });
    expect(uncapped.renderedTails).toBe(1);
    expect(uncapped.path).toContain('L-500.00,60.00');

    const capped = balloonGeometry('oval', 200, 120, {
      stroke: 2,
      tails: [{ x: -500, y: 60 }],
      tailStyle: 'straight',
      tailWidth: 18,
      tailLength: 40,
    });
    expect(capped.renderedTails).toBe(1);
    expect(capped.path).not.toContain('L-500.00,60.00');
    const match = /L(-?\d+\.\d+),(-?\d+\.\d+) L/.exec(capped.path);
    expect(match).not.toBeNull();
    const tipX = Number(match![1]);
    const tipY = Number(match![2]);
    expect(Math.abs(tipY - 60)).toBeLessThan(1);
    expect(Math.abs(-40 - tipX)).toBeLessThan(3);
  });
});

describe('directional stems', () => {
  const compass = ['top', 'top-right', 'right', 'bottom-right', 'bottom', 'bottom-left', 'left', 'top-left'];
  const origin = { x: 100, y: 100 };
  for (const [index, token] of compass.entries()) {
    it(`extends ${token} from the measured edge in local design pixels`, () => {
      const target = parseTailTargets(token)[0]!.target;
      if (!target || !('direction' in target)) throw new Error('Expected a direction');
      const angle = index * Math.PI / 4;
      for (const length of [undefined, 56]) {
        const radius = 98 + (length ?? 32);
        const tipX = (100 + radius * Math.sin(angle)).toFixed(2);
        const tipY = (100 - radius * Math.cos(angle)).toFixed(2);
        const geometry = balloonGeometry('oval', 200, 200, {
          tails: [{ ...target, origin }], tailStyle: 'straight', tailLength: length,
        });
        expect(geometry.path).toContain(`L${tipX},${tipY}`);
      }
      for (const shape of balloonShapes) {
        const geometry = balloonGeometry(shape, 260, 108, {
          tails: [{ ...target, origin: { x: 130, y: 54 } }],
        });
        expect(geometry.renderedTails).toBe(1);
        expect(geometry.path).not.toMatch(/NaN|Infinity/);
      }
    });
  }

  it('tapers curved stems smoothly without bulging wider than the base or crossing edges', () => {
    for (const [tailWidth, tailCurve, tipY] of [
      [15, 0.22, 180],
      [15, 0.35, 240],
      [8, 0.5, 260],
    ] as const) {
      const result = balloonGeometry('oval', 240, 100, {
        tails: [{ x: 120, y: tipY }],
        tailStyle: 'curved',
        tailWidth,
        tailCurve,
      });
      const match = /Q(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?) Q(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/.exec(result.path);
      expect(match).not.toBeNull();
      const [, cAx, , tipX, , cBx, , pBx] = match!.map(Number);
      // Midpoint (t=0.5) of a vertical tail's two quadratic curves must stay strictly separated
      // and narrower than the base width (no mid-stem bulge or edge crossing).
      const pAx = 240 - pBx!;
      const midA = 0.25 * pAx + 0.5 * cAx! + 0.25 * tipX!;
      const midB = 0.25 * pBx! + 0.5 * cBx! + 0.25 * tipX!;
      const baseSpan = Math.abs(pAx - pBx!);
      const midSpan = Math.abs(midA - midB);
      expect(Math.sign(midA - midB)).toBe(Math.sign(pAx - pBx!));
      expect(midSpan).toBeGreaterThan(0.5);
      expect(midSpan).toBeLessThan(baseSpan * 0.65);
    }
  });

  it('parses CSS compass angles in degrees (0deg = top, clockwise)', () => {
    const parsed = parseTailTargets('0deg 90deg 180deg 270deg 135deg -45deg baddeg');
    const dirs = parsed.slice(0, 6).map((item) => {
      if (!item.target || !('direction' in item.target)) throw new Error(`Expected direction for ${item.token}`);
      return item.target.direction;
    });
    expect(dirs[0]!.x).toBeCloseTo(0, 6);
    expect(dirs[0]!.y).toBeCloseTo(-1, 6);
    expect(dirs[1]!.x).toBeCloseTo(1, 6);
    expect(dirs[1]!.y).toBeCloseTo(0, 6);
    expect(dirs[2]!.x).toBeCloseTo(0, 6);
    expect(dirs[2]!.y).toBeCloseTo(1, 6);
    expect(dirs[3]!.x).toBeCloseTo(-1, 6);
    expect(dirs[3]!.y).toBeCloseTo(0, 6);
    expect(dirs[4]!.x).toBeCloseTo(Math.SQRT1_2, 6);
    expect(dirs[4]!.y).toBeCloseTo(Math.SQRT1_2, 6);
    expect(dirs[5]!.x).toBeCloseTo(-Math.SQRT1_2, 6);
    expect(dirs[5]!.y).toBeCloseTo(-Math.SQRT1_2, 6);
    expect(parsed[6]!.target).toBeNull();
  });
});
