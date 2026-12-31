import { setLocale } from '@chenglou/pretext';
import {
  measureRichInlineStats,
  prepareRichInline,
  type PreparedRichInline,
} from '@chenglou/pretext/rich-inline';
import { constrainedTextBody, metricProperties, readTypography } from './typography.js';
import { layoutRichParagraphsInBalloon } from './auto-size.js';
import { shouldContourWrap } from './contour-rails.js';
import { balloonGeometry } from './shapes.js';
import { measureBalloonBox } from './box.js';
import type { LetteringBounds } from './box.js';
import { findFittingWidth } from './search.js';

export interface LetteringMeasureOptions {
  /** Author-approved border-box width range; suggestions keep the current height and type. */
  minWidth?: number | undefined;
  maxWidth?: number | undefined;
  step?: number | undefined;
  signal?: AbortSignal | undefined;
}

export interface LetteringMeasurement {
  status: 'fits' | 'overflow';
  backend: 'pretext' | 'dom';
  reason: string | null;
  bounds: LetteringBounds;
  rendered: { x: number; y: number; width: number; height: number; paintWidth: number; paintHeight: number; overflow: boolean };
  predicted: { height: number; lineCount: number; maxLineWidth: number } | null;
  /** Agreement at the currently rendered width; candidate widths remain estimates. */
  verified: boolean;
  suggestion: { width: number; height: number; textWidth: number; lineCount: number; maxLineWidth: number } | null;
}

const abort = (signal?: AbortSignal) => signal?.throwIfAborted();

async function cancellable<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  abort(signal);
  if (!signal) return promise;
  let cancel: () => void = () => {};
  const interrupted = new Promise<never>((_resolve, reject) => {
    cancel = () => reject(signal.reason);
    signal.addEventListener('abort', cancel, { once: true });
  });
  try { return await Promise.race([promise, interrupted]); }
  finally { signal.removeEventListener('abort', cancel); }
}

// The balloon's scroll area includes its outline, tails and any compound
// siblings. Measure only live text fragments, without hiding or moving nodes.
// Ranges and the border box share viewport coordinates, including reader zoom.
function textOverhang(balloon: HTMLElement, bounds: LetteringBounds, textNodes: Node[]) {
  const box = balloon.getBoundingClientRect();
  if (!box.width || !box.height) return { horizontal: 0, vertical: 0 };
  const doc = balloon.ownerDocument;
  const range = doc.createRange();
  let left = box.left;
  let right = box.right;
  let top = box.top;
  let bottom = box.bottom;
  for (const node of textNodes) {
    range.selectNodeContents(node);
    for (const rect of range.getClientRects()) {
      if (!rect.width || !rect.height) continue;
      left = Math.min(left, rect.left);
      right = Math.max(right, rect.right);
      top = Math.min(top, rect.top);
      bottom = Math.max(bottom, rect.bottom);
    }
  }
  return {
    horizontal: (box.left - left + right - box.right) * bounds.width / box.width,
    vertical: (box.top - top + bottom - box.bottom) * bounds.height / box.height,
  };
}

// A fixed-height plain balloon's content box stays constant for short copy, so
// height verification must compare predicted text height with native line boxes
// rather than the balloon's CSS height. Inline runs on one line overlap vertically.
function nativeLineBoxHeight(
  balloon: HTMLElement,
  bounds: LetteringBounds,
  leading: number,
  textNodes: Node[],
  emptyLines: number,
): number | null {
  const box = balloon.getBoundingClientRect();
  if (!box.height || !box.width) return null;
  const scaleY = bounds.height / box.height;
  const spans: { top: number; bottom: number }[] = [];
  const range = balloon.ownerDocument.createRange();
  for (const node of textNodes) {
    range.selectNodeContents(node);
    for (const rect of range.getClientRects()) {
      if (!rect.width || !rect.height) continue;
      spans.push({ top: rect.top * scaleY, bottom: rect.bottom * scaleY });
    }
  }
  spans.sort((a, b) => a.top - b.top);
  const lines: { top: number; bottom: number }[] = [];
  for (const span of spans) {
    const last = lines.at(-1);
    const overlap = last ? Math.min(last.bottom, span.bottom) - Math.max(last.top, span.top) : 0;
    const minHeight = last ? Math.min(last.bottom - last.top, span.bottom - span.top) : 1;
    if (last && overlap > minHeight * 0.5) {
      last.top = Math.min(last.top, span.top);
      last.bottom = Math.max(last.bottom, span.bottom);
    } else {
      lines.push({ ...span });
    }
  }
  return (lines.length + emptyLines) * leading;
}

/** Read-only diagnostics and width estimates. Never rewrites, duplicates or shrinks source text. */
export async function measureLettering(balloon: HTMLElement, options: LetteringMeasureOptions = {}): Promise<LetteringMeasurement> {
  abort(options.signal);
  const win = balloon.ownerDocument.defaultView;
  if (!win || !balloon.isConnected) throw new TypeError('Measure a connected .enc-balloon element.');
  const explicitBody = constrainedTextBody(balloon);
  const body = explicitBody ?? balloon;
  const initial = win.getComputedStyle(body);
  const source = readTypography(body, initial);
  const signature = metricProperties.map((property) => initial[property]).join('\0');
  let reason = source.reason;
  try {
    // Load only faces this source uses, including emphasis. Unrelated document
    // fonts cannot delay this operation. Cancellation owns no narrative DOM.
    const loadText = source.text || 'H';
    await cancellable(Promise.all([...source.fonts].map((font) => balloon.ownerDocument.fonts.load(font, loadText))), options.signal);
  } catch (error) {
    abort(options.signal);
    if (error instanceof Error && error.name === 'AbortError') throw error;
    reason = 'font-unavailable';
  }
  abort(options.signal);
  if (!balloon.isConnected || !body.isConnected) throw new win.DOMException('Lettering was removed before measurement completed.', 'AbortError');
  const balloonStyle = win.getComputedStyle(balloon);
  const bounds = measureBalloonBox(balloon, balloonStyle);
  if (!bounds) throw new TypeError('Measurement requires a definite balloon with a supported shape.');
  const style = win.getComputedStyle(body);
  const textNodes: Node[] = [];
  const currentSource = readTypography(body, style, textNodes);
  // Fonts can cause a redraw while we wait. Compare authored runs, excluding
  // regenerated SVG and float rails from both the snapshot and the ranges.
  if (constrainedTextBody(balloon) !== explicitBody || currentSource.locale !== source.locale
    || currentSource.text !== source.text || currentSource.reason !== source.reason
    || JSON.stringify(currentSource.paragraphs) !== JSON.stringify(source.paragraphs)
    || metricProperties.map((property) => style[property]).join('\0') !== signature) {
    throw new win.DOMException('Lettering changed while fonts loaded; measure the current source again.', 'AbortError');
  }
  if ([...currentSource.fonts].join('\0') !== [...source.fonts].join('\0')) {
    throw new win.DOMException('Inline fonts changed; measure the current source again.', 'AbortError');
  }
  if (explicitBody && (body.offsetParent !== balloon || style.transform !== 'none' || style.rotate !== 'none'
    || style.scale !== 'none' || style.translate !== 'none')) {
    throw new TypeError('The text body must use the balloon as its layout parent, without its own paint transforms.');
  }

  const padLeft = Number.parseFloat(style.paddingLeft) || 0;
  const padRight = Number.parseFloat(style.paddingRight) || 0;
  const padTop = Number.parseFloat(style.paddingTop) || 0;
  const padBottom = Number.parseFloat(style.paddingBottom) || 0;
  const paddingX = padLeft + padRight;
  const paddingY = padTop + padBottom;
  const borderLeft = Number.parseFloat(style.borderLeftWidth) || 0;
  const borderRight = Number.parseFloat(style.borderRightWidth) || 0;
  const borderTop = Number.parseFloat(style.borderTopWidth) || 0;
  const borderBottom = Number.parseFloat(style.borderBottomWidth) || 0;
  const borderX = borderLeft + borderRight;
  const borderY = borderTop + borderBottom;
  const width = Number.parseFloat(style.width) - (style.boxSizing === 'border-box' ? paddingX + borderX : 0);
  const height = Number.parseFloat(style.height) - (style.boxSizing === 'border-box' ? paddingY + borderY : 0);
  const leading = Number.parseFloat(style.lineHeight);
  if (![width, height].every((value) => Number.isFinite(value) && value >= 0)) throw new TypeError('The text body needs measurable block bounds.');

  const overhang = explicitBody ? null : textOverhang(balloon, bounds, textNodes);
  const overflow = overhang
    ? overhang.horizontal > 1 || overhang.vertical > 1
    : body.scrollWidth > body.clientWidth + 1 || body.scrollHeight > body.clientHeight + 1;
  const x = explicitBody ? body.offsetLeft + bounds.borderLeft : borderLeft + padLeft;
  const y = explicitBody ? body.offsetTop + bounds.borderTop : borderTop + padTop;
  const outerWidth = explicitBody ? width + paddingX + borderX : width;
  const outerHeight = explicitBody ? height + paddingY + borderY : height;
  const paintWidth = overhang ? width + overhang.horizontal : Math.max(outerWidth, body.scrollWidth + borderX);
  const paintHeight = overhang ? height + overhang.vertical : Math.max(outerHeight, body.scrollHeight + borderY);
  const clipped = overflow && (style.overflowX !== 'visible' || style.overflowY !== 'visible');
  const rendered = { x, y, width, height, paintWidth, paintHeight, overflow };

  const status = explicitBody
    ? (!clipped && x >= bounds.safe.x - 1 && y >= bounds.safe.y - 1
      && x + paintWidth <= bounds.safe.x + bounds.safe.width + 1
      && y + paintHeight <= bounds.safe.y + bounds.safe.height + 1 ? 'fits' : 'overflow')
    : (!clipped && !overflow ? 'fits' : 'overflow');

  const result: LetteringMeasurement = { status, backend: 'dom', reason, bounds, rendered, predicted: null, verified: false, suggestion: null };
  const { minWidth = bounds.width, maxWidth = bounds.width, step = 1 } = options;
  // Validate the search range even when unsupported typography takes the DOM path.
  findFittingWidth(minWidth, maxWidth, step, () => false);
  if (clipped) reason ??= 'scrolling-text-box';
  if (!(leading > 0) || (explicitBody && (paddingX || paddingY || borderX || borderY))) reason ??= 'unsupported-text-box';
  if (explicitBody && (Math.abs(x + outerWidth / 2 - bounds.width / 2) > 1
    || Math.abs(y + outerHeight / 2 - bounds.height / 2) > 1)) reason ??= 'uncentered-text';
  if (balloon.ownerDocument !== globalThis.document) reason ??= 'different-document';
  if (reason) return { ...result, reason };

  try {
    setLocale(source.locale);
    const prepared: { empty: boolean; handle: PreparedRichInline | null }[] = source.paragraphs.map((runs) => ({
      empty: runs.length === 0,
      handle: runs.length === 0 ? null : prepareRichInline(runs, { whiteSpace: source.whiteSpace, wordBreak: source.wordBreak }),
    }));

    const willContour = !explicitBody && shouldContourWrap(bounds.shape, balloonStyle.getPropertyValue('--enc-balloon-fit'));

    const predictRect = (available: number) => {
      let lineCount = 0;
      let maxLineWidth = 0;
      for (const part of prepared) {
        if (part.empty || !part.handle) {
          lineCount += 1;
        } else {
          const stats = measureRichInlineStats(part.handle, available);
          lineCount += stats.lineCount;
          if (stats.maxLineWidth > maxLineWidth) maxLineWidth = stats.maxLineWidth;
        }
      }
      return { lineCount, height: lineCount * leading, maxLineWidth };
    };

    const predictBalloon = (candidateOuterW: number) => {
      if (!willContour) return predictRect(Math.max(1, candidateOuterW - paddingX - borderX));
      const handles = prepared.flatMap((part) => (part.handle ? [part.handle] : []));
      if (handles.length === 0) {
        return { lineCount: prepared.length, height: prepared.length * leading, maxLineWidth: 0 };
      }
      const emptyCount = prepared.filter((part) => part.empty).length;
      const laidOut = layoutRichParagraphsInBalloon(
        handles,
        bounds.shape,
        candidateOuterW,
        borderTop + padTop,
        borderLeft + padLeft,
        paddingX + borderX,
        paddingY + borderY,
        leading,
        true,
      );
      const totalLines = laidOut.lineWidths.length + emptyCount;
      return {
        lineCount: totalLines,
        height: totalLines * leading,
        maxLineWidth: laidOut.lineWidths.length > 0 ? Math.max(...laidOut.lineWidths) : 0,
      };
    };

    const predicted = explicitBody ? predictRect(width) : predictBalloon(bounds.width);
    const nativeHeight = explicitBody ? height : nativeLineBoxHeight(
      balloon, bounds, leading, textNodes, prepared.filter((part) => part.empty).length,
    ) ?? height;
    result.predicted = predicted;
    result.verified = Math.abs(predicted.height - nativeHeight) <= (willContour ? leading + 1 : 1);
    if (!result.verified) return { ...result, reason: 'prediction-mismatch' };
    if (overflow) return { ...result, reason: 'native-overflow' };
    result.backend = 'pretext';
    if (!source.paragraphs.length) return { ...result, reason: 'empty-text' };

    if (explicitBody) {
      const safeAt = (candidate: number) => {
        const safe = balloonGeometry(bounds.shape, candidate, bounds.height, { stroke: bounds.stroke, radius: bounds.radius }).safeBounds;
        return { ...safe, width: Math.floor(safe.width * 4) / 4 };
      };
      const suggestedWidth = findFittingWidth(minWidth, maxWidth, step, (candidate) => {
        const safe = safeAt(candidate);
        return predictRect(safe.width).height <= safe.height;
      });
      if (suggestedWidth !== null) {
        const safe = safeAt(suggestedWidth);
        const fit = predictRect(safe.width);
        result.suggestion = {
          width: suggestedWidth,
          height: bounds.height,
          textWidth: safe.width,
          lineCount: fit.lineCount,
          maxLineWidth: fit.maxLineWidth,
        };
      }
    } else {
      const availContentH = Math.max(0, bounds.height - paddingY - borderY);
      const suggestedWidth = findFittingWidth(minWidth, maxWidth, step, (candidate) =>
        predictBalloon(candidate).height <= availContentH + 1);
      if (suggestedWidth !== null) {
        const fit = predictBalloon(suggestedWidth);
        result.suggestion = {
          width: suggestedWidth,
          height: bounds.height,
          textWidth: Math.max(0, suggestedWidth - paddingX - borderX),
          lineCount: fit.lineCount,
          maxLineWidth: fit.maxLineWidth,
        };
      }
    }
    return result;
  } catch {
    abort(options.signal);
    return { ...result, backend: 'dom', reason: 'measurement-unavailable', suggestion: null };
  } finally {
    // Pretext's locale setting is internal shared state; do not leave a reader's
    // locale installed for the next measurement. Prepared handles stay immutable.
    setLocale();
  }
}
