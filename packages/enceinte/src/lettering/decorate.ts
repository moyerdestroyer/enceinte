import { writeInline } from '../composition/inline.js';
import { boxShadowToDropShadow } from '../composition/shadow.js';
import { clipPathToSvgPath, parseClipPolygonVertices } from '../geometry/panel-shapes.js';
import { measureNaturalWidth, prepare, setLocale } from '@chenglou/pretext';
import { connectedBalloons, paragraphGroup } from './connections.js';
import { balloonGeometry } from './shapes.js';
import type { BalloonShape } from './shapes.js';
import {
  watchLetteringFonts,
  measureOpticalCenterShift,
  measureOpticalDropCap,
  resolveTargetAspect,
  solveRichBalloonWidthWithPretext,
  solveTightBlockWidthWithPretext,
} from './auto-size.js';
import { constrainedTextBody, fontOf, letteringLocale, readTypography, transformText } from './typography.js';
import { resolveCssLength } from '../geometry/cut-syntax.js';
import { buildContourRailPolygons, shouldContourWrap } from './contour-rails.js';
import { measureBalloonBox, resolveBalloonShape } from './box.js';
import { parseTailTargets, tailStyles } from './tails.js';
import type { ResolvedTailStyle, TailPoint, TailStyle, TailTarget } from './tails.js';
import { compoundBalloonGeometry } from './compound.js';
import type { CompoundMember } from './compound.js';
import { panelPointToStage, stagePointToPanel } from '../geometry/panel-map.js';
import { layoutOffset, layoutSize, panelMetrics, rotationOf } from '../geometry/layout.js';
import type { Composition, CompositionEntry } from '../composition/model.js';
import { createWarningReporter } from '../composition/warnings.js';
import type { CompositionWarningDetail } from '../composition/warnings.js';

interface Decoration {
  balloon: HTMLElement;
  svg: SVGSVGElement;
  path: SVGPathElement;
  outlinedBefore: boolean;
}

function autoWidthLimit(element: HTMLElement, style: CSSStyleDeclaration, kind: 'balloon' | 'caption', intrinsicWidth = 0): number {
  // Absolute positioning resolves percentages against the entire containing
  // block's padding box, before subtracting the offset or scaling the stage.
  const ownerWidth = element.offsetParent?.clientWidth ?? 0;
  const remaining = style.direction === 'rtl'
    ? element.offsetLeft + element.offsetWidth
    : ownerWidth - element.offsetLeft;
  const available = ownerWidth > 0 ? Math.max(kind === 'balloon' ? 160 : 120, remaining - 8) : 600;
  const limit = resolveCssLength(style.maxWidth, ownerWidth);
  const fallback = kind === 'balloon' ? Math.min(340, Math.max(220, available * 0.72)) : 420;
  return Math.min(available, limit ?? Math.max(fallback, intrinsicWidth));
}

function resolveTailStyle(balloon: HTMLElement, style: CSSStyleDeclaration): ResolvedTailStyle {
  const raw = style.getPropertyValue('--enc-balloon-tail-style').trim() as TailStyle;
  if (tailStyles.includes(raw) && raw !== 'auto') return raw;
  if (balloon.classList.contains('enc-balloon--thought')) return 'thought';
  return 'straight';
}

function pointInsideOrNearPolygon(poly: readonly TailPoint[], x: number, y: number, tol = 2): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!;
    const b = poly[j]!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    const t = len2 > 1e-8 ? Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / len2)) : 0;
    const px = a.x + dx * t;
    const py = a.y + dy * t;
    if (Math.hypot(x - px, y - py) <= tol) return true;
    if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

function isClippedByPanel(balloon: HTMLElement, panel: HTMLElement, win: Window & typeof globalThis): boolean {
  const panelStyle = win.getComputedStyle(panel);
  const clip = panelStyle.clipPath;
  if (!clip || clip === 'none') return false;
  const panelW = Number.parseFloat(panelStyle.width) || panel.offsetWidth;
  const panelH = Number.parseFloat(panelStyle.height) || panel.offsetHeight;
  if (!(panelW > 0 && panelH > 0)) return false;
  const poly = parseClipPolygonVertices(clip, panelW, panelH);
  const path = panel.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'path');
  if (!poly) {
    const d = clipPathToSvgPath(clip, panelW, panelH);
    if (!d) return false;
    path.setAttribute('d', d);
  }
  const off = layoutOffset(balloon, panel);
  const size = layoutSize(balloon);
  if (!off || !(size.width > 0 && size.height > 0)) return false;
  const x0 = off.x + panel.clientLeft;
  const y0 = off.y + panel.clientTop;
  const x1 = x0 + size.width;
  const y1 = y0 + size.height;
  // Inset slightly so rounded/oval corners near a straight seam don't false-positive,
  // while actual cut-edge clipping of balloon text is caught reliably.
  const inset = Math.min(6, size.width * 0.1, size.height * 0.1);
  const corners: [number, number][] = [
    [x0 + inset, y0 + inset],
    [x1 - inset, y0 + inset],
    [x0 + inset, y1 - inset],
    [x1 - inset, y1 - inset],
  ];
  return corners.some(([cx, cy]) => poly
    ? !pointInsideOrNearPolygon(poly, cx, cy, 2)
    : !path.isPointInFill(new win.DOMPoint(cx, cy)));
}

function readTailNumber(style: CSSStyleDeclaration, name: string, fallback: number): number {
  const raw = style.getPropertyValue(name).trim();
  if (!raw) return fallback;
  const parsed = Number.parseFloat(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function readOptionalTailLength(style: CSSStyleDeclaration): number | undefined {
  const raw = style.getPropertyValue('--enc-balloon-tail-length').trim();
  if (!raw || raw === 'auto' || raw === 'none') return undefined;
  const parsed = Number.parseFloat(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

let sfxArcUid = 0;

function stagePointToBalloonLocal(
  balloon: HTMLElement,
  stage: HTMLElement,
  style: CSSStyleDeclaration,
  width: number,
  height: number,
  stagePoint: TailPoint,
): TailPoint | null {
  const rotatedAncestors: HTMLElement[] = [];
  let node = balloon.parentElement;
  while (node && node !== stage) {
    const rot = rotationOf(node);
    if (Number.isNaN(rot)) return null;
    if (rot !== 0) rotatedAncestors.push(node);
    node = node.parentElement;
  }
  if (rotatedAncestors.length > 1) return null;

  const ownRotation = rotationOf(balloon);
  if (Number.isNaN(ownRotation)) return null;
  const origin = style.transformOrigin.split(' ').map(Number.parseFloat);
  const originX = Number.isFinite(origin[0]) ? origin[0]! : width / 2;
  const originY = Number.isFinite(origin[1]) ? origin[1]! : height / 2;

  if (rotatedAncestors.length === 1) {
    const rotatedParent = rotatedAncestors[0]!;
    const parentMetrics = panelMetrics(rotatedParent, stage);
    const localOffset = layoutOffset(balloon, rotatedParent);
    if (!parentMetrics || !localOffset) return null;
    const inParent = stagePointToPanel(parentMetrics, stagePoint.x, stagePoint.y);
    return stagePointToPanel({
      x: localOffset.x + rotatedParent.clientLeft,
      y: localOffset.y + rotatedParent.clientTop,
      width,
      height,
      rotate: ownRotation,
      originX,
      originY,
    }, inParent.x, inParent.y);
  }

  const offset = layoutOffset(balloon, stage);
  if (!offset) return null;
  // Unrotated ancestor chain (includes hoisted breakouts whose own rotate is set inline).
  if (ownRotation === 0) return { x: stagePoint.x - offset.x, y: stagePoint.y - offset.y };
  // Guard against unexpected non-2D/invalid transforms on the balloon itself.
  if (style.scale !== 'none' && style.scale !== '1') return null;
  return stagePointToPanel({ x: offset.x, y: offset.y, width, height, rotate: ownRotation, originX, originY }, stagePoint.x, stagePoint.y);
}

function resolveBalloonTails(
  balloon: HTMLElement,
  rawTail: string,
  entry: CompositionEntry | undefined,
  model: Composition,
  targetBalloon: HTMLElement,
  targetStyle: CSSStyleDeclaration,
  targetWidth: number,
  targetHeight: number,
  origin: TailPoint = { x: targetWidth / 2, y: targetHeight / 2 },
  topOrigin: TailPoint = origin,
): { points: TailTarget[]; invalid: string[]; owners: readonly HTMLElement[] } {
  const stage = entry?.stage ?? balloon.closest<HTMLElement>('.enc-page, .enc-spread');
  const authoredPanel = entry?.panel ?? balloon.parentElement?.closest<HTMLElement>('.enc-panel') ?? null;
  const owners = entry?.owners ?? (authoredPanel ? [authoredPanel] : []);
  const parsedList = parseTailTargets(rawTail);
  if (!stage) {
    return { points: [], invalid: parsedList.map((item) => item.token), owners };
  }
  const authoredBand = !authoredPanel ? balloon.parentElement?.closest<HTMLElement>('.enc-band') ?? null : null;
  const points: TailTarget[] = [];
  const invalid: string[] = [];

  for (const { token, target } of parsedList) {
    if (!target) {
      invalid.push(token);
      continue;
    }
    if ('direction' in target) {
      points.push({ direction: target.direction, origin: target.direction.y < -1e-6 ? topOrigin : origin });
      continue;
    }
    let stagePoint: TailPoint | null = null;
    const ownerPanel = owners[0] ?? authoredPanel ?? null;
    if (target.id !== null) {
      const panel = model.panelById(stage, target.id);
      const metrics = panel ? panelMetrics(panel, stage) : null;
      if (metrics) {
        stagePoint = panelPointToStage(metrics, (target.x / 100) * metrics.width, (target.y / 100) * metrics.height);
      }
    } else if (ownerPanel) {
      const metrics = panelMetrics(ownerPanel, stage);
      if (metrics) {
        stagePoint = panelPointToStage(metrics, (target.x / 100) * metrics.width, (target.y / 100) * metrics.height);
      }
    } else if (authoredBand) {
      const offset = layoutOffset(authoredBand, stage);
      const size = layoutSize(authoredBand);
      if (offset && size.width > 0 && size.height > 0) {
        stagePoint = {
          x: offset.x + (target.x / 100) * size.width,
          y: offset.y + (target.y / 100) * size.height,
        };
      }
    } else {
      const size = layoutSize(stage);
      if (size.width > 0 && size.height > 0) {
        stagePoint = { x: (target.x / 100) * size.width, y: (target.y / 100) * size.height };
      }
    }
    if (!stagePoint) {
      invalid.push(token);
      continue;
    }
    const local = stagePointToBalloonLocal(targetBalloon, stage, targetStyle, targetWidth, targetHeight, stagePoint);
    if (!local) {
      invalid.push(token);
      continue;
    }
    points.push(local);
  }
  return { points, invalid, owners };
}

function relativeOffsetInAnchor(
  member: HTMLElement,
  anchor: HTMLElement,
  stage: HTMLElement,
  anchorStyle: CSSStyleDeclaration,
  anchorWidth: number,
  anchorHeight: number,
): TailPoint | null {
  const parent = anchor.offsetParent;
  const win = anchor.ownerDocument.defaultView!;
  if (!(parent instanceof win.HTMLElement) || member.offsetParent !== parent) return null;
  const anchorRot = rotationOf(anchor);
  const memberRot = rotationOf(member);
  if (Number.isNaN(anchorRot) || Number.isNaN(memberRot) || Math.abs(anchorRot - memberRot) > 0.01) return null;
  const anchorOff = layoutOffset(anchor, parent);
  const memberOff = layoutOffset(member, parent);
  if (!anchorOff || !memberOff) return null;
  if (anchorRot === 0) {
    return { x: memberOff.x - anchorOff.x, y: memberOff.y - anchorOff.y };
  }
  // Hoisted rotated pair: project member's stage origin into anchor's rotated border-box space.
  const memberStage = layoutOffset(member, stage);
  if (!memberStage) return null;
  return stagePointToBalloonLocal(anchor, stage, anchorStyle, anchorWidth, anchorHeight, memberStage);
}

/** Root-scoped decoration. Source text and authored classes remain live. */
export function decorateBalloons(
  root: HTMLElement,
  book: HTMLElement,
  model: Composition,
  withAuthoredLayout: (draw: () => void) => void,
): { refresh: () => void; destroy: () => void } {
  const win = root.ownerDocument.defaultView!;
  const ns = 'http://www.w3.org/2000/svg';
  const entries = new Map<HTMLElement, Decoration>();
  const rails = new Map<HTMLElement, { left: HTMLSpanElement; right: HTMLSpanElement; contouredBefore: boolean }>();
  const initialStyles = new Map<HTMLElement, { raw: string | null; css: string }>();
  const autoSized = new Map<HTMLElement, { width: string; priority: string; written: string }>();
  const opticalPads = new Map<HTMLElement, { value: string; priority: string }>();
  const pivotOffsets = new Map<HTMLElement, () => void>();
  const hoverOrigins = new Map<HTMLElement, { value: string; priority: string }>();
  const headingBalances = new Map<HTMLElement, { value: string; priority: string }>();
  const dropCaps = new Map<HTMLElement, { size: string; top: string }>();
  const sfxArcs = new Map<HTMLElement, { nodes: Node[]; svg: SVGSVGElement }>();
  const intrinsicWidths = new Map<HTMLElement, number>();
  // Reuse ordinary balloon CSS and measurement without replacing narrative nodes.
  const promoted = new Map<HTMLElement, boolean>();
  const restoreParagraph = (paragraph: HTMLElement) => {
    paragraph.classList.remove('enc-balloon');
    if (!promoted.get(paragraph) && !paragraph.className) paragraph.removeAttribute('class');
    promoted.delete(paragraph);
  };
  const followers = new Map<HTMLElement, boolean>();
  const modelByElement = new Map(model.entries.map((entry) => [entry.element, entry]));
  const reporter = createWarningReporter(root);
  let destroyed = false;
  let frame = 0;

  const trackStyleAttr = (element: HTMLElement) => {
    if (!initialStyles.has(element)) {
      initialStyles.set(element, { raw: element.getAttribute('style'), css: element.style.cssText });
    }
  };

  const cleanStyleAttr = (element: HTMLElement) => {
    const stillManaged = autoSized.has(element)
      || opticalPads.has(element)
      || hoverOrigins.has(element)
      || headingBalances.has(element)
      || dropCaps.has(element);
    if (stillManaged) return;
    const original = initialStyles.get(element);
    if (original && original.css === element.style.cssText) {
      element.setAttribute('style', original.raw ?? '');
      if (original.raw === null) element.removeAttribute('style');
    }
    initialStyles.delete(element);
  };

  const restoreAutoSize = (element: HTMLElement) => {
    const saved = autoSized.get(element);
    if (!saved) return;
    if (element.style.width === saved.written && !element.style.getPropertyPriority('width')) {
      if (saved.width) element.style.setProperty('width', saved.width, saved.priority);
      else element.style.removeProperty('width');
    }
    autoSized.delete(element);
    cleanStyleAttr(element);
  };

  const setAutoSize = (element: HTMLElement, width: number) => {
    trackStyleAttr(element);
    const original = element.style.width;
    const priority = element.style.getPropertyPriority('width');
    element.style.width = `${width}px`;
    autoSized.set(element, { width: original, priority, written: element.style.width });
  };

  const restoreOpticalPad = (balloon: HTMLElement) => {
    const saved = opticalPads.get(balloon);
    if (!saved) return;
    if (saved.value) balloon.style.setProperty('--_enc-balloon-optical-y', saved.value, saved.priority);
    else balloon.style.removeProperty('--_enc-balloon-optical-y');
    opticalPads.delete(balloon);
    cleanStyleAttr(balloon);
  };

  const restoreHoverOrigin = (element: HTMLElement) => {
    const saved = hoverOrigins.get(element);
    if (!saved) return;
    if (saved.value) element.style.setProperty('--_enc-balloon-hover-origin', saved.value, saved.priority);
    else element.style.removeProperty('--_enc-balloon-hover-origin');
    hoverOrigins.delete(element);
    cleanStyleAttr(element);
  };

  const syncHoverOrigin = (element: HTMLElement, x: number, y: number) => {
    if (!hoverOrigins.has(element)) {
      trackStyleAttr(element);
      hoverOrigins.set(element, {
        value: element.style.getPropertyValue('--_enc-balloon-hover-origin'),
        priority: element.style.getPropertyPriority('--_enc-balloon-hover-origin'),
      });
    }
    const angle = rotationOf(element);
    const style = win.getComputedStyle(element);
    const oldOrigin = style.transformOrigin;
    element.style.setProperty('--_enc-balloon-hover-origin', `${x.toFixed(1)}px ${y.toFixed(1)}px`);
    if (!angle || oldOrigin === style.transformOrigin) return;
    // Changing the pivot from A to B would move the resting box by
    // (I - R)(B - A). Cancel that displacement in layout coordinates.
    const before = oldOrigin.split(' ').map(Number.parseFloat);
    const after = style.transformOrigin.split(' ').map(Number.parseFloat);
    const dx = after[0]! - before[0]!;
    const dy = after[1]! - before[1]!;
    const radians = angle * Math.PI / 180;
    const xShift = dx * (Math.cos(radians) - 1) - dy * Math.sin(radians);
    const yShift = dy * (Math.cos(radians) - 1) + dx * Math.sin(radians);
    const side = style.direction === 'rtl' ? 'right' : 'left';
    const start = Number.parseFloat(style[side]) || 0;
    const top = Number.parseFloat(style.top) || 0;
    pivotOffsets.set(element, writeInline(element, inline => {
      inline[side] = `${start + (side === 'left' ? xShift : -xShift)}px`;
      inline.top = `${top + yShift}px`;
    }));
  };

  const restoreHeadingBalance = (heading: HTMLElement) => {
    const saved = headingBalances.get(heading);
    if (!saved) return;
    if (saved.value) heading.style.setProperty('--_enc-heading-max-width', saved.value, saved.priority);
    else heading.style.removeProperty('--_enc-heading-max-width');
    headingBalances.delete(heading);
    cleanStyleAttr(heading);
  };

  const restoreDropCap = (element: HTMLElement) => {
    const saved = dropCaps.get(element);
    if (!saved) return;
    if (saved.size) element.style.setProperty('--_enc-drop-cap-size', saved.size);
    else element.style.removeProperty('--_enc-drop-cap-size');
    if (saved.top) element.style.setProperty('--_enc-drop-cap-top', saved.top);
    else element.style.removeProperty('--_enc-drop-cap-top');
    dropCaps.delete(element);
    cleanStyleAttr(element);
  };

  const restoreSfxArc = (sfx: HTMLElement) => {
    const saved = sfxArcs.get(sfx);
    if (!saved) return;
    saved.svg.remove();
    sfx.replaceChildren(...saved.nodes);
    sfxArcs.delete(sfx);
  };

  const syncDropCap = (element: HTMLElement) => {
    restoreDropCap(element);
    const firstChar = element.textContent?.trim().match(/\p{L}|\p{N}/u)?.[0];
    if (!firstChar) return;
    const style = win.getComputedStyle(element);
    const fontSize = Number.parseFloat(style.fontSize) || 19;
    const lineHeight = Number.parseFloat(style.lineHeight) || fontSize * 1.65;
    const bodyFont = fontOf(style);
    const capFamily = style.getPropertyValue('--enc-font-prose').trim() || style.fontFamily;
    const metrics = measureOpticalDropCap(root.ownerDocument, bodyFont, capFamily, firstChar, lineHeight, 3);
    if (!metrics) return;
    trackStyleAttr(element);
    dropCaps.set(element, {
      size: element.style.getPropertyValue('--_enc-drop-cap-size'),
      top: element.style.getPropertyValue('--_enc-drop-cap-top'),
    });
    element.style.setProperty('--_enc-drop-cap-size', `${metrics.fontSize}px`);
    element.style.setProperty('--_enc-drop-cap-top', `${metrics.marginTop}px`);
  };

  // setLocale clears Pretext's shared cache. Batch equal locales within this
  // synchronous draw and leave the default in place for other readers.
  let currentLocale: string | undefined;
  const useLocale = (locale: string) => {
    const next = locale === root.ownerDocument.documentElement.lang ? undefined : locale;
    if (currentLocale === next) return;
    setLocale(next);
    currentLocale = next;
  };

  const syncCaptionAutoSize = (caption: HTMLElement) => {
    restoreAutoSize(caption);
    if (caption.classList.contains('enc-caption--top') || caption.classList.contains('enc-caption--bottom')) return;
    const style = win.getComputedStyle(caption);
    const rawWidth = style.getPropertyValue('--enc-caption-width').trim().toLowerCase();
    const inlineWidth = caption.style.getPropertyValue('width').trim().toLowerCase();
    if ((rawWidth && rawWidth !== 'auto') || (inlineWidth && inlineWidth !== 'auto')) return;
    if (!caption.textContent?.trim()) return;

    const borderLeft = Number.parseFloat(style.borderLeftWidth) || 0;
    const borderRight = Number.parseFloat(style.borderRightWidth) || 0;
    const borderTop = Number.parseFloat(style.borderTopWidth) || 0;
    const borderBottom = Number.parseFloat(style.borderBottomWidth) || 0;
    const padLeft = Number.parseFloat(style.paddingLeft) || 0;
    const padRight = Number.parseFloat(style.paddingRight) || 0;
    const padTop = Number.parseFloat(style.paddingTop) || 0;
    const padBottom = Number.parseFloat(style.paddingBottom) || 0;
    const padX = borderLeft + borderRight + padLeft + padRight;
    const padY = borderTop + borderBottom + padTop + padBottom;
    const lineHeight = Number.parseFloat(style.lineHeight) || (Number.parseFloat(style.fontSize) || 17) * 1.2;

    const maxOuterW = autoWidthLimit(caption, style, 'caption');

    if (caption.offsetWidth <= maxOuterW && caption.offsetHeight <= lineHeight * 1.5 + padY) return;

    const source = readTypography(caption, style);
    if (source.reason) return;
    try {
      useLocale(source.locale);
      const balancedW = solveRichBalloonWidthWithPretext({
        paragraphs: source.paragraphs,
        whiteSpace: source.whiteSpace,
        wordBreak: source.wordBreak,
        shape: 'rounded-rectangle',
        willContour: false,
        targetAspect: 2.8,
        maxOuterW,
        padX,
        padY,
        contentTop: borderTop + padTop,
        contentLeft: borderLeft + padLeft,
        lineHeight,
      });
      if (balancedW !== null && balancedW < caption.offsetWidth - 4) {
        setAutoSize(caption, balancedW);
      }
    } catch {
      // Leave native CSS width if canvas metrics are unavailable.
    }
  };

  const syncTightBlock = (element: HTMLElement, widthToken?: string) => {
    restoreAutoSize(element);
    const style = win.getComputedStyle(element);
    if (widthToken) {
      const rawTokenW = style.getPropertyValue(widthToken).trim().toLowerCase();
      if (rawTokenW && rawTokenW !== 'auto') return;
    }
    const inlineWidth = element.style.getPropertyValue('width').trim().toLowerCase();
    if (inlineWidth && inlineWidth !== 'auto') return;
    if (!element.textContent?.trim()) return;

    const borderX = (Number.parseFloat(style.borderLeftWidth) || 0) + (Number.parseFloat(style.borderRightWidth) || 0);
    const padX = (Number.parseFloat(style.paddingLeft) || 0) + (Number.parseFloat(style.paddingRight) || 0) + borderX;
    const lineHeight = Number.parseFloat(style.lineHeight) || (Number.parseFloat(style.fontSize) || 19) * 1.35;
    const curW = element.offsetWidth;
    const curH = element.offsetHeight;
    const padY = (Number.parseFloat(style.paddingTop) || 0) + (Number.parseFloat(style.paddingBottom) || 0)
      + (Number.parseFloat(style.borderTopWidth) || 0) + (Number.parseFloat(style.borderBottomWidth) || 0);
    if (!(curW > padX + 24) || curH <= lineHeight * 1.45 + padY) return;

    const source = readTypography(element, style);
    if (source.reason) return;
    try {
      useLocale(source.locale);
      const tightW = solveTightBlockWidthWithPretext({
        paragraphs: source.paragraphs,
        maxOuterW: curW,
        padX,
        whiteSpace: source.whiteSpace,
        wordBreak: source.wordBreak,
      });
      if (tightW !== null) {
        setAutoSize(element, tightW);
      }
    } catch {
      // Leave native CSS width if canvas metrics are unavailable.
    }
  };

  const syncBalancedHeading = (heading: HTMLElement) => {
    restoreHeadingBalance(heading);
    const inlineMaxW = heading.style.getPropertyValue('max-width').trim().toLowerCase();
    if (inlineMaxW && inlineMaxW !== 'none') return;
    const style = win.getComputedStyle(heading);
    if (!heading.textContent?.trim()) return;

    const curW = heading.offsetWidth;
    const curH = heading.offsetHeight;
    const lineHeight = Number.parseFloat(style.lineHeight) || (Number.parseFloat(style.fontSize) || 28) * 1.15;
    if (!(curW > 80) || curH <= lineHeight * 1.45) return;

    const padX = (Number.parseFloat(style.paddingLeft) || 0) + (Number.parseFloat(style.paddingRight) || 0)
      + (Number.parseFloat(style.borderLeftWidth) || 0) + (Number.parseFloat(style.borderRightWidth) || 0);
    const source = readTypography(heading, style);
    if (source.reason) return;
    try {
      useLocale(source.locale);
      const tightW = solveTightBlockWidthWithPretext({
        paragraphs: source.paragraphs,
        maxOuterW: curW,
        padX,
        whiteSpace: source.whiteSpace,
        wordBreak: source.wordBreak,
      });
      if (tightW !== null) {
        trackStyleAttr(heading);
        headingBalances.set(heading, {
          value: heading.style.getPropertyValue('--_enc-heading-max-width'),
          priority: heading.style.getPropertyPriority('--_enc-heading-max-width'),
        });
        heading.style.setProperty('--_enc-heading-max-width', `${tightW}px`);
      }
    } catch {
      // Keep native heading width when canvas metrics are unavailable.
    }
  };

  const syncSfxArc = (sfx: HTMLElement) => {
    const style = win.getComputedStyle(sfx);
    const rawArc = style.getPropertyValue('--enc-sfx-arc').trim();
    const arcMatch = /^([+-]?(?:\d+\.?\d*|\.\d+))(deg|rad)?$/i.exec(rawArc);
    const arcDeg = arcMatch
      ? Number.parseFloat(arcMatch[1]!) * (arcMatch[2]?.toLowerCase() === 'rad' ? 180 / Math.PI : 1)
      : 0;
    if (!Number.isFinite(arcDeg) || Math.abs(arcDeg) < 1) {
      restoreSfxArc(sfx);
      return;
    }

    // Restore original text nodes before reading source text if re-syncing.
    restoreSfxArc(sfx);
    if ([...sfx.children].some((child) => !child.hasAttribute('data-enc-generated'))) return;
    const rawText = sfx.textContent ?? '';
    if (!rawText.trim()) return;

    const measuredText = transformText(rawText, style, letteringLocale(sfx));

    const fontSize = Number.parseFloat(style.fontSize) || 96;
    const font = fontOf(style);
    const letterSpacing = Number.parseFloat(style.letterSpacing) || 0;
    let textW = rawText.length * fontSize * 0.58;
    try {
      useLocale(letteringLocale(sfx));
      const prepared = prepare(measuredText, font, { whiteSpace: 'normal', wordBreak: 'normal', letterSpacing });
      const natW = measureNaturalWidth(prepared);
      if (natW > 0) textW = natW;
    } catch {
      // Fall back to estimated width if canvas metrics are unavailable.
    }

    const theta = Math.max(-Math.PI * 0.85, Math.min(Math.PI * 0.85, (arcDeg * Math.PI) / 180));
    const absTheta = Math.abs(theta);
    const arcLen = Math.max(fontSize * 0.8, textW * 1.06);
    const radius = arcLen / absTheta;
    const halfAngle = absTheta / 2;
    const chordHalf = radius * Math.sin(halfAngle);
    const sagitta = radius * (1 - Math.cos(halfAngle));
    const strokeW = Number.parseFloat(style.webkitTextStrokeWidth) || 0;
    const padX = Math.ceil(fontSize * 0.45 + strokeW * 2);
    const padTop = Math.ceil(fontSize * 0.92 + strokeW * 2);
    const padBottom = Math.ceil(fontSize * 0.35 + strokeW * 2);

    const svgW = Math.ceil(chordHalf * 2 + padX * 2);
    const svgH = Math.ceil(sagitta + padTop + padBottom);
    const x0 = svgW / 2 - chordHalf;
    const x1 = svgW / 2 + chordHalf;
    // Positive arc arches upward (crest at top); negative arc curves downward (smile).
    const yEnds = theta > 0 ? padTop + sagitta : padTop;
    const sweep = theta > 0 ? 1 : 0;

    const pathId = `enc-sfx-arc-${++sfxArcUid}`;
    const svg = root.ownerDocument.createElementNS(ns, 'svg');
    const defs = root.ownerDocument.createElementNS(ns, 'defs');
    const pathEl = root.ownerDocument.createElementNS(ns, 'path');
    const textEl = root.ownerDocument.createElementNS(ns, 'text');
    const textPathEl = root.ownerDocument.createElementNS(ns, 'textPath');

    svg.classList.add('enc-sfx-svg');
    svg.dataset.encGenerated = 'sfx-arc';
    svg.setAttribute('width', String(svgW));
    svg.setAttribute('height', String(svgH));
    svg.setAttribute('viewBox', `0 0 ${svgW} ${svgH}`);

    pathEl.setAttribute('id', pathId);
    pathEl.setAttribute('d', `M ${x0.toFixed(2)} ${yEnds.toFixed(2)} A ${radius.toFixed(2)} ${radius.toFixed(2)} 0 0 ${sweep} ${x1.toFixed(2)} ${yEnds.toFixed(2)}`);
    defs.append(pathEl);

    textPathEl.setAttribute('href', `#${pathId}`);
    textPathEl.setAttribute('startOffset', '50%');
    textPathEl.setAttribute('text-anchor', 'middle');
    textPathEl.textContent = rawText;
    textEl.append(textPathEl);
    svg.append(defs, textEl);

    const savedNodes = [...sfx.childNodes];
    sfx.replaceChildren(svg);
    sfxArcs.set(sfx, { nodes: savedNodes, svg });
  };

  const syncOpticalPad = (balloon: HTMLElement, style: CSSStyleDeclaration) => {
    restoreOpticalPad(balloon);
    if (!autoSized.has(balloon)) return;
    const rawHeight = style.getPropertyValue('--enc-balloon-height').trim().toLowerCase();
    if (rawHeight && rawHeight !== 'auto') return;
    const rawPadding = style.getPropertyValue('--enc-balloon-padding').trim();
    if (rawPadding) return;
    const padBlock = Number.parseFloat(style.getPropertyValue('--enc-balloon-padding-block')) || 0;
    if (padBlock < 6) return;
    const font = fontOf(style);
    const rawShift = measureOpticalCenterShift(root.ownerDocument, font, style.textTransform === 'uppercase');
    if (Math.abs(rawShift) < 0.75) return;
    const maxShift = padBlock * 0.4;
    const shift = Math.round(Math.max(-maxShift, Math.min(maxShift, rawShift)) * 2) / 2;
    if (Math.abs(shift) < 0.5) return;
    trackStyleAttr(balloon);
    opticalPads.set(balloon, {
      value: balloon.style.getPropertyValue('--_enc-balloon-optical-y'),
      priority: balloon.style.getPropertyPriority('--_enc-balloon-optical-y'),
    });
    balloon.style.setProperty('--_enc-balloon-optical-y', `${shift}px`);
  };

  // Read the browser's intrinsic text widths in one layout, without cloning
  // content or including the previous drawing's floated contour rails.
  const measureIntrinsicWidths = (balloons: HTMLElement[]) => {
    intrinsicWidths.clear();
    const saved = new Map<HTMLElement, string | null>();
    for (const balloon of balloons) {
      restoreAutoSize(balloon);
      restoreOpticalPad(balloon);
      const pair = rails.get(balloon);
      if (pair) {
        pair.left.style.display = 'none';
        pair.right.style.display = 'none';
      }
    }
    for (const balloon of balloons) {
      const style = win.getComputedStyle(balloon);
      if (style.display !== 'block' && style.display !== 'flow-root') continue;
      if (constrainedTextBody(balloon)) continue;
      saved.set(balloon, balloon.getAttribute('style'));
    }
    try {
      for (const balloon of saved.keys()) balloon.style.width = 'min-content';
      for (const balloon of saved.keys()) {
        const width = Number.parseFloat(win.getComputedStyle(balloon).width);
        if (width > 0) intrinsicWidths.set(balloon, width);
      }
    } finally {
      for (const [balloon, original] of saved) {
        balloon.setAttribute('style', original ?? '');
        if (original === null) balloon.removeAttribute('style');
      }
    }
  };

  const autoWidth = (
    balloon: HTMLElement,
    shape: BalloonShape,
    style: CSSStyleDeclaration,
    compoundMember: boolean,
  ) => {
    const rawWidth = style.getPropertyValue('--enc-balloon-width').trim().toLowerCase();
    const rawHeight = style.getPropertyValue('--enc-balloon-height').trim().toLowerCase();
    const inlineWidth = balloon.style.getPropertyValue('width').trim().toLowerCase();
    const rawAspect = style.getPropertyValue('--enc-balloon-aspect');
    const resolvedAspect = resolveTargetAspect(shape, rawAspect);
    const targetAspect = resolvedAspect !== null && compoundMember && (!rawAspect.trim() || rawAspect.trim().toLowerCase() === 'auto')
      && (shape === 'oval' || shape === 'cloud' || shape === 'burst')
      ? 1.45
      : resolvedAspect;
    const display = style.display;
    const willContour = shouldContourWrap(shape, style.getPropertyValue('--enc-balloon-fit'));

    const eligible = (!rawWidth || rawWidth === 'auto')
      && (!inlineWidth || inlineWidth === 'auto')
      && (!rawHeight || rawHeight === 'auto')
      && (!balloon.style.height || balloon.style.height === 'auto')
      && targetAspect !== null
      && (display === 'block' || display === 'flow-root')
      && !constrainedTextBody(balloon)
      && Boolean(balloon.textContent?.trim());

    if (!eligible) return;

    const { paragraphs, whiteSpace, wordBreak, reason, locale } = readTypography(balloon, style);
    if (reason) return;
    const intrinsicWidth = intrinsicWidths.get(balloon) ?? 0;
    const borderLeft = Number.parseFloat(style.borderLeftWidth) || 0;
    const borderRight = Number.parseFloat(style.borderRightWidth) || 0;
    const borderTop = Number.parseFloat(style.borderTopWidth) || 0;
    const borderBottom = Number.parseFloat(style.borderBottomWidth) || 0;
    const padLeft = Number.parseFloat(style.paddingLeft) || 0;
    const padRight = Number.parseFloat(style.paddingRight) || 0;
    const padTop = Number.parseFloat(style.paddingTop) || 0;
    const padBottom = Number.parseFloat(style.paddingBottom) || 0;
    const padX = borderLeft + borderRight + padLeft + padRight;
    const padY = borderTop + borderBottom + padTop + padBottom;
    const lineHeight = Number.parseFloat(style.lineHeight) || (Number.parseFloat(style.fontSize) || 32) * 1.15;

    const maxOuterW = autoWidthLimit(balloon, style, 'balloon', intrinsicWidth);
    try {
      useLocale(locale);
      return solveRichBalloonWidthWithPretext({
        paragraphs, whiteSpace, wordBreak, shape, willContour, targetAspect,
        intrinsicWidth, maxOuterW, padX, padY, lineHeight,
        contentTop: borderTop + padTop,
        contentLeft: borderLeft + padLeft,
      });
    } catch {
      // Leave authored width untouched if canvas metrics are unavailable.
    }
  };

  const removeRails = (balloon: HTMLElement) => {
    const existing = rails.get(balloon);
    if (!existing) return;
    existing.left.remove();
    existing.right.remove();
    if (!existing.contouredBefore) balloon.removeAttribute('data-enc-contoured');
    rails.delete(balloon);
  };

  const syncContourRails = (balloon: HTMLElement, shape: BalloonShape, style: CSSStyleDeclaration) => {
    const fitMode = style.getPropertyValue('--enc-balloon-fit');
    const display = style.display;
    const eligible = shouldContourWrap(shape, fitMode)
      && (display === 'block' || display === 'flow-root')
      && !constrainedTextBody(balloon);
    if (!eligible) {
      removeRails(balloon);
      return;
    }

    let pair = rails.get(balloon);
    if (pair && (pair.left.parentElement !== balloon || pair.right.parentElement !== balloon)) {
      removeRails(balloon);
      pair = undefined;
    }
    if (!pair) {
      const left = root.ownerDocument.createElement('span');
      const right = root.ownerDocument.createElement('span');
      left.className = 'enc-balloon-rail';
      right.className = 'enc-balloon-rail';
      left.dataset.encGenerated = 'balloon-rail';
      right.dataset.encGenerated = 'balloon-rail';
      left.setAttribute('aria-hidden', 'true');
      right.setAttribute('aria-hidden', 'true');
      pair = { left, right, contouredBefore: balloon.hasAttribute('data-enc-contoured') };
      rails.set(balloon, pair);
      const firstSvg = balloon.querySelector(':scope > svg.enc-balloon-shape');
      if (firstSvg) firstSvg.after(left, right);
      else balloon.prepend(left, right);
    }

    pair.left.style.display = 'none';
    pair.right.style.display = 'none';

    const borderLeft = Number.parseFloat(style.borderLeftWidth) || 0;
    const borderRight = Number.parseFloat(style.borderRightWidth) || 0;
    const borderTop = Number.parseFloat(style.borderTopWidth) || 0;
    const borderBottom = Number.parseFloat(style.borderBottomWidth) || 0;
    const padLeft = Number.parseFloat(style.paddingLeft) || 0;
    const padRight = Number.parseFloat(style.paddingRight) || 0;
    const padTop = Number.parseFloat(style.paddingTop) || 0;
    const padBottom = Number.parseFloat(style.paddingBottom) || 0;
    const isBorderBox = style.boxSizing === 'border-box';

    const readDims = () => {
      const rawW = Number.parseFloat(style.width);
      const rawH = Number.parseFloat(style.height);
      const outerW = rawW + (isBorderBox ? 0 : padLeft + padRight + borderLeft + borderRight);
      const outerH = rawH + (isBorderBox ? 0 : padTop + padBottom + borderTop + borderBottom);
      const innerW = outerW - borderLeft - borderRight - padLeft - padRight;
      const innerH = outerH - borderTop - borderBottom - padTop - padBottom;
      return { outerW, outerH, innerW, innerH };
    };

    const base = readDims();
    const lineHeight = Number.parseFloat(style.lineHeight) || (Number.parseFloat(style.fontSize) || 32) * 1.15;
    if (!(base.innerW >= 48) || base.innerH <= lineHeight * 1.45) {
      removeRails(balloon);
      return;
    }

    const minWordW = Math.max(0, (intrinsicWidths.get(balloon) ?? 0) - (base.outerW - base.innerW));
    const applyRails = (dims: { outerW: number; outerH: number; innerW: number; innerH: number }) => {
      const built = buildContourRailPolygons(
        shape,
        dims.outerW,
        dims.outerH,
        borderTop + padTop,
        borderLeft + padLeft,
        dims.innerW,
        dims.innerH,
        1,
        minWordW,
      );
      if (!built) return false;
      pair!.left.style.cssText = `float:left;width:${built.halfWidth.toFixed(2)}px;height:${dims.innerH.toFixed(2)}px;shape-outside:${built.leftPolygon}`;
      pair!.right.style.cssText = `float:right;width:${built.halfWidth.toFixed(2)}px;height:${dims.innerH.toFixed(2)}px;shape-outside:${built.rightPolygon}`;
      return true;
    };

    if (!applyRails(base)) {
      removeRails(balloon);
      return;
    }
    const settled = readDims();
    if (settled.innerH > base.innerH + 1 && !applyRails(settled)) {
      removeRails(balloon);
      return;
    }
    balloon.setAttribute('data-enc-contoured', '');
  };

  const applyShadowFilter = (svg: SVGSVGElement, style: CSSStyleDeclaration) => {
    const filter = boxShadowToDropShadow(style.getPropertyValue('--enc-balloon-shadow'));
    if (filter) svg.style.setProperty('--_enc-balloon-filter', filter);
    else svg.style.removeProperty('--_enc-balloon-filter');
  };

  const removeDecoration = ({ balloon, svg, outlinedBefore }: Decoration) => {
    observer.unobserve(balloon);
    svg.remove();
    removeRails(balloon);
    restoreOpticalPad(balloon);
    if (!outlinedBefore) balloon.removeAttribute('data-enc-outlined');
    entries.delete(balloon);
  };

  const ensureDecoration = (balloon: HTMLElement): Decoration => {
    let entry = entries.get(balloon);
    if (entry && (entry.svg.parentElement !== balloon || entry.path.parentNode !== entry.svg)) {
      removeDecoration(entry);
      entry = undefined;
    }
    if (!entry) {
      const svg = root.ownerDocument.createElementNS(ns, 'svg');
      const path = root.ownerDocument.createElementNS(ns, 'path');
      svg.classList.add('enc-balloon-shape');
      svg.dataset.encGenerated = 'balloon-outline';
      svg.setAttribute('aria-hidden', 'true');
      svg.setAttribute('focusable', 'false');
      svg.append(path);
      const outlinedBefore = followers.get(balloon) ?? balloon.hasAttribute('data-enc-outlined');
      followers.delete(balloon);
      entry = { balloon, svg, path, outlinedBefore };
      entries.set(balloon, entry);
      balloon.prepend(svg);
      observer.observe(balloon);
    }
    return entry;
  };

  const drawLettering = () => {
    frame = 0;
    if (destroyed) return;
    for (const [element, restore] of pivotOffsets) {
      restore();
      restoreHoverOrigin(element);
    }
    pivotOffsets.clear();
    const active = new Set<HTMLElement>();
    const activeFollowers = new Set<HTMLElement>();
    const activeHoverOrigins = new Set<HTMLElement>();
    const warnings: CompositionWarningDetail[] = [];

    const isHidden = (element: HTMLElement) => element.closest('[data-enc-hidden]') !== null;
    const inThisReader = (element: HTMLElement) => book.contains(element) && element.closest('.enc-reader') === root && !isHidden(element);

    for (const element of autoSized.keys()) {
      if (!inThisReader(element) || !element.matches('.enc-balloon, .enc-caption, .enc-message, .enc-note--overlay, .enc-post--overlay')) {
        restoreAutoSize(element);
      }
    }
    for (const heading of headingBalances.keys()) {
      if (!inThisReader(heading) || !heading.matches('.enc-prose :is(h1, h2, h3)')) restoreHeadingBalance(heading);
    }
    for (const cap of dropCaps.keys()) {
      if (!inThisReader(cap) || !cap.matches('.enc-drop-cap')) restoreDropCap(cap);
    }
    for (const sfx of sfxArcs.keys()) {
      if (!inThisReader(sfx) || !sfx.matches('.enc-sfx')) restoreSfxArc(sfx);
    }
    for (const paragraph of promoted.keys()) {
      if (!inThisReader(paragraph) || !paragraphGroup(paragraph)) {
        restoreAutoSize(paragraph);
        restoreParagraph(paragraph);
      }
    }
    for (const paragraph of book.querySelectorAll<HTMLElement>('.enc-balloon-group > p')) {
      if (!inThisReader(paragraph) || paragraph.classList.contains('enc-balloon')) continue;
      promoted.set(paragraph, paragraph.hasAttribute('class'));
      paragraph.classList.add('enc-balloon');
    }

    const balloons = [...book.querySelectorAll<HTMLElement>('.enc-balloon')].filter(inThisReader);
    const balloonMeta = new Map<HTMLElement, {
      style: CSSStyleDeclaration;
      stage: HTMLElement | null;
      shape: BalloonShape | null;
    }>();

    const warnConnection = (balloon: HTMLElement, message: string) => {
      warnings.push({
        element: balloon,
        reason: 'invalid-balloon-connection',
        owners: modelByElement.get(balloon)?.owners ?? [],
        message,
      });
    };

    measureIntrinsicWidths(balloons);
    for (const balloon of balloons) {
      const style = win.getComputedStyle(balloon);
      const shape = resolveBalloonShape(balloon, style);
      const modelEntry = modelByElement.get(balloon);
      const stage = modelEntry?.stage ?? balloon.closest<HTMLElement>('.enc-page, .enc-spread');
      balloonMeta.set(balloon, { style, stage, shape });
    }

    const groups = [...connectedBalloons(balloonMeta, warnConnection)];
    const widths = new Map<HTMLElement, number>();
    for (const group of groups) {
      for (const balloon of group) {
        const { style, shape } = balloonMeta.get(balloon)!;
        const width = autoWidth(balloon, shape ?? 'oval', style, group.length > 1);
        if (width != null) widths.set(balloon, width);
      }
    }

    for (const [balloon, width] of widths) {
      setAutoSize(balloon, width);
    }
    for (const [balloon, { style }] of balloonMeta) syncOpticalPad(balloon, style);

    for (const caption of book.querySelectorAll<HTMLElement>('.enc-caption')) {
      if (inThisReader(caption)) syncCaptionAutoSize(caption);
    }
    for (const message of book.querySelectorAll<HTMLElement>('.enc-message')) {
      if (inThisReader(message)) syncTightBlock(message);
    }
    for (const note of book.querySelectorAll<HTMLElement>('.enc-note--overlay')) {
      if (inThisReader(note)) syncTightBlock(note, '--enc-note-width');
    }
    for (const post of book.querySelectorAll<HTMLElement>('.enc-post--overlay')) {
      if (inThisReader(post)) syncTightBlock(post, '--enc-post-width');
    }
    for (const heading of book.querySelectorAll<HTMLElement>('.enc-prose :is(h1, h2, h3)')) {
      if (inThisReader(heading)) syncBalancedHeading(heading);
    }
    for (const dropCap of book.querySelectorAll<HTMLElement>('.enc-drop-cap')) {
      if (inThisReader(dropCap)) syncDropCap(dropCap);
    }
    for (const sfx of book.querySelectorAll<HTMLElement>('.enc-sfx')) {
      if (inThisReader(sfx)) syncSfxArc(sfx);
    }

    const handled = new Set<HTMLElement>();

    // Render multi-balloon compound groups hosted on their DOM-earliest anchor.
    for (const group of groups) {
      if (group.length < 2) continue;
      const anchor = group[0]!;
      const anchorMeta = balloonMeta.get(anchor)!;
      const stage = anchorMeta.stage;
      if (!stage) continue;
      const anchorShape = anchorMeta.shape ?? 'oval';
      syncContourRails(anchor, anchorShape, anchorMeta.style);
      for (let i = 1; i < group.length; i++) {
        const m = group[i]!;
        const mMeta = balloonMeta.get(m)!;
        syncContourRails(m, mMeta.shape ?? 'oval', mMeta.style);
      }
      const anchorBox = measureBalloonBox(anchor, anchorMeta.style, anchorShape);
      if (!anchorBox) continue;

      const members: CompoundMember[] = [];
      const memberElements: HTMLElement[] = [];
      for (const member of group) {
        const meta = balloonMeta.get(member)!;
        const box = measureBalloonBox(member, meta.style, meta.shape ?? 'oval');
        if (!box) continue;
        const rel = member === anchor
          ? { x: 0, y: 0 }
          : relativeOffsetInAnchor(member, anchor, stage, anchorMeta.style, anchorBox.width, anchorBox.height);
        if (!rel) {
          warnConnection(member, 'Could not resolve compound balloon offset in shared coordinate space.');
          continue;
        }
        members.push({
          x: rel.x,
          y: rel.y,
          width: box.width,
          height: box.height,
          shape: box.shape,
          stroke: box.stroke,
          radius: box.radius,
        });
        memberElements.push(member);
      }
      if (members.length < 2) continue;

      const tailPoints: TailTarget[] = [];
      let hadInvalidTail = false;
      const center = (box: CompoundMember) => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });
      const collectTails = (source: HTMLElement, member: CompoundMember, topMember = member) => {
        const rawTail = source.dataset.encTail?.trim();
        if (!rawTail) return;
        const resolved = resolveBalloonTails(
          source, rawTail, modelByElement.get(source), model,
          anchor, anchorMeta.style, anchorBox.width, anchorBox.height, center(member), center(topMember),
        );
        tailPoints.push(...resolved.points);
        if (resolved.invalid.length > 0) hadInvalidTail = true;
      };
      const wrapper = paragraphGroup(anchor);
      if (wrapper) collectTails(wrapper, members.at(-1)!, members[0]!);
      memberElements.forEach((member, i) => collectTails(member, members[i]!));

      const tailStyle = resolveTailStyle(anchor, anchorMeta.style);
      const tailWidth = Math.max(0, readTailNumber(anchorMeta.style, '--enc-balloon-tail-width', 15));
      const tailCurve = readTailNumber(anchorMeta.style, '--enc-balloon-tail-curve', 0.22);
      const tailLength = readOptionalTailLength(anchorMeta.style);
      const bridgeWidth = Math.max(8, readTailNumber(anchorMeta.style, '--enc-balloon-bridge-width', 24));
      const geometry = compoundBalloonGeometry(members, {
        stroke: anchorBox.stroke,
        bridgeWidth,
        tails: tailPoints,
        tailStyle,
        tailWidth,
        tailCurve,
        tailLength,
      });

      if (hadInvalidTail || geometry.rejectedTailIndices.length > 0) {
        warnings.push({
          element: anchor,
          reason: 'invalid-tail-target',
          owners: modelByElement.get(anchor)?.owners ?? [],
          message: 'One or more data-enc-tail targets could not be resolved outside the compound balloon bounds; omitted invalid tail.',
        });
      }
      for (const rejectedIdx of geometry.rejectedMemberIndices) {
        const bad = memberElements[rejectedIdx];
        if (!bad) continue;
        warnConnection(bad, geometry.unfusedMemberIndices.includes(rejectedIdx)
          ? 'Connected balloon outline could not be fused with its group; it keeps its own outline.'
          : 'Connected balloon is completely contained inside another balloon; omitted degenerate overlap.');
      }

      const { svg, path } = ensureDecoration(anchor);
      active.add(anchor);
      svg.style.left = `${-anchorBox.borderLeft}px`;
      svg.style.top = `${-anchorBox.borderTop}px`;
      svg.style.width = `${anchorBox.width}px`;
      svg.style.height = `${anchorBox.height}px`;
      applyShadowFilter(svg, anchorMeta.style);
      svg.setAttribute('viewBox', `0 0 ${anchorBox.width} ${anchorBox.height}`);
      path.setAttribute('d', geometry.path);
      svg.dataset.encShape = anchorBox.shape;
      svg.dataset.encCompound = String(memberElements.length - geometry.rejectedMemberIndices.length);
      if (geometry.renderedTails > 0) svg.dataset.encTails = String(geometry.renderedTails);
      else delete svg.dataset.encTails;
      if (geometry.tailTips.length === 1) {
        const host = wrapper ?? anchor;
        const tip = geometry.tailTips[0]!;
        const ox = wrapper ? anchor.offsetLeft : 0;
        const oy = wrapper ? anchor.offsetTop : 0;
        syncHoverOrigin(host, ox + tip.x, oy + tip.y);
        activeHoverOrigins.add(host);
      }
      anchor.setAttribute('data-enc-outlined', '');
      handled.add(anchor);

      for (let i = 1; i < memberElements.length; i++) {
        if (geometry.unfusedMemberIndices.includes(i)) continue;
        const follower = memberElements[i]!;
        const existingDec = entries.get(follower);
        if (existingDec) {
          const prevOutlined = existingDec.outlinedBefore;
          removeDecoration(existingDec);
          followers.set(follower, prevOutlined);
        } else if (!followers.has(follower)) {
          followers.set(follower, follower.hasAttribute('data-enc-outlined'));
        }
        observer.observe(follower);
        follower.setAttribute('data-enc-outlined', '');
        activeFollowers.add(follower);
        handled.add(follower);
      }
    }

    // Render all valid single balloons (explicit shape or default auto shape) through one SVG model.
    for (const balloon of balloons) {
      if (handled.has(balloon)) continue;
      const { style, shape } = balloonMeta.get(balloon)!;
      if (!shape) {
        removeRails(balloon);
        restoreOpticalPad(balloon);
        continue;
      }

      syncContourRails(balloon, shape, style);
      const box = measureBalloonBox(balloon, style, shape);
      if (!box) continue;

      active.add(balloon);
      const { svg, path } = ensureDecoration(balloon);
      delete svg.dataset.encCompound;

      const { width, height } = box;
      const wrapper = paragraphGroup(balloon);
      const rawTail = [wrapper?.dataset.encTail, balloon.dataset.encTail].join(' ').trim();
      const hasTailAttr = rawTail.length > 0;
      const modelEntry = modelByElement.get(balloon) ?? (wrapper ? modelByElement.get(wrapper) : undefined);
      const resolved = hasTailAttr
        ? resolveBalloonTails(balloon, rawTail, modelEntry, model, balloon, style, width, height)
        : { points: [], invalid: [], owners: modelEntry?.owners ?? [] };
      const tailStyle = resolveTailStyle(balloon, style);
      const tailWidth = Math.max(0, readTailNumber(style, '--enc-balloon-tail-width', 15));
      const tailCurve = readTailNumber(style, '--enc-balloon-tail-curve', 0.22);
      const tailLength = readOptionalTailLength(style);
      const geometry = balloonGeometry(box.shape, width, height, {
        stroke: box.stroke,
        radius: box.radius,
        tails: resolved.points,
        tailStyle,
        tailWidth,
        tailCurve,
        tailLength,
      });
      if (resolved.invalid.length > 0 || geometry.rejectedTailIndices.length > 0) {
        warnings.push({
          element: balloon,
          reason: 'invalid-tail-target',
          owners: resolved.owners,
          message: 'One or more data-enc-tail targets could not be resolved outside the balloon bounds; omitted invalid tail.',
        });
      }
      svg.style.left = `${-box.borderLeft}px`;
      svg.style.top = `${-box.borderTop}px`;
      svg.style.width = `${width}px`;
      svg.style.height = `${height}px`;
      applyShadowFilter(svg, style);
      svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
      path.setAttribute('d', geometry.path);
      svg.dataset.encShape = box.shape;
      if (geometry.renderedTails > 0) svg.dataset.encTails = String(geometry.renderedTails);
      else delete svg.dataset.encTails;
      if (geometry.tailTips.length === 1) {
        const host = wrapper ?? balloon;
        const tip = geometry.tailTips[0]!;
        const ox = wrapper ? balloon.offsetLeft : 0;
        const oy = wrapper ? balloon.offsetTop : 0;
        syncHoverOrigin(host, ox + tip.x, oy + tip.y);
        activeHoverOrigins.add(host);
      }
      balloon.setAttribute('data-enc-outlined', '');
    }

    for (const balloon of balloons) {
      if (balloon.closest('.enc-balloon--breakout')) continue;
      const parentPanel = balloon.parentElement?.closest<HTMLElement>('.enc-panel');
      if (parentPanel && isClippedByPanel(balloon, parentPanel, win)) {
        warnings.push({
          element: balloon,
          reason: 'balloon-clipped-by-panel',
          owners: modelByElement.get(balloon)?.owners ?? [parentPanel],
          message: 'Balloon extends past its panel clip; add .enc-balloon--breakout or reposition inside the panel.',
        });
      }
    }

    for (const [balloon, entry] of entries) if (!active.has(balloon)) removeDecoration(entry);
    for (const element of [...hoverOrigins.keys()]) {
      if (!activeHoverOrigins.has(element)) restoreHoverOrigin(element);
    }
    for (const [follower, outlinedBefore] of followers) {
      if (!activeFollowers.has(follower)) {
        if (!active.has(follower)) {
          observer.unobserve(follower);
          removeRails(follower);
          restoreOpticalPad(follower);
          if (!outlinedBefore) follower.removeAttribute('data-enc-outlined');
        }
        followers.delete(follower);
      }
    }
    reporter.report(warnings);
  };

  const draw = () => {
    try {
      withAuthoredLayout(drawLettering);
    } finally {
      if (currentLocale !== undefined) setLocale();
      currentLocale = undefined;
    }
  };

  const schedule = () => { if (!destroyed && !frame) frame = win.requestAnimationFrame(draw); };
  const stopWatchingFonts = watchLetteringFonts(root.ownerDocument, () => {
    if (destroyed) return;
    win.cancelAnimationFrame(frame);
    frame = 0;
    draw();
  });
  const observer = new win.ResizeObserver(schedule);
  return {
    refresh() { win.cancelAnimationFrame(frame); frame = 0; draw(); },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      win.cancelAnimationFrame(frame);
      observer.disconnect();
      stopWatchingFonts();
      reporter.clear();
      for (const restore of pivotOffsets.values()) restore();
      pivotOffsets.clear();
      for (const entry of [...entries.values()]) removeDecoration(entry);
      for (const balloon of [...rails.keys()]) removeRails(balloon);
      for (const element of [...autoSized.keys()]) restoreAutoSize(element);
      for (const balloon of [...opticalPads.keys()]) restoreOpticalPad(balloon);
      for (const element of [...hoverOrigins.keys()]) restoreHoverOrigin(element);
      for (const heading of [...headingBalances.keys()]) restoreHeadingBalance(heading);
      for (const element of [...dropCaps.keys()]) restoreDropCap(element);
      for (const sfx of [...sfxArcs.keys()]) restoreSfxArc(sfx);
      for (const [follower, outlinedBefore] of followers) {
        if (!outlinedBefore) follower.removeAttribute('data-enc-outlined');
      }
      for (const paragraph of promoted.keys()) restoreParagraph(paragraph);
      followers.clear();
      initialStyles.clear();
      intrinsicWidths.clear();
    },
  };
}
