export const effectPresets = ['fade', 'rise', 'pop', 'flash', 'shake', 'wipe'] as const;
export type EffectPreset = typeof effectPresets[number];

export const effectTriggers = ['enter', 'stage', 'manual'] as const;
export type EffectTrigger = typeof effectTriggers[number];

export const atmospherePresets = [
  'rain', 'snow', 'motes', 'sunbeams', 'mist', 'vignette', 'halftone', 'lightning',
  'speed-lines', 'focus-lines',
] as const;
export type AtmospherePreset = typeof atmospherePresets[number];

export const motionPreferences = ['auto', 'reduced'] as const;
export type MotionPreference = typeof motionPreferences[number];

export interface EffectEventDetail {
  element: HTMLElement;
  effect: EffectPreset;
  trigger: EffectTrigger;
}

export function parseEffectPreset(raw: string | null | undefined): EffectPreset | null {
  const value = raw?.trim().toLowerCase();
  if (!value) return null;
  return (effectPresets as readonly string[]).includes(value) ? (value as EffectPreset) : null;
}

export function parseEffectTrigger(raw: string | null | undefined): EffectTrigger {
  const value = raw?.trim().toLowerCase();
  if (value && (effectTriggers as readonly string[]).includes(value)) {
    return value as EffectTrigger;
  }
  return 'enter';
}

export function parseParallaxFactor(raw: string | null | undefined): number {
  const value = raw?.trim();
  if (!value) return 0;
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function parseMotionPreference(raw: string | null | undefined): MotionPreference | null {
  const value = raw?.trim().toLowerCase();
  if (!value) return null;
  return (motionPreferences as readonly string[]).includes(value) ? (value as MotionPreference) : null;
}

/**
 * Map an element's viewport center against the viewport midpoint into a bounded
 * design-space displacement in px. Returns 0 when factor or viewport is zero.
 */
export function computeParallaxShift(
  elementCenter: number,
  viewportSpan: number,
  factor: number,
  range = 64,
): number {
  if (!Number.isFinite(elementCenter) || !Number.isFinite(viewportSpan) || viewportSpan <= 0
    || !Number.isFinite(factor) || factor === 0 || !Number.isFinite(range) || range <= 0) {
    return 0;
  }
  const normalized = (elementCenter - viewportSpan / 2) / (viewportSpan * 0.5);
  const clamped = Math.max(-1, Math.min(1, normalized));
  const raw = clamped * -range * factor;
  const maxBound = range * Math.abs(factor);
  const bounded = Math.max(-maxBound, Math.min(maxBound, raw));
  return Math.round(bounded * 10) / 10 || 0;
}
