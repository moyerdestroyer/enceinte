import { describe, expect, it } from 'vitest';
import { computeArtCropBox, parseArtCrop } from '../src/geometry/art-crop.js';

describe('parseArtCrop', () => {
  it('parses valid source-image percentage rectangles', () => {
    expect(parseArtCrop('12% 23% 92% 78%')).toEqual({
      left: 0.12,
      top: 0.23,
      right: 0.92,
      bottom: 0.78,
    });
    expect(parseArtCrop('0 0 100% 100%')).toEqual({
      left: 0,
      top: 0,
      right: 1,
      bottom: 1,
    });
  });

  it('rejects none, empty and malformed values', () => {
    expect(parseArtCrop('')).toBeNull();
    expect(parseArtCrop('none')).toBeNull();
    expect(parseArtCrop('10% 20% 80%')).toBeNull();
    expect(parseArtCrop('10px 20px 80px 90px')).toBeNull();
    expect(parseArtCrop('50% 0% 50% 100%')).toBeNull();
    expect(parseArtCrop('0% 80% 100% 20%')).toBeNull();
    expect(parseArtCrop('-5% 0% 100% 100%')).toBeNull();
    expect(parseArtCrop('0% 0% 105% 100%')).toBeNull();
  });
});

describe('computeArtCropBox', () => {
  it('fits a crop rectangle uniformly to cover the frame and centers it', () => {
    // 1000x1500 portrait image (ratio 1.5), frame 400x300, crop 0%..100% horizontally, 20%..60% vertically.
    // Width needed for horizontal: 400 / 1 = 400.
    // Width needed for vertical: 300 / (0.4 * 1.5) = 500 -> height = 750.
    // Center of crop is (0.5, 0.4) -> x = 200 - 250 = -50, y = 150 - 300 = -150.
    const box = computeArtCropBox({ left: 0, top: 0.2, right: 1, bottom: 0.6 }, 400, 300, 1000, 1500);
    expect(box).not.toBeNull();
    expect(box!.width).toBeCloseTo(500, 5);
    expect(box!.height).toBeCloseTo(750, 5);
    expect(box!.x).toBeCloseTo(-50, 5);
    expect(box!.y).toBeCloseTo(-150, 5);
  });

  it('scales by width when horizontal crop is the tighter axis', () => {
    // Square 1000x1000 image (ratio 1), frame 400x200, crop 25%..75% horizontally, 0%..100% vertically.
    // Width needed for horizontal: 400 / 0.5 = 800; vertical: 200 / 1 = 200 -> width = 800, height = 800.
    const box = computeArtCropBox({ left: 0.25, top: 0, right: 0.75, bottom: 1 }, 400, 200, 1000, 1000);
    expect(box).not.toBeNull();
    expect(box!.width).toBeCloseTo(800, 5);
    expect(box!.height).toBeCloseTo(800, 5);
    expect(box!.x).toBeCloseTo(-200, 5);
    expect(box!.y).toBeCloseTo(-300, 5);
  });

  it('returns null for non-positive dimensions', () => {
    const valid = { left: 0, top: 0, right: 1, bottom: 1 };
    expect(computeArtCropBox(valid, 0, 300, 1000, 1000)).toBeNull();
    expect(computeArtCropBox(valid, 400, 300, 0, 1000)).toBeNull();
  });
});
