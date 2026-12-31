import { parseCutSyntax, resolveCssLength } from './cut-syntax.js';
import type { ReadingDirection } from '../reader/spreads.js';

export interface Point2D {
  readonly x: number;
  readonly y: number;
}

export interface OuterOutsets {
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
}

export interface CutRegion {
  /** 1-based region index after reading-order sort. */
  readonly index: number;
  /** Tight bounding box in the container's usable content space (design px). */
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  /** Polygon vertices in container content space (clockwise in screen Y-down). */
  readonly points: readonly Point2D[];
  /** Polygon vertices local to the tight bounding box (0..width, 0..height). */
  readonly localPoints: readonly Point2D[];
  /** Ready-to-apply CSS clip-path value in local design px. */
  readonly clipPath: string;
  /** Internal topological face edges for optional outer-edge bleed expansion. */
  readonly edges: readonly { readonly a: Point2D; readonly b: Point2D; readonly isBoundary: boolean }[];
}

export interface CutSolveResult {
  readonly regions: readonly CutRegion[];
  readonly error: string | null;
}

interface ResolvedCut {
  readonly points: readonly (Point2D & { readonly meet: boolean })[];
}

interface Segment {
  a: Point2D;
  b: Point2D;
  isBoundary: boolean;
}

interface DirectedEdge {
  readonly from: number;
  readonly to: number;
  readonly isBoundary: boolean;
  readonly angle: number;
}

const SNAP_PX = 1;
const EPS = 1e-4;
const VERTEX_EPS = 1e-3;

function dist(a: Point2D, b: Point2D): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function lerpPt(a: Point2D, b: Point2D, t: number): Point2D {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

function closestPointOnSegment(p: Point2D, a: Point2D, b: Point2D): Point2D {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-12) return a;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
  return { x: a.x + dx * t, y: a.y + dy * t };
}

/** Parametric intersection of segments p1->p2 and p3->p4; returns (t, u) in [0, 1] when crossing/touching. */
function intersectSegments(
  p1: Point2D,
  p2: Point2D,
  p3: Point2D,
  p4: Point2D,
  tol = 1e-6,
): { t: number; u: number; point: Point2D } | null {
  const rX = p2.x - p1.x;
  const rY = p2.y - p1.y;
  const sX = p4.x - p3.x;
  const sY = p4.y - p3.y;
  const denom = rX * sY - rY * sX;
  if (Math.abs(denom) < 1e-9) return null;
  const qpX = p3.x - p1.x;
  const qpY = p3.y - p1.y;
  const t = (qpX * sY - qpY * sX) / denom;
  const u = (qpX * rY - qpY * rX) / denom;
  if (t < -tol || t > 1 + tol || u < -tol || u > 1 + tol) return null;
  const tc = Math.max(0, Math.min(1, t));
  return { t: tc, u: Math.max(0, Math.min(1, u)), point: lerpPt(p1, p2, tc) };
}

/** Clip segment a->b to rectangle [0, width] x [0, height] via Liang-Barsky. */
function clipSegmentToBox(a: Point2D, b: Point2D, width: number, height: number): [Point2D, Point2D] | null {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  let t0 = 0;
  let t1 = 1;
  const checks: [number, number][] = [
    [-dx, a.x],
    [dx, width - a.x],
    [-dy, a.y],
    [dy, height - a.y],
  ];
  for (const [p, q] of checks) {
    if (Math.abs(p) < 1e-12) {
      if (q < -EPS) return null;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1 + EPS) return null;
        if (r > t0) t0 = r;
      } else {
        if (r < t0 - EPS) return null;
        if (r < t1) t1 = r;
      }
    }
  }
  if (t0 > t1) return null;
  const p0 = lerpPt(a, b, Math.max(0, Math.min(1, t0)));
  const p1 = lerpPt(a, b, Math.max(0, Math.min(1, t1)));
  return dist(p0, p1) > EPS ? [p0, p1] : null;
}

function snapPoint(p: Point2D, width: number, height: number, prior: readonly Segment[]): Point2D {
  let x = p.x;
  let y = p.y;
  if (Math.abs(x) <= SNAP_PX) x = 0;
  else if (Math.abs(x - width) <= SNAP_PX) x = width;
  if (Math.abs(y) <= SNAP_PX) y = 0;
  else if (Math.abs(y - height) <= SNAP_PX) y = height;
  const snapped = { x, y };

  // Prefer snapping to an existing cut endpoint first, then to an existing cut segment interior.
  let bestEndpoint: Point2D | null = null;
  let bestEndpointDist = SNAP_PX;
  for (const seg of prior) {
    for (const end of [seg.a, seg.b]) {
      const d = dist(snapped, end);
      if (d <= bestEndpointDist) {
        bestEndpointDist = d;
        bestEndpoint = end;
      }
    }
  }
  if (bestEndpoint) return bestEndpoint;

  let bestProj: Point2D | null = null;
  let bestProjDist = SNAP_PX;
  for (const seg of prior) {
    const proj = closestPointOnSegment(snapped, seg.a, seg.b);
    const d = dist(snapped, proj);
    if (d <= bestProjDist) {
      bestProjDist = d;
      bestProj = proj;
    }
  }
  return bestProj ?? snapped;
}

function findFirstPriorHit(from: Point2D, to: Point2D, prior: readonly Segment[]): number | null {
  const segLen = dist(from, to);
  if (segLen < EPS) return null;
  const minT = 1e-4;
  const maxT = 1 + SNAP_PX / segLen;
  let bestT: number | null = null;
  for (const seg of prior) {
    const rX = to.x - from.x;
    const rY = to.y - from.y;
    const sX = seg.b.x - seg.a.x;
    const sY = seg.b.y - seg.a.y;
    const denom = rX * sY - rY * sX;
    if (Math.abs(denom) < 1e-9) continue;
    const qpX = seg.a.x - from.x;
    const qpY = seg.a.y - from.y;
    const t = (qpX * sY - qpY * sX) / denom;
    const u = (qpX * rY - qpY * rX) / denom;
    const uTol = SNAP_PX / Math.max(1, dist(seg.a, seg.b));
    if (t >= minT && t <= maxT && u >= -uTol && u <= 1 + uTol) {
      if (bestT === null || t < bestT) bestT = t;
    }
  }
  return bestT;
}

function isPointOnOuterEdge(a: Point2D, b: Point2D, width: number, height: number): boolean {
  return (Math.abs(a.x) < VERTEX_EPS && Math.abs(b.x) < VERTEX_EPS)
    || (Math.abs(a.x - width) < VERTEX_EPS && Math.abs(b.x - width) < VERTEX_EPS)
    || (Math.abs(a.y) < VERTEX_EPS && Math.abs(b.y) < VERTEX_EPS)
    || (Math.abs(a.y - height) < VERTEX_EPS && Math.abs(b.y - height) < VERTEX_EPS);
}

/** Twice signed area; positive for clockwise loops in screen coordinates (+X right, +Y down). */
function signedArea2(pts: readonly Point2D[]): number {
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]!;
    const b = pts[(i + 1) % pts.length]!;
    sum += a.x * b.y - b.x * a.y;
  }
  return sum;
}

function polygonCentroid(pts: readonly Point2D[]): Point2D {
  let cx = 0;
  let cy = 0;
  let a2 = 0;
  for (let i = 0; i < pts.length; i++) {
    const p0 = pts[i]!;
    const p1 = pts[(i + 1) % pts.length]!;
    const cross = p0.x * p1.y - p1.x * p0.y;
    a2 += cross;
    cx += (p0.x + p1.x) * cross;
    cy += (p0.y + p1.y) * cross;
  }
  if (Math.abs(a2) < 1e-6) {
    const avgX = pts.reduce((s, p) => s + p.x, 0) / pts.length;
    const avgY = pts.reduce((s, p) => s + p.y, 0) / pts.length;
    return { x: avgX, y: avgY };
  }
  return { x: cx / (3 * a2), y: cy / (3 * a2) };
}

function boundingBox(pts: readonly Point2D[]) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
}

interface FaceEdge {
  a: Point2D;
  b: Point2D;
  isBoundary: boolean;
}

function simplifyFaceEdges(edges: readonly FaceEdge[]): FaceEdge[] {
  if (edges.length === 0) return [];
  const merged: FaceEdge[] = [{ ...edges[0]! }];
  for (let i = 1; i < edges.length; i++) {
    const prev = merged[merged.length - 1]!;
    const curr = edges[i]!;
    const dx1 = prev.b.x - prev.a.x;
    const dy1 = prev.b.y - prev.a.y;
    const dx2 = curr.b.x - curr.a.x;
    const dy2 = curr.b.y - curr.a.y;
    const l1 = Math.hypot(dx1, dy1);
    const l2 = Math.hypot(dx2, dy2);
    const cross = (dx1 * dy2 - dy1 * dx2) / Math.max(1e-9, l1 * l2);
    const dot = (dx1 * dx2 + dy1 * dy2) / Math.max(1e-9, l1 * l2);
    if (prev.isBoundary === curr.isBoundary && Math.abs(cross) < 1e-4 && dot > 0) {
      prev.b = curr.b;
    } else {
      merged.push({ ...curr });
    }
  }
  if (merged.length > 1) {
    const first = merged[0]!;
    const last = merged[merged.length - 1]!;
    const dx1 = last.b.x - last.a.x;
    const dy1 = last.b.y - last.a.y;
    const dx2 = first.b.x - first.a.x;
    const dy2 = first.b.y - first.a.y;
    const l1 = Math.hypot(dx1, dy1);
    const l2 = Math.hypot(dx2, dy2);
    const cross = (dx1 * dy2 - dy1 * dx2) / Math.max(1e-9, l1 * l2);
    const dot = (dx1 * dx2 + dy1 * dy2) / Math.max(1e-9, l1 * l2);
    if (last.isBoundary === first.isBoundary && Math.abs(cross) < 1e-4 && dot > 0) {
      first.a = last.a;
      merged.pop();
    }
  }
  return merged;
}

function isConvexClockwise(edges: readonly FaceEdge[]): boolean {
  for (let i = 0; i < edges.length; i++) {
    const e1 = edges[i]!;
    const e2 = edges[(i + 1) % edges.length]!;
    const dx1 = e1.b.x - e1.a.x;
    const dy1 = e1.b.y - e1.a.y;
    const dx2 = e2.b.x - e2.a.x;
    const dy2 = e2.b.y - e2.a.y;
    if (dx1 * dy2 - dy1 * dx2 < -1e-3) return false;
  }
  return true;
}

function clipPolygonByHalfPlane(poly: readonly Point2D[], linePoint: Point2D, normal: Point2D): Point2D[] {
  if (poly.length === 0) return [];
  const out: Point2D[] = [];
  const evalDist = (p: Point2D) => (p.x - linePoint.x) * normal.x + (p.y - linePoint.y) * normal.y;
  for (let i = 0; i < poly.length; i++) {
    const curr = poly[i]!;
    const prev = poly[(i - 1 + poly.length) % poly.length]!;
    const dCurr = evalDist(curr);
    const dPrev = evalDist(prev);
    const inCurr = dCurr >= -1e-5;
    const inPrev = dPrev >= -1e-5;
    if (inCurr !== inPrev) {
      const denom = dPrev - dCurr;
      const t = Math.abs(denom) < 1e-12 ? 0 : dPrev / denom;
      out.push(lerpPt(prev, curr, t));
    }
    if (inCurr) out.push(curr);
  }
  // Deduplicate adjacent near-identical vertices
  const clean: Point2D[] = [];
  for (const p of out) {
    if (clean.length === 0 || dist(clean[clean.length - 1]!, p) > 1e-3) clean.push(p);
  }
  if (clean.length > 1 && dist(clean[0]!, clean[clean.length - 1]!) <= 1e-3) clean.pop();
  return clean;
}

function hasSelfIntersection(pts: readonly Point2D[]): boolean {
  const n = pts.length;
  if (n < 4) return false;
  for (let i = 0; i < n; i++) {
    const a1 = pts[i]!;
    const a2 = pts[(i + 1) % n]!;
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const b1 = pts[j]!;
      const b2 = pts[(j + 1) % n]!;
      const hit = intersectSegments(a1, a2, b1, b2, -1e-4);
      if (hit) return true;
    }
  }
  return false;
}

const NO_OUTSETS: OuterOutsets = { top: 0, right: 0, bottom: 0, left: 0 };

function boundaryOutsetForNormal(nx: number, ny: number, outsets: OuterOutsets): number {
  if (ny > 0.9) return outsets.top;
  if (nx < -0.9) return outsets.right;
  if (ny < -0.9) return outsets.bottom;
  if (nx > 0.9) return outsets.left;
  return 0;
}

function insetFace(
  edges: readonly FaceEdge[],
  gutterInline: number,
  gutterBlock: number,
  width: number,
  height: number,
  outsets: OuterOutsets = NO_OUTSETS,
): Point2D[] | null {
  const simplified = simplifyFaceEdges(edges);
  if (simplified.length < 3) return null;
  const hasOutsets = outsets.top > 0 || outsets.right > 0 || outsets.bottom > 0 || outsets.left > 0;
  if (gutterInline <= 0 && gutterBlock <= 0 && !hasOutsets) return simplified.map((e) => e.a);

  const lines = simplified.map((edge) => {
    const dx = edge.b.x - edge.a.x;
    const dy = edge.b.y - edge.a.y;
    const len = Math.hypot(dx, dy);
    const ux = dx / len;
    const uy = dy / len;
    // Clockwise in Y-down screen coordinates: inward unit normal is (-uy, ux).
    const nx = -uy;
    const ny = ux;
    const interiorHalf = 0.5 * Math.hypot(nx * gutterInline, ny * gutterBlock);
    const offset = edge.isBoundary ? -boundaryOutsetForNormal(nx, ny, outsets) : interiorHalf;
    return {
      point: { x: edge.a.x + nx * offset, y: edge.a.y + ny * offset },
      dir: { x: ux, y: uy },
      normal: { x: nx, y: ny },
    };
  });

  if (isConvexClockwise(simplified)) {
    let poly: Point2D[] = [
      { x: -outsets.left, y: -outsets.top },
      { x: width + outsets.right, y: -outsets.top },
      { x: width + outsets.right, y: height + outsets.bottom },
      { x: -outsets.left, y: height + outsets.bottom },
    ];
    for (const line of lines) {
      poly = clipPolygonByHalfPlane(poly, line.point, line.normal);
      if (poly.length < 3) return null;
    }
    return signedArea2(poly) > 1 ? poly : null;
  }

  // Non-convex face (e.g. unsplit bent seam): intersect adjacent shifted edge lines.
  const miter: Point2D[] = [];
  for (let i = 0; i < lines.length; i++) {
    const prev = lines[(i - 1 + lines.length) % lines.length]!;
    const curr = lines[i]!;
    const denom = prev.dir.x * curr.dir.y - prev.dir.y * curr.dir.x;
    if (Math.abs(denom) < 1e-7) return null;
    const dx = curr.point.x - prev.point.x;
    const dy = curr.point.y - prev.point.y;
    const t = (dx * curr.dir.y - dy * curr.dir.x) / denom;
    const pt = { x: prev.point.x + prev.dir.x * t, y: prev.point.y + prev.dir.y * t };
    if (miter.length === 0 || dist(miter[miter.length - 1]!, pt) > 1e-3) miter.push(pt);
  }
  if (miter.length > 1 && dist(miter[0]!, miter[miter.length - 1]!) <= 1e-3) miter.pop();
  if (miter.length < 3 || signedArea2(miter) <= 1 || hasSelfIntersection(miter)) return null;
  return miter;
}

function buildCutRegion(
  index: number,
  edges: readonly FaceEdge[],
  insetPts: readonly Point2D[],
): CutRegion | null {
  const box = boundingBox(insetPts);
  if (box.width < 1 || box.height < 1) return null;
  const localPoints = insetPts.map((p) => ({ x: p.x - box.minX, y: p.y - box.minY }));
  const clipPath = `polygon(${localPoints.map((p) => `${p.x.toFixed(2)}px ${p.y.toFixed(2)}px`).join(', ')})`;
  return {
    index,
    x: box.minX,
    y: box.minY,
    width: box.width,
    height: box.height,
    points: insetPts,
    localPoints,
    clipPath,
    edges,
  };
}

/** Expand a solved region along outer container edges for `.enc-panel--bleed*` panels. */
export function expandCutRegionOuter(
  region: CutRegion,
  width: number,
  height: number,
  gutterInline: number,
  gutterBlock: number,
  outsets: OuterOutsets,
): CutRegion | null {
  const pts = insetFace(region.edges as readonly FaceEdge[], gutterInline, gutterBlock, width, height, outsets);
  if (!pts) return null;
  return buildCutRegion(region.index, region.edges as readonly FaceEdge[], pts);
}

/**
 * Solve planar cuts across a `width × height` design-space container with
 * `gutter` (inline) and optional `gutterBlock` spacing and `ltr`/`rtl` sorting.
 */
export function solvePlanarCuts(
  rawCuts: string,
  width: number,
  height: number,
  gutter: number,
  direction: ReadingDirection = 'ltr',
  gutterBlock = gutter,
): CutSolveResult {
  const trimmed = rawCuts.trim();
  if (!trimmed || trimmed.toLowerCase() === 'none') {
    return { regions: [], error: null };
  }
  if (!(width > 0) || !(height > 0)) {
    return {
      regions: [],
      error: 'Cut container has zero usable size; declare --enc-band-height, --enc-band-ratio, --enc-page-height, or a format preset.',
    };
  }
  const safeGutterInline = Number.isFinite(gutter) && gutter > 0 ? gutter : 0;
  const safeGutterBlock = Number.isFinite(gutterBlock) && gutterBlock > 0 ? gutterBlock : 0;

  const parsed = parseCutSyntax(trimmed);
  if (parsed.error) return { regions: [], error: parsed.error };

  const resolvedCuts: ResolvedCut[] = [];
  for (const cut of parsed.cuts) {
    const pts: (Point2D & { readonly meet: boolean })[] = [];
    for (const pt of cut) {
      const x = resolveCssLength(pt.rawX, width);
      const y = resolveCssLength(pt.rawY, height);
      if (x === null || y === null) {
        return { regions: [], error: `Unsupported coordinate "${pt.rawX} ${pt.rawY}" in --enc-cuts; use %, px, 0, or calc().` };
      }
      pts.push({ x, y, meet: pt.meet });
    }
    resolvedCuts.push({ points: pts });
  }

  const priorSegments: Segment[] = [];
  for (const cut of resolvedCuts) {
    const pts = cut.points.map((p) => ({ x: p.x, y: p.y }));
    const startMeet = cut.points[0]!.meet;
    const endMeet = cut.points[cut.points.length - 1]!.meet;
    if ((startMeet || endMeet) && priorSegments.length === 0) {
      return { regions: [], error: 'The first cut in --enc-cuts cannot use "meet" because no prior cut exists.' };
    }

    if (pts.length === 2 && startMeet && endMeet) {
      const p0 = pts[0]!;
      const p1 = pts[1]!;
      const tStart = findFirstPriorHit(p0, p1, priorSegments);
      const uEnd = findFirstPriorHit(p1, p0, priorSegments);
      const tEnd = uEnd !== null ? 1 - uEnd : null;
      if (tStart === null || tEnd === null || tEnd - tStart <= 1e-4) {
        return { regions: [], error: 'A double-"meet" cut in --enc-cuts did not bridge two distinct prior cuts.' };
      }
      pts[0] = lerpPt(p0, p1, tStart);
      pts[1] = lerpPt(p0, p1, tEnd);
    } else {
      if (startMeet) {
        const hitU = findFirstPriorHit(pts[1]!, pts[0]!, priorSegments);
        if (hitU === null) {
          return { regions: [], error: 'Start "meet" endpoint in --enc-cuts did not intersect any prior cut.' };
        }
        pts[0] = lerpPt(pts[1]!, pts[0]!, hitU);
      }
      if (endMeet) {
        const prev = pts[pts.length - 2]!;
        const last = pts[pts.length - 1]!;
        const hitT = findFirstPriorHit(prev, last, priorSegments);
        if (hitT === null) {
          return { regions: [], error: 'End "meet" endpoint in --enc-cuts did not intersect any prior cut.' };
        }
        pts[pts.length - 1] = lerpPt(prev, last, hitT);
      }
    }

    const snappedPts = pts.map((p) => snapPoint(p, width, height, priorSegments));
    const cutSegments: Segment[] = [];
    for (let i = 0; i < snappedPts.length - 1; i++) {
      const clipped = clipSegmentToBox(snappedPts[i]!, snappedPts[i + 1]!, width, height);
      if (!clipped) continue;
      const a = snapPoint(clipped[0], width, height, priorSegments);
      const b = snapPoint(clipped[1], width, height, priorSegments);
      if (dist(a, b) > EPS) {
        cutSegments.push({ a, b, isBoundary: false });
      }
    }
    if (cutSegments.length === 0) {
      return { regions: [], error: 'A cut in --enc-cuts lies completely outside the container bounds.' };
    }
    priorSegments.push(...cutSegments);
  }

  // Build planar straight-line graph (4 outer edges + interior cut segments).
  const allSegments: Segment[] = [
    { a: { x: 0, y: 0 }, b: { x: width, y: 0 }, isBoundary: true },
    { a: { x: width, y: 0 }, b: { x: width, y: height }, isBoundary: true },
    { a: { x: width, y: height }, b: { x: 0, y: height }, isBoundary: true },
    { a: { x: 0, y: height }, b: { x: 0, y: 0 }, isBoundary: true },
    ...priorSegments,
  ];

  const vertices: Point2D[] = [];
  const vertexOf = (p: Point2D): number => {
    const cx = Math.max(0, Math.min(width, p.x));
    const cy = Math.max(0, Math.min(height, p.y));
    for (let i = 0; i < vertices.length; i++) {
      if (dist(vertices[i]!, { x: cx, y: cy }) <= VERTEX_EPS) return i;
    }
    vertices.push({ x: cx, y: cy });
    return vertices.length - 1;
  };

  const splitPoints: number[][] = allSegments.map((seg) => [vertexOf(seg.a), vertexOf(seg.b)]);
  for (let i = 0; i < allSegments.length; i++) {
    for (let j = i + 1; j < allSegments.length; j++) {
      const s1 = allSegments[i]!;
      const s2 = allSegments[j]!;
      const hit = intersectSegments(s1.a, s1.b, s2.a, s2.b, 1e-4);
      if (hit) {
        const vIdx = vertexOf(hit.point);
        splitPoints[i]!.push(vIdx);
        splitPoints[j]!.push(vIdx);
      }
    }
  }
  // Also split any segment when an existing vertex lies directly on its interior.
  for (let i = 0; i < allSegments.length; i++) {
    const seg = allSegments[i]!;
    const segLen = dist(seg.a, seg.b);
    if (segLen < EPS) continue;
    for (let v = 0; v < vertices.length; v++) {
      const pt = vertices[v]!;
      const proj = closestPointOnSegment(pt, seg.a, seg.b);
      if (dist(pt, proj) <= VERTEX_EPS) {
        splitPoints[i]!.push(v);
      }
    }
  }

  interface UndirectedEdge {
    u: number;
    v: number;
    isBoundary: boolean;
    alive: boolean;
  }
  const edgeMap = new Map<string, UndirectedEdge>();
  for (let i = 0; i < allSegments.length; i++) {
    const seg = allSegments[i]!;
    const dx = seg.b.x - seg.a.x;
    const dy = seg.b.y - seg.a.y;
    const lenSq = dx * dx + dy * dy;
    if (lenSq < 1e-9) continue;
    const uniq = [...new Set(splitPoints[i]!)];
    uniq.sort((u, v) => {
      const pu = vertices[u]!;
      const pv = vertices[v]!;
      const tu = ((pu.x - seg.a.x) * dx + (pu.y - seg.a.y) * dy) / lenSq;
      const tv = ((pv.x - seg.a.x) * dx + (pv.y - seg.a.y) * dy) / lenSq;
      return tu - tv;
    });
    for (let k = 0; k < uniq.length - 1; k++) {
      const u = uniq[k]!;
      const v = uniq[k + 1]!;
      if (u === v) continue;
      const key = u < v ? `${u}:${v}` : `${v}:${u}`;
      const onOuter = seg.isBoundary || isPointOnOuterEdge(vertices[u]!, vertices[v]!, width, height);
      const existing = edgeMap.get(key);
      if (existing) {
        existing.isBoundary = existing.isBoundary || onOuter;
      } else {
        edgeMap.set(key, { u: Math.min(u, v), v: Math.max(u, v), isBoundary: onOuter, alive: true });
      }
    }
  }

  const undirected = [...edgeMap.values()];
  // Prune any degree-1 dead-end filaments; any interior filament means a cut stopped mid-region.
  let prunedInterior = false;
  let changed = true;
  while (changed) {
    changed = false;
    const degree = new Array<number>(vertices.length).fill(0);
    for (const edge of undirected) {
      if (!edge.alive) continue;
      degree[edge.u]!++;
      degree[edge.v]!++;
    }
    for (const edge of undirected) {
      if (!edge.alive) continue;
      if (degree[edge.u]! < 2 || degree[edge.v]! < 2) {
        edge.alive = false;
        changed = true;
        if (!edge.isBoundary) prunedInterior = true;
      }
    }
  }
  if (prunedInterior) {
    return {
      regions: [],
      error: 'A cut in --enc-cuts ended inside a region without reaching the container edge or another cut (use "meet" to stop at a prior cut).',
    };
  }

  const activeEdges = undirected.filter((e) => e.alive);
  const halfEdges: DirectedEdge[] = [];
  const outgoing = new Map<number, number[]>();
  const addHalf = (from: number, to: number, isBoundary: boolean) => {
    const pf = vertices[from]!;
    const pt = vertices[to]!;
    const idx = halfEdges.length;
    halfEdges.push({ from, to, isBoundary, angle: Math.atan2(pt.y - pf.y, pt.x - pf.x) });
    const list = outgoing.get(from) ?? [];
    list.push(idx);
    outgoing.set(from, list);
  };
  for (const edge of activeEdges) {
    addHalf(edge.u, edge.v, edge.isBoundary);
    addHalf(edge.v, edge.u, edge.isBoundary);
  }
  for (const list of outgoing.values()) {
    list.sort((a, b) => halfEdges[a]!.angle - halfEdges[b]!.angle);
  }

  const visited = new Uint8Array(halfEdges.length);
  interface RawFace {
    cellPoints: Point2D[];
    edges: FaceEdge[];
    area: number;
    centroid: Point2D;
    box: ReturnType<typeof boundingBox>;
  }
  const rawFaces: RawFace[] = [];
  for (let h = 0; h < halfEdges.length; h++) {
    if (visited[h]) continue;
    const cycle: FaceEdge[] = [];
    let curr = h;
    let guard = 0;
    while (!visited[curr] && guard++ <= halfEdges.length) {
      visited[curr] = 1;
      const he = halfEdges[curr]!;
      cycle.push({ a: vertices[he.from]!, b: vertices[he.to]!, isBoundary: he.isBoundary });
      const twin = curr ^ 1;
      const out = outgoing.get(he.to)!;
      const twinPos = out.indexOf(twin);
      curr = out[(twinPos - 1 + out.length) % out.length]!;
    }
    if (curr !== h || cycle.length < 3) continue;
    const pts = cycle.map((e) => e.a);
    const a2 = signedArea2(pts);
    if (a2 > 1) {
      rawFaces.push({
        cellPoints: pts,
        edges: cycle,
        area: a2 / 2,
        centroid: polygonCentroid(pts),
        box: boundingBox(pts),
      });
    }
  }

  const totalArea = rawFaces.reduce((sum, f) => sum + f.area, 0);
  if (rawFaces.length < 2 || Math.abs(totalArea - width * height) > Math.max(4, width * height * 1e-3)) {
    return {
      regions: [],
      error: 'Cuts in --enc-cuts must partition the container into two or more connected regions without floating inner islands.',
    };
  }

  // Partition faces into reading rows (top-to-bottom), then order horizontally by LTR/RTL.
  const byCy = [...rawFaces].sort((a, b) => a.centroid.y - b.centroid.y || a.centroid.x - b.centroid.x);
  const rows: RawFace[][] = [];
  for (const face of byCy) {
    const currentRow = rows[rows.length - 1];
    if (!currentRow) {
      rows.push([face]);
      continue;
    }
    const belongsToRow = currentRow.every((member) => {
      const overlap = Math.min(face.box.maxY, member.box.maxY) - Math.max(face.box.minY, member.box.minY);
      const minH = Math.min(face.box.height, member.box.height);
      const deltaX = Math.abs(face.centroid.x - member.centroid.x) / width;
      const deltaY = Math.abs(face.centroid.y - member.centroid.y) / height;
      return minH > 0 && overlap >= 0.5 * minH && deltaX >= deltaY;
    });
    if (belongsToRow) currentRow.push(face);
    else rows.push([face]);
  }
  const orderedFaces = rows.flatMap((row) =>
    row.sort((a, b) => (direction === 'rtl' ? b.centroid.x - a.centroid.x : a.centroid.x - b.centroid.x)),
  );

  const regions: CutRegion[] = [];
  for (let idx = 0; idx < orderedFaces.length; idx++) {
    const face = orderedFaces[idx]!;
    const insetPts = insetFace(face.edges, safeGutterInline, safeGutterBlock, width, height);
    if (!insetPts) {
      return {
        regions: [],
        error: `Gutter (${safeGutterInline}px / ${safeGutterBlock}px) collapses region ${idx + 1} in --enc-cuts.`,
      };
    }
    const built = buildCutRegion(idx + 1, face.edges, insetPts);
    if (!built) {
      return {
        regions: [],
        error: `Gutter (${safeGutterInline}px / ${safeGutterBlock}px) leaves region ${idx + 1} narrower than 1px in --enc-cuts.`,
      };
    }
    regions.push(built);
  }

  return { regions, error: null };
}
