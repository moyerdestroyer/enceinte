import type { BalloonShape } from './shapes.js';

export const tailStyles = ['auto', 'curved', 'straight', 'thought'] as const;
export type TailStyle = typeof tailStyles[number];
export type ResolvedTailStyle = 'curved' | 'straight' | 'thought';

export interface TailPoint {
  x: number;
  y: number;
}

export type TailTarget = TailPoint | { origin: TailPoint; direction: TailPoint };

const diagonal = Math.SQRT1_2;
const directions = new Map<string, TailPoint>([
  ['top', { x: 0, y: -1 }],
  ['top-right', { x: diagonal, y: -diagonal }],
  ['right', { x: 1, y: 0 }],
  ['bottom-right', { x: diagonal, y: diagonal }],
  ['bottom', { x: 0, y: 1 }],
  ['bottom-left', { x: -diagonal, y: diagonal }],
  ['left', { x: -1, y: 0 }],
  ['top-left', { x: -diagonal, y: -diagonal }],
]);

export interface ParsedTailTarget {
  /** Explicit panel ID, or null when targeting the balloon's own authored stage/panel. */
  id: string | null;
  x: number;
  y: number;
}

export type ContourSegment =
  | { kind: 'line'; x0: number; y0: number; x1: number; y1: number }
  | { kind: 'arc'; cx: number; cy: number; rx: number; ry: number; start: number; sweep: number }
  | { kind: 'cubic'; x0: number; y0: number; cx1: number; cy1: number; cx2: number; cy2: number; x1: number; y1: number };

const fmt = (value: number) => value.toFixed(2);
const pt = (x: number, y: number) => `${fmt(x)},${fmt(y)}`;
const dist = (ax: number, ay: number, bx: number, by: number) => Math.hypot(bx - ax, by - ay);
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Parse one tail target: "x,y" or "panel-id:x,y" with finite percentage numbers. */
export function parseTailTarget(token: string): ParsedTailTarget | null {
  const trimmed = token.trim();
  const qualified = /^([A-Za-z][\w-]*):(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(trimmed);
  if (qualified) {
    const x = Number.parseFloat(qualified[2]!);
    const y = Number.parseFloat(qualified[3]!);
    return Number.isFinite(x) && Number.isFinite(y) ? { id: qualified[1]!, x, y } : null;
  }
  const unqualified = /^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(trimmed);
  if (unqualified) {
    const x = Number.parseFloat(unqualified[1]!);
    const y = Number.parseFloat(unqualified[2]!);
    return Number.isFinite(x) && Number.isFinite(y) ? { id: null, x, y } : null;
  }
  return null;
}

/** Parse a CSS compass angle in degrees (0deg = top, 90deg = right, clockwise). */
function parseTailAngle(token: string): TailPoint | null {
  const match = /^(-?\d+(?:\.\d+)?)deg$/i.exec(token.trim());
  if (!match) return null;
  const deg = Number.parseFloat(match[1]!);
  if (!Number.isFinite(deg)) return null;
  const rad = (deg * Math.PI) / 180;
  return { x: Math.sin(rad), y: -Math.cos(rad) };
}

/** Parse a space-separated data-enc-tail list, retaining invalid tokens for diagnostics. */
export function parseTailTargets(raw: string): { token: string; target: ParsedTailTarget | { direction: TailPoint } | null }[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];
  return trimmed.split(/\s+/).map((token) => {
    const direction = directions.get(token) ?? parseTailAngle(token);
    return { token, target: direction ? { direction } : parseTailTarget(token) };
  });
}

function segmentPoint(seg: ContourSegment, t: number): TailPoint {
  if (seg.kind === 'line') {
    return { x: seg.x0 + (seg.x1 - seg.x0) * t, y: seg.y0 + (seg.y1 - seg.y0) * t };
  }
  if (seg.kind === 'arc') {
    const angle = seg.start + seg.sweep * t;
    return { x: seg.cx + seg.rx * Math.cos(angle), y: seg.cy + seg.ry * Math.sin(angle) };
  }
  const mt = 1 - t;
  const mt2 = mt * mt;
  const t2 = t * t;
  return {
    x: mt2 * mt * seg.x0 + 3 * mt2 * t * seg.cx1 + 3 * mt * t2 * seg.cx2 + t2 * t * seg.x1,
    y: mt2 * mt * seg.y0 + 3 * mt2 * t * seg.cy1 + 3 * mt * t2 * seg.cy2 + t2 * t * seg.y1,
  };
}

function splitCubic(seg: Extract<ContourSegment, { kind: 'cubic' }>, t: number): [
  Extract<ContourSegment, { kind: 'cubic' }>,
  Extract<ContourSegment, { kind: 'cubic' }>,
] {
  const lerp = (a: number, b: number) => a + (b - a) * t;
  const x01 = lerp(seg.x0, seg.cx1);
  const y01 = lerp(seg.y0, seg.cy1);
  const x12 = lerp(seg.cx1, seg.cx2);
  const y12 = lerp(seg.cy1, seg.cy2);
  const x23 = lerp(seg.cx2, seg.x1);
  const y23 = lerp(seg.cy2, seg.y1);
  const x012 = lerp(x01, x12);
  const y012 = lerp(y01, y12);
  const x123 = lerp(x12, x23);
  const y123 = lerp(y12, y23);
  const x0123 = lerp(x012, x123);
  const y0123 = lerp(y012, y123);
  return [
    { kind: 'cubic', x0: seg.x0, y0: seg.y0, cx1: x01, cy1: y01, cx2: x012, cy2: y012, x1: x0123, y1: y0123 },
    { kind: 'cubic', x0: x0123, y0: y0123, cx1: x123, cy1: y123, cx2: x23, cy2: y23, x1: seg.x1, y1: seg.y1 },
  ];
}

function sliceSegment(seg: ContourSegment, t0: number, t1: number): ContourSegment {
  if (t0 <= 0 && t1 >= 1) return seg;
  if (seg.kind === 'line') {
    const a = segmentPoint(seg, t0);
    const b = segmentPoint(seg, t1);
    return { kind: 'line', x0: a.x, y0: a.y, x1: b.x, y1: b.y };
  }
  if (seg.kind === 'arc') {
    return { ...seg, start: seg.start + seg.sweep * t0, sweep: seg.sweep * (t1 - t0) };
  }
  const [left] = splitCubic(seg, t1);
  if (t0 <= 0) return left;
  const [, middle] = splitCubic(left, t0 / t1);
  return middle;
}

function segmentCommand(seg: ContourSegment): string {
  if (seg.kind === 'line') return `L${pt(seg.x1, seg.y1)}`;
  if (seg.kind === 'arc') {
    const end = segmentPoint(seg, 1);
    const largeArc = Math.abs(seg.sweep) > Math.PI ? 1 : 0;
    const sweepFlag = seg.sweep >= 0 ? 1 : 0;
    return `A${fmt(seg.rx)},${fmt(seg.ry)} 0 ${largeArc} ${sweepFlag} ${pt(end.x, end.y)}`;
  }
  return `C${pt(seg.cx1, seg.cy1)} ${pt(seg.cx2, seg.cy2)} ${pt(seg.x1, seg.y1)}`;
}

/** Clockwise piecewise contour for each supported balloon silhouette. */
export function buildShapeContour(
  shape: BalloonShape, width: number, height: number, inset: number, radius: number,
): ContourSegment[] {
  const w = width - inset * 2;
  const h = height - inset * 2;
  const px = (x: number) => inset + x * w;
  const py = (y: number) => inset + y * h;
  const line = (x0: number, y0: number, x1: number, y1: number): ContourSegment => ({
    kind: 'line', x0: px(x0), y0: py(y0), x1: px(x1), y1: py(y1),
  });
  const cubic = (
    x0: number, y0: number, cx1: number, cy1: number, cx2: number, cy2: number, x1: number, y1: number,
  ): ContourSegment => ({
    kind: 'cubic', x0: px(x0), y0: py(y0), cx1: px(cx1), cy1: py(cy1), cx2: px(cx2), cy2: py(cy2), x1: px(x1), y1: py(y1),
  });

  if (shape === 'oval') {
    return [
      cubic(0, 0.5, 0, 0.22386, 0.22386, 0, 0.5, 0),
      cubic(0.5, 0, 0.77614, 0, 1, 0.22386, 1, 0.5),
      cubic(1, 0.5, 1, 0.77614, 0.77614, 1, 0.5, 1),
      cubic(0.5, 1, 0.22386, 1, 0, 0.77614, 0, 0.5),
    ];
  }
  if (shape === 'rounded-rectangle' || shape === 'capsule') {
    const r = shape === 'capsule' ? Math.min(w, h) / 2 : Math.min(radius, w / 2, h / 2);
    const left = inset;
    const top = inset;
    const right = inset + w;
    const bottom = inset + h;
    const segments: ContourSegment[] = [];
    const addLine = (x0: number, y0: number, x1: number, y1: number) => {
      if (Math.abs(x1 - x0) > 1e-4 || Math.abs(y1 - y0) > 1e-4) {
        segments.push({ kind: 'line', x0, y0, x1, y1 });
      }
    };
    const addArc = (cx: number, cy: number, start: number) => {
      if (r > 1e-4) segments.push({ kind: 'arc', cx, cy, rx: r, ry: r, start, sweep: Math.PI / 2 });
    };
    addLine(left + r, top, right - r, top);
    addArc(right - r, top + r, -Math.PI / 2);
    addLine(right, top + r, right, bottom - r);
    addArc(right - r, bottom - r, 0);
    addLine(right - r, bottom, left + r, bottom);
    addArc(left + r, bottom - r, Math.PI / 2);
    addLine(left, bottom - r, left, top + r);
    addArc(left + r, top + r, Math.PI);
    return segments;
  }
  if (shape === 'angular') {
    const vertices: [number, number][] = [
      [0.08, 0], [0.92, 0], [1, 0.18], [1, 0.82],
      [0.92, 1], [0.08, 1], [0, 0.82], [0, 0.18],
    ];
    return vertices.map((curr, index) => {
      const next = vertices[(index + 1) % vertices.length]!;
      return line(curr[0], curr[1], next[0], next[1]);
    });
  }
  if (shape === 'cloud') {
    return [
      cubic(0.1, 0.24, 0.06, 0.1, 0.2, 0.01, 0.32, 0.08),
      cubic(0.32, 0.08, 0.39, 0, 0.59, 0, 0.67, 0.08),
      cubic(0.67, 0.08, 0.81, 0.01, 0.95, 0.1, 0.9, 0.26),
      cubic(0.9, 0.26, 1, 0.32, 1, 0.56, 0.92, 0.64),
      cubic(0.92, 0.64, 0.98, 0.82, 0.84, 0.98, 0.7, 0.9),
      cubic(0.7, 0.9, 0.6, 1, 0.42, 1, 0.32, 0.9),
      cubic(0.32, 0.9, 0.18, 0.99, 0.04, 0.86, 0.1, 0.69),
      cubic(0.1, 0.69, 0, 0.6, 0, 0.36, 0.1, 0.24),
    ];
  }
  const vertices: [number, number][] = Array.from({ length: 32 }, (_, index) => {
    const angle = (Math.PI * 2 * index) / 32;
    const reach = index % 2 === 0 ? 1 : 0.78;
    return [0.5 + Math.cos(angle) * reach * 0.5, 0.5 + Math.sin(angle) * reach * 0.5];
  });
  return vertices.map((curr, index) => {
    const next = vertices[(index + 1) % vertices.length]!;
    return line(curr[0], curr[1], next[0], next[1]);
  });
}

export function serializeContour(segments: readonly ContourSegment[]): string {
  const start = segmentPoint(segments[0]!, 0);
  return `M${pt(start.x, start.y)} ${segments.map(segmentCommand).join(' ')} Z`;
}

export interface Sample {
  segIndex: number;
  t: number;
  s: number;
  x: number;
  y: number;
}

export interface SampledContour {
  segments: readonly ContourSegment[];
  samples: Sample[];
  perimeter: number;
}

export function translateContour(segments: readonly ContourSegment[], dx: number, dy: number): ContourSegment[] {
  if (dx === 0 && dy === 0) return [...segments];
  return segments.map((seg) => {
    if (seg.kind === 'line') {
      return { kind: 'line', x0: seg.x0 + dx, y0: seg.y0 + dy, x1: seg.x1 + dx, y1: seg.y1 + dy };
    }
    if (seg.kind === 'arc') {
      return { ...seg, cx: seg.cx + dx, cy: seg.cy + dy };
    }
    return {
      kind: 'cubic',
      x0: seg.x0 + dx, y0: seg.y0 + dy,
      cx1: seg.cx1 + dx, cy1: seg.cy1 + dy,
      cx2: seg.cx2 + dx, cy2: seg.cy2 + dy,
      x1: seg.x1 + dx, y1: seg.y1 + dy,
    };
  });
}

export function sampleContour(segments: readonly ContourSegment[], curveSteps = 16): SampledContour {
  const samples: Sample[] = [];
  let s = 0;
  let prev: TailPoint | null = null;
  for (let segIndex = 0; segIndex < segments.length; segIndex++) {
    const seg = segments[segIndex]!;
    const steps = seg.kind === 'line' ? 2 : curveSteps;
    for (let step = 0; step < steps; step++) {
      const t = step / steps;
      const point = segmentPoint(seg, t);
      if (prev) s += dist(prev.x, prev.y, point.x, point.y);
      samples.push({ segIndex, t, s, x: point.x, y: point.y });
      prev = point;
    }
  }
  const close = segmentPoint(segments[0]!, 0);
  const perimeter = s + (prev ? dist(prev.x, prev.y, close.x, close.y) : 0);
  return { segments, samples, perimeter };
}

export function pointInContour(samples: readonly { x: number; y: number }[], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = samples.length - 1; i < samples.length; j = i++) {
    const a = samples[i]!;
    const b = samples[j]!;
    if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

export function closestOnContour(contour: SampledContour, tx: number, ty: number): { s: number; x: number; y: number; distance: number } {
  const { samples, perimeter } = contour;
  let bestDist = Infinity;
  let bestS = 0;
  let bestX = samples[0]!.x;
  let bestY = samples[0]!.y;
  for (let i = 0; i < samples.length; i++) {
    const a = samples[i]!;
    const b = samples[(i + 1) % samples.length]!;
    const segLen = (i + 1 < samples.length ? b.s : perimeter) - a.s;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    const u = len2 > 1e-8 ? clamp(((tx - a.x) * dx + (ty - a.y) * dy) / len2, 0, 1) : 0;
    const px = a.x + dx * u;
    const py = a.y + dy * u;
    const d = dist(px, py, tx, ty);
    if (d < bestDist) {
      bestDist = d;
      bestS = a.s + segLen * u;
      bestX = px;
      bestY = py;
    }
  }
  return { s: ((bestS % perimeter) + perimeter) % perimeter, x: bestX, y: bestY, distance: bestDist };
}

export function locateArcLength(contour: SampledContour, rawS: number): { segIndex: number; t: number; point: TailPoint } {
  const { samples, segments, perimeter } = contour;
  const s = ((rawS % perimeter) + perimeter) % perimeter;
  let lo = 0;
  let hi = samples.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (samples[mid]!.s <= s) lo = mid;
    else hi = mid - 1;
  }
  const a = samples[lo]!;
  const nextIdx = lo + 1;
  const b = nextIdx < samples.length ? samples[nextIdx]! : { segIndex: a.segIndex, t: 1, s: perimeter };
  const tEnd = b.segIndex === a.segIndex ? b.t : 1;
  const span = b.s - a.s;
  const frac = span > 1e-8 ? clamp((s - a.s) / span, 0, 1) : 0;
  const t = a.t + (tEnd - a.t) * frac;
  return { segIndex: a.segIndex, t, point: segmentPoint(segments[a.segIndex]!, t) };
}

export function extractContourRange(contour: SampledContour, sFrom: number, sTo: number): ContourSegment[] {
  const out: ContourSegment[] = [];
  const { perimeter, segments } = contour;
  let remaining = sTo - sFrom;
  if (remaining <= 1e-4) return out;
  let cursor = ((sFrom % perimeter) + perimeter) % perimeter;
  let guard = segments.length * 3 + 4;
  while (remaining > 1e-4 && guard-- > 0) {
    const startLoc = locateArcLength(contour, cursor);
    const step = Math.min(remaining, perimeter - cursor);
    const endRaw = cursor + step;
    const endLoc = endRaw >= perimeter - 1e-6
      ? { segIndex: segments.length - 1, t: 1 }
      : locateArcLength(contour, endRaw);
    if (startLoc.segIndex === endLoc.segIndex && endLoc.t >= startLoc.t) {
      if (endLoc.t - startLoc.t > 1e-5) {
        out.push(sliceSegment(segments[startLoc.segIndex]!, startLoc.t, endLoc.t));
      }
    } else {
      if (1 - startLoc.t > 1e-5) {
        out.push(sliceSegment(segments[startLoc.segIndex]!, startLoc.t, 1));
      }
      for (let idx = startLoc.segIndex + 1; idx < endLoc.segIndex; idx++) {
        out.push(segments[idx]!);
      }
      if (endLoc.t > 1e-5) {
        out.push(sliceSegment(segments[endLoc.segIndex]!, 0, endLoc.t));
      }
    }
    remaining -= step;
    cursor = 0;
  }
  return out;
}

function emitContourRange(contour: SampledContour, sFrom: number, sTo: number, out: string[]) {
  for (const seg of extractContourRange(contour, sFrom, sTo)) {
    out.push(segmentCommand(seg));
  }
}

function curvedTailCommands(
  pA: TailPoint, pB: TailPoint, tip: TailPoint, center: TailPoint, curveFactor: number,
): string[] {
  const midX = (pA.x + pB.x) / 2;
  const midY = (pA.y + pB.y) / 2;
  const vx = tip.x - midX;
  const vy = tip.y - midY;
  const length = Math.hypot(vx, vy);
  if (length < 1e-4 || Math.abs(curveFactor) < 1e-4) {
    return [`L${pt(tip.x, tip.y)}`, `L${pt(pB.x, pB.y)}`];
  }
  const nx = -vy / length;
  const ny = vx / length;
  // Choose natural bend direction from the lateral offset of the tip relative to center -> base.
  const cross = (midX - center.x) * vy - (midY - center.y) * vx;
  const naturalSign = Math.abs(cross) > 1e-2 ? Math.sign(cross) : (midX >= center.x ? 1 : -1);
  const bendSign = curveFactor >= 0 ? naturalSign : -naturalSign;
  const bend = Math.min(length * Math.abs(curveFactor), length * 0.3, 36);
  const bx = bendSign * nx;
  const by = bendSign * ny;
  // Pull the inner edge slightly further into the bend and slightly earlier than
  // the outer edge so the stem tapers continuously from its base to a crisp tip
  // without bulging past the rim. Cap the inner excess against base width so the
  // two edges stay strictly separated and never cross.
  const baseWidth = dist(pA.x, pA.y, pB.x, pB.y);
  const sideA = (pA.x - midX) * bx + (pA.y - midY) * by;
  const isAOuter = sideA >= 0;
  const outerShift = bend * 0.52;
  const innerShift = outerShift + Math.min(bend * 0.2, baseWidth * 0.28);
  const shiftA = isAOuter ? outerShift : innerShift;
  const shiftB = isAOuter ? innerShift : outerShift;
  const tA = isAOuter ? 0.48 : 0.42;
  const tB = isAOuter ? 0.42 : 0.48;
  const cAx = pA.x + (tip.x - pA.x) * tA + bx * shiftA;
  const cAy = pA.y + (tip.y - pA.y) * tA + by * shiftA;
  const cBx = pB.x + (tip.x - pB.x) * tB + bx * shiftB;
  const cBy = pB.y + (tip.y - pB.y) * tB + by * shiftB;
  return [`Q${pt(cAx, cAy)} ${pt(tip.x, tip.y)}`, `Q${pt(cBx, cBy)} ${pt(pB.x, pB.y)}`];
}

function circleSubpath(cx: number, cy: number, r: number): string {
  return `M${pt(cx - r, cy)} A${fmt(r)},${fmt(r)} 0 1 1 ${pt(cx + r, cy)} A${fmt(r)},${fmt(r)} 0 1 1 ${pt(cx - r, cy)} Z`;
}

function thoughtTrailPaths(
  anchor: TailPoint, tip: TailPoint, center: TailPoint, stroke: number, curveFactor: number,
): string[] {
  const vx = tip.x - anchor.x;
  const vy = tip.y - anchor.y;
  const length = Math.hypot(vx, vy);
  if (length < 1e-4) return [];
  const nx = -vy / length;
  const ny = vx / length;
  const cross = (anchor.x - center.x) * vy - (anchor.y - center.y) * vx;
  const naturalSign = Math.abs(cross) > 1e-2 ? Math.sign(cross) : 1;
  const bendSign = curveFactor >= 0 ? naturalSign : -naturalSign;
  const bend = Math.min(length * Math.abs(curveFactor) * 0.65, 28);
  const ctrlX = (anchor.x + tip.x) / 2 + bendSign * nx * bend;
  const ctrlY = (anchor.y + tip.y) / 2 + bendSign * ny * bend;
  const evalQuad = (t: number): TailPoint => {
    const mt = 1 - t;
    return {
      x: mt * mt * anchor.x + 2 * mt * t * ctrlX + t * t * tip.x,
      y: mt * mt * anchor.y + 2 * mt * t * ctrlY + t * t * tip.y,
    };
  };
  const clearance = stroke + 4;
  const r1 = clamp(length * 0.12, 5.5, 14);
  const count = length < 52 ? 2 : 3;
  const radii = count === 2 ? [r1 * 0.82, r1 * 0.45] : [r1, r1 * 0.68, r1 * 0.44];
  const minT = clamp((clearance + radii[0]!) / length, 0.16, 0.4);
  const maxT = clamp(1 - radii.at(-1)! / length, minT + 0.25, 0.96);
  const ts = count === 2 ? [minT, maxT] : [minT, (minT + maxT) / 2, maxT];
  return radii.map((r, index) => {
    const pos = evalQuad(ts[index]!);
    return circleSubpath(pos.x, pos.y, r);
  });
}

export interface TailAttachmentOptions {
  width: number;
  height: number;
  stroke: number;
  style: ResolvedTailStyle;
  tailWidth: number;
  tailCurve: number;
  /** Optional maximum stem length from contour anchor toward tip (in authored px). */
  tailLength?: number | undefined;
  targets: readonly TailTarget[];
  /** Contour centre used to pick bend direction; defaults to the middle of 0..width × 0..height. */
  center?: TailPoint | undefined;
}

export interface TailAttachmentResult {
  path: string;
  renderedCount: number;
  rejectedIndices: number[];
  tips: TailPoint[];
}

export function lateralArcSpan(
  contour: SampledContour,
  sAnchor: number,
  anchor: TailPoint,
  tip: TailPoint,
  targetHalfWidth: number,
  direction: -1 | 1,
): number {
  const { perimeter } = contour;
  const dx = tip.x - anchor.x;
  const dy = tip.y - anchor.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-4) return targetHalfWidth;
  // Unit tangent perpendicular to the anchor -> tip vector.
  const tx = -dy / len;
  const ty = dx / len;
  const maxArc = Math.min(perimeter * 0.12, Math.max(targetHalfWidth * 3.5, 24));
  const step = Math.max(1.5, targetHalfWidth / 8);
  let bestArc = Math.min(targetHalfWidth, maxArc);
  let bestLateral = 0;
  for (let arc = step; arc <= maxArc; arc += step) {
    const p = locateArcLength(contour, sAnchor + direction * arc).point;
    const lateral = Math.abs((p.x - anchor.x) * tx + (p.y - anchor.y) * ty);
    if (lateral > bestLateral) {
      bestLateral = lateral;
      bestArc = arc;
    }
    if (lateral >= targetHalfWidth) return arc;
  }
  return bestArc;
}

// Cast from a member's centre through the final outline. Use the last exit
// so a stem cannot end up inside a neighbouring bubble or a scalloped edge.
function directionalAnchor({ samples, perimeter }: SampledContour, origin: TailPoint, direction: TailPoint) {
  let distance = -1;
  let anchor = null;
  for (let i = 0; i < samples.length; i++) {
    const a = samples[i]!;
    const b = samples[(i + 1) % samples.length]!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const det = direction.x * dy - direction.y * dx;
    if (Math.abs(det) < 1e-8) continue;
    const x = a.x - origin.x;
    const y = a.y - origin.y;
    const u = (x * direction.y - y * direction.x) / det;
    const t = (x * dy - y * dx) / det;
    if (u < -1e-8 || u > 1 + 1e-8 || t < 0 || t <= distance) continue;
    distance = t;
    const s = a.s + u * ((samples[i + 1]?.s ?? perimeter) - a.s);
    anchor = { x: a.x + u * dx, y: a.y + u * dy, s };
  }
  return anchor;
}

function tailPlacement(contour: SampledContour, target: TailTarget, minClearance: number, length?: number) {
  const limit = length !== undefined && Number.isFinite(length) && length > 0 ? Math.max(minClearance, length) : null;
  if ('direction' in target) {
    const { origin, direction } = target;
    const anchor = directionalAnchor(contour, origin, direction);
    if (!anchor) return null;
    const distance = limit ?? Math.max(32, minClearance);
    const tip = { x: anchor.x + direction.x * distance, y: anchor.y + direction.y * distance };
    return { anchor, tip, distance, s: anchor.s };
  }
  if (!Number.isFinite(target.x) || !Number.isFinite(target.y) || pointInContour(contour.samples, target.x, target.y)) return null;
  const anchor = closestOnContour(contour, target.x, target.y);
  if (anchor.distance < minClearance) return null;
  const distance = Math.min(anchor.distance, limit ?? Infinity);
  const tip = distance < anchor.distance
    ? {
        x: anchor.x + ((target.x - anchor.x) / anchor.distance) * distance,
        y: anchor.y + ((target.y - anchor.y) / anchor.distance) * distance,
      }
    : target;
  return { anchor, tip, distance, s: anchor.s };
}

/** Attach one or more tails to a closed clockwise contour with zero interior seams. */
export function attachTailsToContour(
  segments: readonly ContourSegment[],
  { width, height, stroke, style, tailWidth, tailCurve, tailLength, targets, center: requestedCenter }: TailAttachmentOptions,
): TailAttachmentResult {
  if (!targets.length) {
    return { path: serializeContour(segments), renderedCount: 0, rejectedIndices: [], tips: [] };
  }
  const contour = sampleContour(segments);
  const { perimeter } = contour;
  const center: TailPoint = requestedCenter ?? { x: width / 2, y: height / 2 };
  const minClearance = Math.max(stroke * 2, 8);
  const rejectedIndices: number[] = [];

  interface Candidate {
    index: number;
    tip: TailPoint;
    anchor: TailPoint;
    s: number;
    distance: number;
    halfBefore: number;
    halfAfter: number;
  }

  const valid: Candidate[] = [];
  for (let index = 0; index < targets.length; index++) {
    const placement = tailPlacement(contour, targets[index]!, minClearance, tailLength);
    if (!placement) {
      rejectedIndices.push(index);
      continue;
    }
    const { anchor, tip, distance, s } = placement;
    const maxBase = Math.min(perimeter * 0.16, Math.min(width, height) * 0.4, distance * 0.85);
    const clampedBase = clamp(tailWidth, Math.min(12, maxBase), maxBase);
    const halfBefore = lateralArcSpan(contour, s, anchor, tip, clampedBase / 2, -1);
    const halfAfter = lateralArcSpan(contour, s, anchor, tip, clampedBase / 2, 1);
    valid.push({ index, ...placement, halfBefore, halfAfter });
  }

  if (!valid.length) {
    return { path: serializeContour(segments), renderedCount: 0, rejectedIndices, tips: [] };
  }

  if (style === 'thought') {
    const body = serializeContour(segments);
    const bubbles = valid.flatMap((entry) => thoughtTrailPaths(entry.anchor, entry.tip, center, stroke, tailCurve));
    return { path: `${body} ${bubbles.join(' ')}`, renderedCount: valid.length, rejectedIndices, tips: valid.map((entry) => entry.tip) };
  }

  // Sort clockwise by perimeter arc-length and resolve any adjacent base overlap.
  valid.sort((a, b) => a.s - b.s);
  const minGap = 4;
  const minHalf = 4;
  const kept: Candidate[] = [];
  for (const candidate of valid) {
    const prev = kept.at(-1);
    if (prev && candidate.s - prev.s < minHalf * 2 + minGap) {
      rejectedIndices.push(candidate.index);
      continue;
    }
    kept.push(candidate);
  }
  if (kept.length > 1) {
    const first = kept[0]!;
    const last = kept.at(-1)!;
    if (first.s + perimeter - last.s < minHalf * 2 + minGap) {
      rejectedIndices.push(last.index);
      kept.pop();
    }
  }
  for (let i = 0; i < kept.length; i++) {
    const curr = kept[i]!;
    const next = kept[(i + 1) % kept.length]!;
    const gap = i + 1 < kept.length ? next.s - curr.s : next.s + perimeter - curr.s;
    const available = Math.max(0, gap - minGap);
    if (curr.halfAfter + next.halfBefore > available) {
      const ratio = available / (curr.halfAfter + next.halfBefore);
      curr.halfAfter *= ratio;
      next.halfBefore *= ratio;
    }
  }

  // Unwrap traversal from the end of the last tail's cut so every cut interval
  // lies strictly inside [0, perimeter] in ascending order.
  const firstTail = kept[0]!;
  const originS = ((firstTail.s + firstTail.halfAfter) % perimeter + perimeter) % perimeter;
  const shift = (s: number) => ((s - originS) % perimeter + perimeter) % perimeter;

  interface Cut {
    start: number;
    end: number;
    tip: TailPoint;
  }
  const cuts: Cut[] = kept.map((entry) => {
    const rawStart = entry.s - entry.halfBefore;
    const start = shift(rawStart);
    const span = entry.halfBefore + entry.halfAfter;
    const end = start + span;
    return { start, end, tip: entry.tip };
  }).sort((a, b) => a.start - b.start);

  const startPt = locateArcLength(contour, originS).point;
  const commands: string[] = [`M${pt(startPt.x, startPt.y)}`];
  let cursor = 0;
  for (const cut of cuts) {
    if (cut.start > cursor + 1e-4) {
      emitContourRange(contour, originS + cursor, originS + cut.start, commands);
    }
    const pA = locateArcLength(contour, originS + cut.start).point;
    const pB = locateArcLength(contour, originS + cut.end).point;
    if (style === 'straight') {
      commands.push(`L${pt(cut.tip.x, cut.tip.y)}`, `L${pt(pB.x, pB.y)}`);
    } else {
      commands.push(...curvedTailCommands(pA, pB, cut.tip, center, tailCurve));
    }
    cursor = cut.end;
  }
  if (perimeter - cursor > 1e-4) {
    emitContourRange(contour, originS + cursor, originS + perimeter, commands);
  }
  commands.push('Z');
  return { path: commands.join(' '), renderedCount: kept.length, rejectedIndices, tips: kept.map((entry) => entry.tip) };
}
