export const readerZoomPresets = ['fit-width', 'fit-composition', 'actual'] as const;
export type ReaderZoomPreset = typeof readerZoomPresets[number];
export type ReaderZoom = ReaderZoomPreset | number;

const MIN_NUMERIC_ZOOM = 0.1;
const MAX_NUMERIC_ZOOM = 4;
/** Stages taller than this height/width ratio stay fit-width under fit-composition so long canvases never shrink to miniatures. */
const ELONGATED_RATIO = 2.2;

/** Whether a stage or panel is tall enough to stay fit-width and scroll rather than shrinking vertically. */
export function isElongatedStage(width: number, height: number): boolean {
  return Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0 && height / width > ELONGATED_RATIO;
}

/** Fit an authored canvas without enlarging it or changing its proportions. */
export function fitScale(availableWidth: number, designWidth: number): number {
  if (!Number.isFinite(designWidth) || designWidth <= 0) {
    throw new RangeError('Enceinte: design width must be a positive finite number.');
  }
  if (!Number.isFinite(availableWidth) || availableWidth < 0) {
    throw new RangeError('Enceinte: available width must be a non-negative finite number.');
  }
  return Math.min(1, availableWidth / designWidth);
}

export function parseReaderZoom(raw: string | number | undefined): ReaderZoom | null {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw > 0 ? Math.min(MAX_NUMERIC_ZOOM, Math.max(MIN_NUMERIC_ZOOM, raw)) : null;
  }
  const value = raw?.trim();
  if (!value) return 'fit-width';
  if (readerZoomPresets.includes(value as ReaderZoomPreset)) return value as ReaderZoomPreset;
  if (/^\d+(?:\.\d+)?$/.test(value)) {
    const parsed = Number.parseFloat(value);
    return parsed > 0 ? Math.min(MAX_NUMERIC_ZOOM, Math.max(MIN_NUMERIC_ZOOM, parsed)) : null;
  }
  return null;
}

/** Resolve uniform display scale for fit-width, fit-composition, actual or explicit numeric zoom. */
export function computeScale(
  zoom: ReaderZoom,
  availableWidth: number,
  availableHeight: number,
  designWidth: number,
  designHeight: number,
): number {
  if (typeof zoom === 'number') {
    if (!Number.isFinite(zoom) || zoom <= 0) {
      throw new RangeError('Enceinte: numeric zoom must be positive and finite.');
    }
    return Math.min(MAX_NUMERIC_ZOOM, Math.max(MIN_NUMERIC_ZOOM, zoom));
  }
  if (zoom === 'actual') return 1;
  const widthScale = fitScale(availableWidth, designWidth);
  if (zoom === 'fit-width') return widthScale;
  // fit-composition: fit within viewport height too, except elongated vertical stages.
  if (!Number.isFinite(designHeight) || !Number.isFinite(availableHeight)
    || designHeight <= 0 || availableHeight <= 0 || designHeight / designWidth > ELONGATED_RATIO) {
    return widthScale;
  }
  return Math.min(widthScale, availableHeight / designHeight);
}
