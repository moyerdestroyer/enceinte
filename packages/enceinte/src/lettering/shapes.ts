import { attachTailsToContour, buildShapeContour } from './tails.js';
import type { ResolvedTailStyle, TailPoint, TailTarget } from './tails.js';

export const balloonShapes = ['oval', 'rounded-rectangle', 'capsule', 'cloud', 'burst', 'angular'] as const;
export type BalloonShape = typeof balloonShapes[number];

export interface BalloonGeometryOptions {
  stroke?: number;
  radius?: number;
  inset?: number;
  tails?: readonly TailTarget[];
  tailStyle?: ResolvedTailStyle;
  tailWidth?: number;
  tailCurve?: number;
  tailLength?: number | undefined;
}

export interface BalloonGeometry {
  path: string;
  /** Conservative interior text region in design pixels for measurement and fit guides. */
  safeBounds: { x: number; y: number; width: number; height: number };
  /** Number of tails rendered on this outline. */
  renderedTails: number;
  /** Indices of requested tails omitted because they fell inside or collided on the contour. */
  rejectedTailIndices: number[];
  /** Rendered tail tip coordinates in balloon-local design pixels. */
  tailTips: TailPoint[];
}

/** One geometry model for decorative fill, stroke, tails and text measurement. */
export function balloonGeometry(
  shape: BalloonShape, width: number, height: number,
  {
    stroke = 3,
    radius = 24,
    inset: requestedInset = stroke / 2 + 0.5,
    tails = [],
    tailStyle = 'straight',
    tailWidth = 26,
    tailCurve = 0.22,
    tailLength,
  }: BalloonGeometryOptions = {},
): BalloonGeometry {
  if (![width, height].every((value) => Number.isFinite(value) && value > 0)
    || ![stroke, radius, requestedInset, tailWidth].every((value) => Number.isFinite(value) && value >= 0)
    || !Number.isFinite(tailCurve)
    || (tailLength !== undefined && (!Number.isFinite(tailLength) || tailLength <= 0))) {
    throw new RangeError('Balloon bounds must be positive; stroke, radius and tail dimensions must be finite.');
  }
  const inset = Math.min(requestedInset, width / 8, height / 8);
  const w = width - inset * 2;
  const h = height - inset * 2;
  const contour = buildShapeContour(shape, width, height, inset, radius);
  const attached = attachTailsToContour(contour, {
    width, height, stroke, style: tailStyle, tailWidth, tailCurve, tailLength, targets: tails,
  });
  const margin = shape === 'burst' ? 0.25 : 0.22;
  return {
    path: attached.path,
    safeBounds: {
      x: inset + w * margin, y: inset + h * margin,
      width: w * (1 - 2 * margin), height: h * (1 - 2 * margin),
    },
    renderedTails: attached.renderedCount,
    rejectedTailIndices: attached.rejectedIndices,
    tailTips: attached.tips,
  };
}

