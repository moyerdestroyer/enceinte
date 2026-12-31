import type { BalloonShape } from './shapes.js';

const CONTOURED_SHAPES = new Set<BalloonShape>(['oval', 'cloud', 'burst']);

export function shouldContourWrap(shape: BalloonShape, rawFit: string): boolean {
  const mode = rawFit.trim().toLowerCase();
  if (mode === 'box' || mode === 'none') return false;
  if (mode === 'contour') return true;
  return CONTOURED_SHAPES.has(shape);
}

/**
 * Compute left and right content-box intrusions (in px) for a balloon contour
 * at vertical offset `localY` inside the content box.
 */
export function contourIntrusionsAtY(
  shape: BalloonShape,
  outerWidth: number,
  outerHeight: number,
  contentTop: number,
  contentLeft: number,
  innerWidth: number,
  localY: number,
  intrusionScale = 1,
): { left: number; right: number } {
  const maxIntrusion = innerWidth * 0.34;
  const rxOuter = outerWidth / 2;
  const ryOuter = outerHeight / 2;
  const radialScale = shape === 'burst' ? 0.84 : shape === 'cloud' ? 0.90 : 0.94;
  const a = rxOuter * radialScale;
  const b = ryOuter * radialScale;
  const outerY = contentTop + localY;
  const dy = (outerY - ryOuter) / Math.max(1, b);
  const clampedDy = Math.max(-0.96, Math.min(0.96, dy));
  const chordHalf = a * Math.sqrt(Math.max(0.08, 1 - clampedDy * clampedDy));

  const outerLeft = rxOuter - chordHalf;
  const left = Math.max(0, Math.min(maxIntrusion, (outerLeft - contentLeft) * intrusionScale));

  const outerRight = rxOuter + chordHalf;
  const contentRight = contentLeft + innerWidth;
  const right = Math.max(0, Math.min(maxIntrusion, (contentRight - outerRight) * intrusionScale));
  return { left, right };
}

/**
 * Available horizontal chord width (in px) inside a balloon's content box at `localY`.
 */
export function contourChordWidth(
  shape: BalloonShape,
  outerWidth: number,
  outerHeight: number,
  contentTop: number,
  contentLeft: number,
  innerWidth: number,
  localY: number,
  intrusionScale = 1,
): number {
  const { left, right } = contourIntrusionsAtY(
    shape, outerWidth, outerHeight, contentTop, contentLeft, innerWidth, localY, intrusionScale,
  );
  return Math.max(1, innerWidth - left - right);
}

/**
 * Compute left and right CSS `shape-outside: polygon(...)` values for two
 * half-width float rails (`halfW × innerHeight` px) inside a balloon's content box.
 *
 * At each vertical sample `y` in `0..innerHeight`, we map `y` into the full
 * balloon border-box `0..outerHeight` and compute how far inward from the
 * content box edge the contour tapers, clamping so every line retains usable width.
 */
export function buildContourRailPolygons(
  shape: BalloonShape,
  outerWidth: number,
  outerHeight: number,
  contentTop: number,
  contentLeft: number,
  innerWidth: number,
  innerHeight: number,
  intrusionScale = 1,
  minWordWidth = 0,
): { leftPolygon: string; rightPolygon: string; halfWidth: number } | null {
  if (!(innerWidth >= 48) || !(innerHeight >= 24) || !(outerWidth > 0) || !(outerHeight > 0)) {
    return null;
  }

  const halfWidth = innerWidth / 2;
  const steps = 10;
  let effectiveScale = intrusionScale;

  if (minWordWidth > 0) {
    let maxIntrusionSum = 0;
    for (let i = 0; i <= steps; i++) {
      const localY = (i / steps) * innerHeight;
      const { left, right } = contourIntrusionsAtY(
        shape, outerWidth, outerHeight, contentTop, contentLeft, innerWidth, localY, 1,
      );
      if (left + right > maxIntrusionSum) maxIntrusionSum = left + right;
    }
    if (maxIntrusionSum > 0) {
      const maxSafeTotal = Math.max(0, innerWidth - minWordWidth - 6);
      effectiveScale = Math.min(intrusionScale, maxSafeTotal / maxIntrusionSum);
    }
    if (effectiveScale < 0.2) return null;
  }

  const leftPts: string[] = ['0px 0px'];
  const rightPts: string[] = [`${halfWidth.toFixed(2)}px 0px`];

  for (let i = 0; i <= steps; i++) {
    const localY = (i / steps) * innerHeight;
    const { left, right } = contourIntrusionsAtY(
      shape, outerWidth, outerHeight, contentTop, contentLeft, innerWidth, localY, effectiveScale,
    );
    leftPts.push(`${left.toFixed(2)}px ${localY.toFixed(2)}px`);
    rightPts.push(`${(halfWidth - right).toFixed(2)}px ${localY.toFixed(2)}px`);
  }

  leftPts.push(`0px ${innerHeight.toFixed(2)}px`);
  rightPts.push(`${halfWidth.toFixed(2)}px ${innerHeight.toFixed(2)}px`);

  return {
    halfWidth,
    leftPolygon: `polygon(${leftPts.join(', ')})`,
    rightPolygon: `polygon(${rightPts.join(', ')})`,
  };
}
