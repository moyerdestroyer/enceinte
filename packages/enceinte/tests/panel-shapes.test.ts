import { describe, expect, it } from 'vitest';
import { clipPathToSvgPath } from '../src/geometry/panel-shapes';

describe('clipPathToSvgPath', () => {
  it('converts polygon() including optional fill-rule keywords', () => {
    expect(clipPathToSvgPath('polygon(10% 0px, 100% 0px, 90% 100%, 0px 100%)', 400, 200))
      .toBe('M40.00,0.00 L400.00,0.00 L360.00,200.00 L0.00,200.00 Z');
    expect(clipPathToSvgPath('polygon(evenodd, 0% 0%, 100% 0%, 50% 100%)', 200, 100))
      .toBe('M0.00,0.00 L200.00,0.00 L100.00,100.00 Z');
  });

  it('converts circle() across closest-side, farthest-side, px, % and custom centers', () => {
    // Default closest-side at center of 400x300 -> cx=200, cy=150, r=150
    expect(clipPathToSvgPath('circle(closest-side at 50% 50%)', 400, 300))
      .toBe('M50.00,150.00 A150.00,150.00 0 1 1 350.00,150.00 A150.00,150.00 0 1 1 50.00,150.00 Z');
    // Explicit px radius and 4-token edge offsets (both horizontal-first and vertical-first)
    expect(clipPathToSvgPath('circle(80px at right 100px bottom 90px)', 400, 300))
      .toBe('M220.00,210.00 A80.00,80.00 0 1 1 380.00,210.00 A80.00,80.00 0 1 1 220.00,210.00 Z');
    expect(clipPathToSvgPath('circle(80px at bottom 90px right 100px)', 400, 300))
      .toBe('M220.00,210.00 A80.00,80.00 0 1 1 380.00,210.00 A80.00,80.00 0 1 1 220.00,210.00 Z');
    // 3-token edge offset and scientific notation lengths
    expect(clipPathToSvgPath('circle(50px at right 80px center)', 400, 300))
      .toBe('M270.00,150.00 A50.00,50.00 0 1 1 370.00,150.00 A50.00,50.00 0 1 1 270.00,150.00 Z');
    expect(clipPathToSvgPath('polygon(1e-5px 0px, 100% 0px, 50% 100%)', 200, 100))
      .toBe('M0.00,0.00 L200.00,0.00 L100.00,100.00 Z');
    // CSS Shapes §6.1 percentage radius against hypot(400, 400)/sqrt(2) = 400 -> 50% = 200
    expect(clipPathToSvgPath('circle(50% at center)', 400, 400))
      .toBe('M0.00,200.00 A200.00,200.00 0 1 1 400.00,200.00 A200.00,200.00 0 1 1 0.00,200.00 Z');
  });

  it('converts ellipse() with independent horizontal and vertical radii', () => {
    expect(clipPathToSvgPath('ellipse(50% 50% at 50% 50%)', 500, 300))
      .toBe('M0.00,150.00 A250.00,150.00 0 1 1 500.00,150.00 A250.00,150.00 0 1 1 0.00,150.00 Z');
    expect(clipPathToSvgPath('ellipse(120px 80px at 40% 50%)', 500, 300))
      .toBe('M80.00,150.00 A120.00,80.00 0 1 1 320.00,150.00 A120.00,80.00 0 1 1 80.00,150.00 Z');
  });

  it('converts inset(... round ...) and clamps oversized pill radii per CSS spec', () => {
    const rounded = clipPathToSvgPath('inset(0px round 24px)', 400, 200);
    expect(rounded).toContain('M24.00,0.00 L376.00,0.00 A24.00,24.00 0 0 1 400.00,24.00');
    expect(rounded?.endsWith('Z')).toBe(true);

    // Pill radius 9999px on 400x200 clamps cleanly by f = 200 / (9999 + 9999) -> r = 100
    const pill = clipPathToSvgPath('inset(0px round 9999px)', 400, 200);
    expect(pill).toContain('A100.00,100.00 0 0 1 400.00,100.00');

    // Asymmetric 2-axis radii: round 20px 40px / 10px 30px
    const asym = clipPathToSvgPath('inset(10px 20px round 20px 40px / 10px 30px)', 400, 200);
    expect(asym).toContain('A40.00,30.00 0 0 1 380.00,40.00');
  });

  it('returns null for none, zero-size boxes or unsupported clip-path values', () => {
    expect(clipPathToSvgPath('none', 400, 200)).toBeNull();
    expect(clipPathToSvgPath('circle(50%)', 0, 200)).toBeNull();
    expect(clipPathToSvgPath('url(#mask)', 400, 200)).toBeNull();
  });
});
