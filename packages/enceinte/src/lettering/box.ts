import { balloonGeometry, balloonShapes } from './shapes.js';
import type { BalloonShape } from './shapes.js';

export interface LetteringBounds {
  shape: BalloonShape;
  width: number;
  height: number;
  stroke: number;
  radius: number;
  borderLeft: number;
  borderTop: number;
  safe: { x: number; y: number; width: number; height: number };
}

// Painting, automatic sizing and diagnostics must agree on an unqualified
// balloon, including voice presets that select their own default silhouette.
export function resolveBalloonShape(balloon: HTMLElement, style: CSSStyleDeclaration): BalloonShape | null {
  const name = style.getPropertyValue('--enc-balloon-shape').trim() as BalloonShape | 'auto' | '';
  if (name && name !== 'auto') return balloonShapes.includes(name) ? name : null;
  if (balloon.classList.contains('enc-balloon--thought')) return 'cloud';
  if (balloon.classList.contains('enc-balloon--shout')) return 'burst';
  if (balloon.classList.contains('enc-balloon--electronic')) return 'angular';
  return 'oval';
}

export function measureBalloonBox(
  balloon: HTMLElement,
  style: CSSStyleDeclaration,
  shape = resolveBalloonShape(balloon, style),
): LetteringBounds | null {
  if (!shape) return null;
  const borderLeft = Number.parseFloat(style.borderLeftWidth);
  const borderTop = Number.parseFloat(style.borderTopWidth);
  const width = Number.parseFloat(style.width) + (style.boxSizing === 'border-box' ? 0
    : Number.parseFloat(style.paddingLeft) + Number.parseFloat(style.paddingRight) + borderLeft + Number.parseFloat(style.borderRightWidth));
  const height = Number.parseFloat(style.height) + (style.boxSizing === 'border-box' ? 0
    : Number.parseFloat(style.paddingTop) + Number.parseFloat(style.paddingBottom) + borderTop + Number.parseFloat(style.borderBottomWidth));
  if (![width, height].every((value) => Number.isFinite(value) && value > 0)) return null;
  const stroke = borderTop;
  const radius = Math.max(0, Number.parseFloat(style.getPropertyValue('--enc-balloon-radius')) || 0);
  const geometry = balloonGeometry(shape, width, height, { stroke, radius });
  return { shape, width, height, stroke, radius, borderLeft, borderTop, safe: geometry.safeBounds };
}

/** Fractional, unscaled border-box coordinates shared by paint and measurement. */
export function getLetteringBounds(balloon: HTMLElement, style?: CSSStyleDeclaration): LetteringBounds | null {
  const resolved = style ?? balloon.ownerDocument.defaultView?.getComputedStyle(balloon);
  if (!resolved) return null;
  return measureBalloonBox(balloon, resolved);
}
