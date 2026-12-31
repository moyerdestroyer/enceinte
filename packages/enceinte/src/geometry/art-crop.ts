export interface ArtCropRect {
  /** Left edge as a 0–1 fraction of the source image width. */
  left: number;
  /** Top edge as a 0–1 fraction of the source image height. */
  top: number;
  /** Right edge as a 0–1 fraction of the source image width. */
  right: number;
  /** Bottom edge as a 0–1 fraction of the source image height. */
  bottom: number;
}

export interface ArtCropBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

function parsePercent(token: string): number | null {
  const trimmed = token.trim();
  if (trimmed === '0') return 0;
  const match = /^([+-]?(?:\d+\.?\d*|\.\d+))%$/.exec(trimmed);
  if (!match) return null;
  const value = Number.parseFloat(match[1]!);
  return Number.isFinite(value) ? value / 100 : null;
}

/**
 * Parse `--enc-art-crop: left top right bottom` in source-image percentages
 * (e.g. `12% 23% 92% 78%`). Returns null for `none` or invalid syntax.
 */
export function parseArtCrop(raw: string | null | undefined): ArtCropRect | null {
  const trimmed = raw?.trim() ?? '';
  if (!trimmed || trimmed.toLowerCase() === 'none') return null;
  const parts = trimmed.split(/\s+/);
  if (parts.length !== 4) return null;
  const left = parsePercent(parts[0]!);
  const top = parsePercent(parts[1]!);
  const right = parsePercent(parts[2]!);
  const bottom = parsePercent(parts[3]!);
  if (left === null || top === null || right === null || bottom === null) return null;
  if (left < 0 || top < 0 || right > 1 || bottom > 1) return null;
  if (!(right > left) || !(bottom > top)) return null;
  return { left, top, right, bottom };
}

/**
 * Compute uniform-scale design-pixel box for an `.enc-art--layer` image so that
 * the source crop rectangle covers its containing frame and stays centered.
 */
export function computeArtCropBox(
  crop: ArtCropRect,
  frameWidth: number,
  frameHeight: number,
  naturalWidth: number,
  naturalHeight: number,
): ArtCropBox | null {
  if (
    !(frameWidth > 0) || !(frameHeight > 0)
    || !(naturalWidth > 0) || !(naturalHeight > 0)
  ) return null;
  const cropW = crop.right - crop.left;
  const cropH = crop.bottom - crop.top;
  if (!(cropW > 0) || !(cropH > 0)) return null;
  const ratio = naturalHeight / naturalWidth;
  const width = Math.max(frameWidth / cropW, frameHeight / (cropH * ratio));
  const height = width * ratio;
  const x = frameWidth / 2 - width * ((crop.left + crop.right) / 2);
  const y = frameHeight / 2 - height * ((crop.top + crop.bottom) / 2);
  if (!Number.isFinite(width) || !Number.isFinite(height) || !Number.isFinite(x) || !Number.isFinite(y)) {
    return null;
  }
  return { x, y, width, height };
}
