import { clearCache } from '@chenglou/pretext';
import {
  layoutNextRichInlineLineRange,
  measureRichInlineStats,
  prepareRichInline,
  walkRichInlineLineRanges,
  type PreparedRichInline,
  type RichInlineCursor,
  type RichInlineItem,
} from '@chenglou/pretext/rich-inline';
import { contourChordWidth } from './contour-rails.js';
import type { BalloonShape } from './shapes.js';

const CURVED_SHAPES = new Set<BalloonShape>(['oval', 'cloud', 'burst']);

export interface AutoSizeMetrics {
  singleLineOuterW: number;
  singleLineOuterH: number;
  minOuterW: number;
  maxOuterW: number;
  padX: number;
  padY: number;
  lineHeight: number;
  hasExplicitBreak: boolean;
}

export interface AutoSizeCandidate {
  width: number;
  height: number;
  lineWidths: number[];
}

export function resolveTargetAspect(shape: BalloonShape, rawAspect: string): number | null {
  const value = rawAspect.trim().toLowerCase();
  if (value === 'none' || value === 'off') return null;
  if (value && value !== 'auto') {
    const parsed = Number.parseFloat(value);
    if (Number.isFinite(parsed) && parsed >= 0.4 && parsed <= 6) return parsed;
  }
  return CURVED_SHAPES.has(shape) ? 1.55 : 1.85;
}

/**
 * Solve `(innerW + padX) / (textArea / innerW + padY) = targetAspect` for `outerW`.
 */
export function computeIdealOuterWidth(
  metrics: AutoSizeMetrics,
  targetAspect: number,
  contourFactor = 1,
): number {
  const { singleLineOuterW, singleLineOuterH, minOuterW, maxOuterW, padX, padY, lineHeight, hasExplicitBreak } = metrics;
  const floorW = Math.min(maxOuterW, Math.max(1, minOuterW));

  if (hasExplicitBreak) {
    return Math.max(floorW, Math.min(maxOuterW, Math.ceil(singleLineOuterW)));
  }

  // Keep short 1–3 word utterances on a single line instead of forcing awkward splits.
  if (singleLineOuterW <= maxOuterW && singleLineOuterW / Math.max(1, singleLineOuterH) <= 2.25) {
    return Math.max(floorW, Math.ceil(singleLineOuterW));
  }

  const singleLineTextW = Math.max(1, singleLineOuterW - padX);
  const textArea = singleLineTextW * Math.max(1, lineHeight) * contourFactor;
  const b = padX - targetAspect * padY;
  const discriminant = Math.max(0, b * b + 4 * targetAspect * textArea);
  const innerW = Math.max(1, (-b + Math.sqrt(discriminant)) / 2);
  const outerW = Math.ceil(innerW + padX);
  return Math.max(floorW, Math.min(maxOuterW, outerW));
}

export function candidateWidths(seedOuterW: number, minOuterW: number, maxOuterW: number): number[] {
  const floorW = Math.min(maxOuterW, Math.max(1, Math.ceil(minOuterW)));
  const ceilW = Math.max(floorW, Math.floor(maxOuterW));
  // Broad sweep so long words (e.g. "RELATIONSHIPS", "COMMUNICATION") can
  // escape choppy narrow wraps and settle into clean 3–4 line diamond blocks.
  const multipliers = [0.78, 0.88, 0.96, 1.04, 1.12, 1.22, 1.34, 1.48, 1.64];
  const seen = new Set<number>();
  const widths: number[] = [];
  for (const mult of multipliers) {
    const w = Math.max(floorW, Math.min(ceilW, Math.round(seedOuterW * mult)));
    if (!seen.has(w)) {
      seen.add(w);
      widths.push(w);
    }
  }
  return widths;
}

export function scoreAutoSizeCandidate(
  candidate: AutoSizeCandidate,
  padX: number,
  targetAspect: number,
  curved: boolean,
  contourAllowance = 0,
): { score: number; snappedWidth: number } {
  const { lineWidths } = candidate;
  const lineCount = lineWidths.length;
  const maxLineWidth = lineCount > 0 ? Math.max(...lineWidths) : 0;
  const snappedWidth = Math.min(
    candidate.width,
    Math.ceil(maxLineWidth + padX + contourAllowance),
  );
  const effectiveW = Math.max(1, snappedWidth);
  const effectiveH = Math.max(1, candidate.height);

  // 1. Symmetric aspect-ratio closeness (gentle weight so clean line breaks win).
  const aspectError = Math.abs(Math.log((effectiveW / effectiveH) / targetAspect));

  // 2. Line-balance & fill efficiency: penalize ragged gaps and stranded short words
  //    (both interior islands like "AND" and trailing widows).
  let raggedPenalty = 0;
  let shortLinePenalty = 0;
  let silhouettePenalty = 0;

  if (lineCount >= 2 && maxLineWidth > 0) {
    const avgRatio = lineWidths.reduce((sum, w) => sum + w, 0) / (lineCount * maxLineWidth);
    raggedPenalty = Math.max(0, 0.82 - avgRatio) * 1.8;

    for (let i = 0; i < lineCount; i++) {
      const ratio = lineWidths[i]! / maxLineWidth;
      const isEdge = i === 0 || i === lineCount - 1;
      // Interior short lines (e.g. a lone "AND" on line 4 of 5) look terrible;
      // edge lines may taper slightly in an oval, but still shouldn't be tiny slivers.
      const threshold = isEdge ? 0.42 : 0.54;
      if (ratio < threshold) {
        const deficit = (threshold - ratio) / threshold;
        shortLinePenalty += isEdge ? deficit * 0.55 : deficit * 1.1;
      }

      if (curved && lineCount >= 3) {
        // Normalized vertical center of line i in [-1, 1].
        const yNorm = ((i + 0.5) / lineCount) * 2 - 1;
        const idealChord = Math.sqrt(Math.max(0.25, 1 - (0.76 * yNorm) ** 2));
        // Penalize wide lines jammed into the narrow top/bottom arcs of an oval.
        if (ratio > idealChord + 0.04) {
          silhouettePenalty += (ratio - idealChord) * 0.9;
        }
      }
    }
  }

  const slack = Math.max(0, candidate.width - snappedWidth) / Math.max(1, candidate.width);
  return {
    score: 1.15 * aspectError + raggedPenalty + shortLinePenalty + silhouettePenalty + 0.08 * slack,
    snappedWidth: effectiveW,
  };
}

export interface PretextRichBalloonInput {
  /** Paragraphs separated by explicit `<br>` breaks; each paragraph is a list of styled inline runs. */
  paragraphs: readonly (readonly RichInlineItem[])[];
  whiteSpace?: 'normal' | 'pre-wrap';
  wordBreak?: 'normal' | 'keep-all';
  shape: BalloonShape;
  willContour: boolean;
  /** Native min-content border box before contour floats are inserted. */
  intrinsicWidth?: number;
  targetAspect: number;
  maxOuterW: number;
  padX: number;
  padY: number;
  contentTop: number;
  contentLeft: number;
  lineHeight: number;
}

/**
 * Simulate line breaking for one or more rich-inline paragraphs (`<br>` or `<p>` separated)
 * inside a balloon's actual contour or rectangular content box with zero DOM reflows.
 */
export function layoutRichParagraphsInBalloon(
  preparedList: readonly PreparedRichInline[],
  shape: BalloonShape,
  outerWidth: number,
  contentTop: number,
  contentLeft: number,
  padX: number,
  padY: number,
  lineHeight: number,
  willContour: boolean,
): { lineWidths: number[]; height: number } {
  const innerWidth = Math.max(1, outerWidth - padX);
  if (!willContour) {
    const lineWidths: number[] = [];
    for (const prepared of preparedList) {
      let pushed = false;
      walkRichInlineLineRanges(prepared, innerWidth, (line) => {
        lineWidths.push(line.width);
        pushed = true;
      });
      if (!pushed) lineWidths.push(0);
    }
    return { lineWidths, height: Math.max(1, lineWidths.length) * lineHeight + padY };
  }

  let estLines = 0;
  for (const prepared of preparedList) {
    estLines += Math.max(1, walkRichInlineLineRanges(prepared, innerWidth, () => {}));
  }
  estLines = Math.max(1, estLines);

  let lineWidths: number[] = [];
  for (let pass = 0; pass < 2; pass++) {
    const estOuterH = estLines * lineHeight + padY;
    lineWidths = [];
    let lineIdx = 0;
    for (const prepared of preparedList) {
      let cursor: RichInlineCursor = { itemIndex: 0, segmentIndex: 0, graphemeIndex: 0 };
      let pushed = false;
      for (let i = 0; i < 64; i++) {
        const localY = (lineIdx + 0.5) * lineHeight;
        const chordW = contourChordWidth(shape, outerWidth, estOuterH, contentTop, contentLeft, innerWidth, localY);
        const next = layoutNextRichInlineLineRange(prepared, chordW, cursor);
        if (!next) break;
        lineWidths.push(next.width);
        lineIdx++;
        pushed = true;
        if (next.end.itemIndex === cursor.itemIndex
          && next.end.segmentIndex === cursor.segmentIndex
          && next.end.graphemeIndex === cursor.graphemeIndex) break;
        cursor = next.end;
      }
      if (!pushed) {
        lineWidths.push(0);
        lineIdx++;
      }
    }
    const nextLines = Math.max(1, lineWidths.length);
    if (nextLines === estLines) break;
    estLines = nextLines;
  }
  return { lineWidths, height: Math.max(1, lineWidths.length) * lineHeight + padY };
}

/**
 * Compute optimal outer balloon width in memory via Pretext rich-inline (supporting
 * mixed bold/italic/inline spans and explicit `<br>` breaks) with zero DOM reflows.
 */
export function solveRichBalloonWidthWithPretext(input: PretextRichBalloonInput): number | null {
  const {
    paragraphs, whiteSpace = 'normal', wordBreak = 'normal',
    shape, willContour, targetAspect, maxOuterW, padX, padY, contentTop, contentLeft, lineHeight,
  } = input;
  const nonEmpty = paragraphs.filter((runs) => runs.some((run) => run.text.trim().length > 0));
  if (nonEmpty.length === 0 || !(maxOuterW > padX)) return null;

  const preparedList = nonEmpty.map((runs) => prepareRichInline([...runs], { whiteSpace, wordBreak }));
  let maxNaturalW = 0;
  let totalNaturalW = 0;
  for (const prepared of preparedList) {
    const naturalW = measureRichInlineStats(prepared, 1e6).maxLineWidth;
    maxNaturalW = Math.max(maxNaturalW, naturalW);
    totalNaturalW += naturalW;
  }
  if (!(maxNaturalW > 0)) return null;

  // At a 1px measure Pretext is allowed to split a word between graphemes.
  // Reserve native unbroken runs (including words spanning inline elements)
  // plus a little clearance where a curved outline meets the first/last line.
  const intrinsic = input.intrinsicWidth ?? padX;
  const clearance = willContour && totalNaturalW + padX > intrinsic + 1 ? 6 : 0;
  const minOuterW = Math.min(maxOuterW, Math.max(1, Math.ceil(intrinsic + clearance)));

  // Explicit <br> breaks: keep authored lines unbroken when they fit cleanly;
  // otherwise sweep candidate widths so long broken paragraphs still balance.
  if (paragraphs.length > 1) {
    const unbrokenOuterW = Math.ceil(maxNaturalW + padX + (willContour ? 8 : 4));
    const unbrokenOuterH = paragraphs.length * lineHeight + padY;
    if (unbrokenOuterW <= maxOuterW && unbrokenOuterW / Math.max(1, unbrokenOuterH) <= Math.max(2.6, targetAspect * 1.45)) {
      return Math.max(minOuterW, Math.min(Math.floor(maxOuterW), unbrokenOuterW));
    }
  }

  const singleLineOuterW = Math.ceil(totalNaturalW + padX);
  const singleLineOuterH = lineHeight + padY;
  const seedOuterW = computeIdealOuterWidth({
    singleLineOuterW,
    singleLineOuterH,
    minOuterW,
    maxOuterW,
    padX,
    padY,
    lineHeight,
    hasExplicitBreak: false,
  }, targetAspect, willContour ? 1.06 : 1);

  if (paragraphs.length === 1 && singleLineOuterW <= maxOuterW && singleLineOuterW / Math.max(1, singleLineOuterH) <= 2.25) {
    return Math.max(minOuterW, Math.min(maxOuterW, Math.ceil(seedOuterW)));
  }

  const candidates = candidateWidths(seedOuterW, minOuterW, maxOuterW);
  const curved = CURVED_SHAPES.has(shape);
  let bestWidth = Math.max(minOuterW, Math.min(maxOuterW, Math.ceil(seedOuterW)));
  let bestScore = Number.POSITIVE_INFINITY;

  for (const width of candidates) {
    const { lineWidths, height } = layoutRichParagraphsInBalloon(
      preparedList, shape, width, contentTop, contentLeft, padX, padY, lineHeight, willContour,
    );
    const activeWidths = lineWidths.filter((w) => w > 0);
    if (activeWidths.length === 0) continue;
    const contourAllowance = willContour && activeWidths.length >= 2 ? 8 : 4;
    const { score, snappedWidth } = scoreAutoSizeCandidate(
      { width, height, lineWidths: activeWidths },
      padX,
      targetAspect,
      curved,
      contourAllowance,
    );
    if (score < bestScore) {
      bestScore = score;
      bestWidth = Math.max(minOuterW, Math.min(Math.floor(maxOuterW), snappedWidth));
    }
  }
  return bestWidth;
}

export interface TightBlockInput {
  paragraphs: readonly (readonly RichInlineItem[])[];
  maxOuterW: number;
  padX: number;
  paragraphGapLines?: number;
  whiteSpace?: 'normal' | 'pre-wrap';
  wordBreak?: 'normal' | 'keep-all';
}

/**
 * Line-count-preserving shrink-wrap solver via Pretext rich-inline (zero DOM reflows).
 * Finds the narrowest outer width that keeps the exact same line count as `maxOuterW`,
 * eliminating wide ragged boxes and 1-word widows on chat bubbles, sticky notes and headings.
 */
export function solveTightBlockWidthWithPretext(input: TightBlockInput): number | null {
  const {
    paragraphs,
    maxOuterW,
    padX,
    whiteSpace = 'normal',
    wordBreak = 'normal',
  } = input;
  const maxInnerW = Math.floor(maxOuterW - padX);
  if (!(maxInnerW > 16)) return null;

  const nonEmpty = paragraphs.filter((runs) => runs.some((run) => run.text.trim().length > 0));
  if (nonEmpty.length === 0) return null;

  const preparedList = nonEmpty.map((runs) => prepareRichInline([...runs], { whiteSpace, wordBreak }));
  let minWordW = 1;
  const measureAt = (innerW: number): { lines: number; maxLineW: number } => {
    let lines = 0;
    let maxLineW = 0;
    for (const prepared of preparedList) {
      const stats = measureRichInlineStats(prepared, Math.max(1, innerW));
      lines += Math.max(1, stats.lineCount);
      if (stats.maxLineWidth > maxLineW) maxLineW = stats.maxLineWidth;
    }
    return { lines, maxLineW };
  };

  for (const prepared of preparedList) {
    minWordW = Math.max(minWordW, measureRichInlineStats(prepared, 1).maxLineWidth);
  }

  const base = measureAt(maxInnerW);
  if (base.lines <= 1 && nonEmpty.length <= 1) return null;

  let lo = Math.min(maxInnerW, Math.max(1, Math.ceil(minWordW)));
  let hi = maxInnerW;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (measureAt(mid).lines <= base.lines) hi = mid;
    else lo = mid + 1;
  }

  const tight = measureAt(lo);
  // Add a small subpixel safety buffer so browser font hinting never adds an extra wrap.
  const snappedOuterW = Math.min(Math.floor(maxOuterW), Math.ceil(Math.max(lo, tight.maxLineW) + padX + 4));
  return snappedOuterW < maxOuterW - 3 ? snappedOuterW : null;
}

function createOpticalCache(doc: Document) {
  return {
    canvas: doc.createElement('canvas'),
    opticalCache: new Map<string, number>(),
    dropCapCache: new Map<string, OpticalDropCapMetrics>(),
  };
}

const opticalCaches = new WeakMap<Document, ReturnType<typeof createOpticalCache>>();
function cacheFor(doc: Document) {
  const cache = opticalCaches.get(doc) ?? createOpticalCache(doc);
  opticalCaches.set(doc, cache);
  return cache;
}

/**
 * Compute vertical padding shift (in px) needed to optically center glyph ink
 * inside its CSS line box. Positive values shift ink downward (more top padding,
 * less bottom padding) while keeping total balloon height unchanged.
 */
export function measureOpticalCenterShift(
  doc: Document,
  font: string,
  allCaps: boolean,
): number {
  const sample = allCaps ? 'HXM' : 'Hxgp';
  const key = `${font}\0${sample}`;
  const { canvas, opticalCache } = cacheFor(doc);
  const cached = opticalCache.get(key);
  if (cached !== undefined) return cached;

  let shift = 0;
  try {
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.font = font;
      const metrics = ctx.measureText(sample);
      const { actualBoundingBoxAscent: aA, actualBoundingBoxDescent: aD, fontBoundingBoxAscent: fA, fontBoundingBoxDescent: fD } = metrics;
      if (Number.isFinite(aA) && Number.isFinite(aD) && Number.isFinite(fA) && Number.isFinite(fD) && fA + fD > 0) {
        const headroom = fA - aA;
        const footroom = fD - aD;
        shift = Math.max(-6, Math.min(6, (footroom - headroom) / 2));
      }
    }
  } catch {
    shift = 0;
  }
  opticalCache.set(key, shift);
  return shift;
}

export interface OpticalDropCapMetrics {
  fontSize: number;
  marginTop: number;
}

/**
 * Compute cross-browser optical font-size and top-offset (in px) for a
 * floated `.enc-drop-cap::first-letter` spanning `lines` lines of body prose.
 */
export function measureOpticalDropCap(
  doc: Document,
  bodyFont: string,
  capFontFamily: string,
  capChar: string,
  lineHeight: number,
  lines = 3,
): OpticalDropCapMetrics | null {
  if (!capChar || !(lineHeight > 0)) return null;
  const key = `${bodyFont}\0${capFontFamily}\0${capChar}\0${lineHeight.toFixed(2)}\0${lines}`;
  const { canvas, dropCapCache } = cacheFor(doc);
  const cached = dropCapCache.get(key);
  if (cached) return cached;

  try {
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.font = bodyFont;
    const bodyM = ctx.measureText('H');
    const bodyCapH = bodyM.actualBoundingBoxAscent;
    if (!(bodyCapH > 0)) return null;

    // Target ink height: from cap-top of line 1 to baseline of line `lines`.
    const targetInkH = (lines - 1) * lineHeight + bodyCapH;

    // Measure cap character at a 100px reference size to get exact cap-height ratio.
    const refSize = 100;
    ctx.font = `700 ${refSize}px ${capFontFamily}`;
    const capM = ctx.measureText(capChar);
    const capInkRatio = capM.actualBoundingBoxAscent / refSize;
    if (!(capInkRatio > 0.2)) return null;

    const fontSize = Math.round((targetInkH / capInkRatio) * 2) / 2;
    const bodyHalfLeading = Math.max(0, (lineHeight - bodyCapH) / 2);
    // With `line-height: 0.85`, CSS positions the cap glyph slightly high/low depending on font metrics.
    const capBoxTopOffset = Math.max(0, (0.85 - capInkRatio) * fontSize * 0.5);
    const marginTop = Math.round(Math.max(0, bodyHalfLeading - capBoxTopOffset) * 2) / 2;

    const result = { fontSize, marginTop };
    dropCapCache.set(key, result);
    return result;
  } catch {
    return null;
  }
}

// Some engines resolve fonts.ready without dispatching loadingdone.
// Share one subscription and cache invalidation per document, including
// when multiple lab readers initialize during the same font load.
function observeFonts(doc: Document) {
  const { fonts } = doc;
  const draws = new Set<() => void>();
  const loaded = () => new Set([...fonts].filter(face => face.status === 'loaded'));
  let previous = loaded();
  const update = () => {
    if (!draws.size) return;
    const current = loaded();
    if (current.size === previous.size && [...current].every(face => previous.has(face))) return;
    previous = current;
    clearCache();
    opticalCaches.delete(doc);
    for (const draw of draws) draw();
  };
  const waitForFonts = () => { void fonts.ready.then(update); };
  fonts.addEventListener('loading', waitForFonts);
  fonts.addEventListener('loadingdone', update);
  waitForFonts();
  return {
    draws,
    disconnect() {
      fonts.removeEventListener('loading', waitForFonts);
      fonts.removeEventListener('loadingdone', update);
    },
  };
}

const subscriptions = new WeakMap<Document, ReturnType<typeof observeFonts>>();
export function watchLetteringFonts(doc: Document, draw: () => void) {
  const subscription = subscriptions.get(doc) ?? observeFonts(doc);
  subscriptions.set(doc, subscription);
  subscription.draws.add(draw);
  return () => {
    subscription.draws.delete(draw);
    if (subscription.draws.size === 0) {
      subscription.disconnect();
      subscriptions.delete(doc);
    }
  };
}
