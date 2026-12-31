import {
  attachTailsToContour,
  buildShapeContour,
  closestOnContour,
  extractContourRange,
  lateralArcSpan,
  locateArcLength,
  pointInContour,
  sampleContour,
  translateContour,
} from './tails.js';
import type { ContourSegment, ResolvedTailStyle, SampledContour, TailPoint, TailTarget } from './tails.js';
import type { BalloonShape } from './shapes.js';

export interface CompoundMember {
  /** Offset of this balloon's border-box top-left relative to the group anchor's border-box. */
  x: number;
  y: number;
  width: number;
  height: number;
  shape: BalloonShape;
  stroke: number;
  radius: number;
}

export interface CompoundOptions {
  stroke: number;
  bridgeWidth?: number;
  tails?: readonly TailTarget[];
  tailStyle?: ResolvedTailStyle;
  tailWidth?: number;
  tailCurve?: number;
  tailLength?: number | undefined;
}

export interface CompoundGeometry {
  path: string;
  renderedTails: number;
  rejectedTailIndices: number[];
  tailTips: TailPoint[];
  /** Indices of members that could not be merged (e.g. completely contained inside another). */
  rejectedMemberIndices: number[];
  /**
   * Indices of members whose outline could not be fused into the shared path. Unlike a
   * contained member (whose text still sits inside another balloon's fill), these need
   * their own outline so their background does not disappear.
   */
  unfusedMemberIndices: number[];
}

const EPS = 1e-6;
const SNAP = 200; // 0.005px quantization for exact shared intersection endpoints.
const pointKey = (x: number, y: number) => `${Math.round(x * SNAP)},${Math.round(y * SNAP)}`;

function segmentIntersection(
  a0: TailPoint, a1: TailPoint, b0: TailPoint, b1: TailPoint,
): { t: number; u: number } | null {
  const rx = a1.x - a0.x;
  const ry = a1.y - a0.y;
  const sx = b1.x - b0.x;
  const sy = b1.y - b0.y;
  const denom = rx * sy - ry * sx;
  if (Math.abs(denom) < 1e-9) return null;
  const qpx = b0.x - a0.x;
  const qpy = b0.y - a0.y;
  const t = (qpx * sy - qpy * sx) / denom;
  const u = (qpx * ry - qpy * rx) / denom;
  if (t >= -EPS && t <= 1 + EPS && u >= -EPS && u <= 1 + EPS) {
    return { t: Math.min(1, Math.max(0, t)), u: Math.min(1, Math.max(0, u)) };
  }
  return null;
}

function polygonsOverlap(a: readonly TailPoint[], b: readonly TailPoint[]): { intersects: boolean; aInB: boolean; bInA: boolean } {
  let intersects = false;
  for (let i = 0; i < a.length && !intersects; i++) {
    const a0 = a[i]!;
    const a1 = a[(i + 1) % a.length]!;
    for (let j = 0; j < b.length; j++) {
      if (segmentIntersection(a0, a1, b[j]!, b[(j + 1) % b.length]!)) {
        intersects = true;
        break;
      }
    }
  }
  const aInB = a.every((p) => pointInContour(b, p.x, p.y));
  const bInA = b.every((p) => pointInContour(a, p.x, p.y));
  return { intersects, aInB, bInA };
}

function wrapAngle(angle: number): number {
  let a = angle;
  while (a <= -Math.PI) a += Math.PI * 2;
  while (a > Math.PI) a -= Math.PI * 2;
  return a;
}

function contourToPolygon(segments: readonly ContourSegment[], curveSteps = 28): TailPoint[] {
  const sampled = sampleContour(segments, curveSteps);
  return sampled.samples.map(({ x, y }) => ({ x, y }));
}

function polygonToContour(points: readonly TailPoint[]): ContourSegment[] {
  const segments: ContourSegment[] = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[i]!;
    const b = points[(i + 1) % points.length]!;
    if (Math.hypot(b.x - a.x, b.y - a.y) > 1e-4) {
      segments.push({ kind: 'line', x0: a.x, y0: a.y, x1: b.x, y1: b.y });
    }
  }
  return segments;
}

function pointOnSegment(p: TailPoint, a: TailPoint, b: TailPoint, tol = 1e-3): number | null {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-12) return null;
  const cross = Math.abs((p.x - a.x) * dy - (p.y - a.y) * dx) / Math.sqrt(lenSq);
  if (cross > tol) return null;
  const t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq;
  return t >= -tol && t <= 1 + tol ? t : null;
}

/**
 * Exact outer clockwise union boundary of 2+ mutually overlapping clockwise
 * simple polygons. Returns null if no outer boundary can be traced.
 */
export function unionPolygons(polygons: readonly (readonly TailPoint[])[]): TailPoint[] | null {
  interface Edge {
    fromKey: string;
    toKey: string;
    x0: number;
    y0: number;
    x1: number;
    y1: number;
    angle: number;
    used: boolean;
  }

  const edges: Edge[] = [];
  for (let pIdx = 0; pIdx < polygons.length; pIdx++) {
    const poly = polygons[pIdx]!;
    for (let i = 0; i < poly.length; i++) {
      const p0 = poly[i]!;
      const p1 = poly[(i + 1) % poly.length]!;
      const cuts: number[] = [0, 1];
      for (let otherIdx = 0; otherIdx < polygons.length; otherIdx++) {
        if (otherIdx === pIdx) continue;
        const other = polygons[otherIdx]!;
        for (let j = 0; j < other.length; j++) {
          const q0 = other[j]!;
          const q1 = other[(j + 1) % other.length]!;
          const hit = segmentIntersection(p0, p1, q0, q1);
          if (hit) {
            if (hit.t > 1e-5 && hit.t < 1 - 1e-5) cuts.push(hit.t);
          } else {
            // Split collinear overlapping edges at the other segment's endpoints.
            const t0 = pointOnSegment(q0, p0, p1);
            if (t0 !== null && t0 > 1e-5 && t0 < 1 - 1e-5) cuts.push(t0);
            const t1 = pointOnSegment(q1, p0, p1);
            if (t1 !== null && t1 > 1e-5 && t1 < 1 - 1e-5) cuts.push(t1);
          }
        }
      }
      cuts.sort((a, b) => a - b);
      for (let k = 0; k < cuts.length - 1; k++) {
        const t0 = cuts[k]!;
        const t1 = cuts[k + 1]!;
        if (t1 - t0 < 1e-5) continue;
        const x0 = p0.x + (p1.x - p0.x) * t0;
        const y0 = p0.y + (p1.y - p0.y) * t0;
        const x1 = p0.x + (p1.x - p0.x) * t1;
        const y1 = p0.y + (p1.y - p0.y) * t1;
        if (Math.hypot(x1 - x0, y1 - y0) < 1e-3) continue;
        const mx = (x0 + x1) / 2;
        const my = (y0 + y1) / 2;
        const edx = x1 - x0;
        const edy = y1 - y0;
        let insideOther = false;
        for (let otherIdx = 0; otherIdx < polygons.length; otherIdx++) {
          if (otherIdx === pIdx) continue;
          const other = polygons[otherIdx]!;
          let onOtherEdge = false;
          for (let j = 0; j < other.length; j++) {
            const q0 = other[j]!;
            const q1 = other[(j + 1) % other.length]!;
            if (pointOnSegment({ x: mx, y: my }, q0, q1) !== null) {
              onOtherEdge = true;
              const dot = edx * (q1.x - q0.x) + edy * (q1.y - q0.y);
              // Opposite-direction shared edges are interior; same-direction shared outer edges
              // are kept once (by the lower-index polygon).
              if (dot < 0 || otherIdx < pIdx) insideOther = true;
              break;
            }
          }
          if (insideOther) break;
          if (!onOtherEdge && pointInContour(other, mx, my)) {
            insideOther = true;
            break;
          }
        }
        if (insideOther) continue;
        const fromKey = pointKey(x0, y0);
        const toKey = pointKey(x1, y1);
        if (fromKey === toKey) continue;
        edges.push({ fromKey, toKey, x0, y0, x1, y1, angle: Math.atan2(y1 - y0, x1 - x0), used: false });
      }
    }
  }
  if (!edges.length) return null;

  const outgoing = new Map<string, Edge[]>();
  for (const edge of edges) {
    const list = outgoing.get(edge.fromKey) ?? [];
    list.push(edge);
    outgoing.set(edge.fromKey, list);
  }

  // Start at the topmost vertex (minimum y, tie-break minimum x), guaranteed on the outer face.
  let startEdge: Edge | null = null;
  for (const edge of edges) {
    if (!startEdge
      || edge.y0 < startEdge.y0 - 1e-3
      || (Math.abs(edge.y0 - startEdge.y0) <= 1e-3 && edge.x0 < startEdge.x0 - 1e-3)
      || (Math.abs(edge.y0 - startEdge.y0) <= 1e-3 && Math.abs(edge.x0 - startEdge.x0) <= 1e-3 && edge.angle < startEdge.angle)) {
      startEdge = edge;
    }
  }
  if (!startEdge) return null;

  const result: TailPoint[] = [];
  let current: Edge = startEdge;
  const startKey = startEdge.fromKey;
  let guard = edges.length + 4;
  while (guard-- > 0) {
    current.used = true;
    result.push({ x: current.x0, y: current.y0 });
    if (current.toKey === startKey) return result.length >= 3 ? result : null;
    const candidates = (outgoing.get(current.toKey) ?? []).filter((edge) => !edge.used);
    if (!candidates.length) return null;
    // Pick the sharpest left turn in y-down SVG coordinates to hug the outer clockwise boundary.
    let next = candidates[0]!;
    let bestTurn = wrapAngle(next.angle - current.angle);
    for (let i = 1; i < candidates.length; i++) {
      const candidate = candidates[i]!;
      const turn = wrapAngle(candidate.angle - current.angle);
      if (turn < bestTurn) {
        bestTurn = turn;
        next = candidate;
      }
    }
    current = next;
  }
  return null;
}

function quadToCubic(p0: TailPoint, ctrl: TailPoint, p1: TailPoint): ContourSegment {
  return {
    kind: 'cubic',
    x0: p0.x,
    y0: p0.y,
    cx1: p0.x + (2 / 3) * (ctrl.x - p0.x),
    cy1: p0.y + (2 / 3) * (ctrl.y - p0.y),
    cx2: p1.x + (2 / 3) * (ctrl.x - p1.x),
    cy2: p1.y + (2 / 3) * (ctrl.y - p1.y),
    x1: p1.x,
    y1: p1.y,
  };
}

function closestPairBetweenContours(a: SampledContour, b: SampledContour) {
  let bestDist = Infinity;
  let bestA = { s: 0, x: a.samples[0]!.x, y: a.samples[0]!.y };
  let bestB = { s: 0, x: b.samples[0]!.x, y: b.samples[0]!.y };
  for (const sample of a.samples) {
    const hit = closestOnContour(b, sample.x, sample.y);
    if (hit.distance < bestDist) {
      bestDist = hit.distance;
      bestA = { s: sample.s, x: sample.x, y: sample.y };
      bestB = { s: hit.s, x: hit.x, y: hit.y };
    }
  }
  // Refine on contour A against bestB for exact symmetry.
  const refinedA = closestOnContour(a, bestB.x, bestB.y);
  if (refinedA.distance <= bestDist) {
    bestDist = refinedA.distance;
    bestA = { s: refinedA.s, x: refinedA.x, y: refinedA.y };
  }
  return { a: bestA, b: bestB, distance: bestDist };
}

function pinchedControl(p0: TailPoint, p1: TailPoint, mid: TailPoint, pinch: number): TailPoint {
  const mx = (p0.x + p1.x) / 2;
  const my = (p0.y + p1.y) / 2;
  const dx = mid.x - mx;
  const dy = mid.y - my;
  const d = Math.hypot(dx, dy);
  if (d < 1e-4 || pinch <= 0) return { x: mx, y: my };
  const shift = Math.min(pinch, d * 0.42);
  return { x: mx + (dx / d) * shift, y: my + (dy / d) * shift };
}

/**
 * Connect two disjoint closed clockwise contours with a seamless concave
 * comic bridge/neck, returning one single closed clockwise ContourSegment[].
 */
export function bridgeTwoContours(
  contourA: readonly ContourSegment[],
  contourB: readonly ContourSegment[],
  bridgeWidth: number,
): ContourSegment[] {
  const sampledA = sampleContour(contourA);
  const sampledB = sampleContour(contourB);
  const pair = closestPairBetweenContours(sampledA, sampledB);
  const maxHalf = Math.min(
    sampledA.perimeter * 0.1,
    sampledB.perimeter * 0.1,
    Math.max(6, bridgeWidth / 2),
  );
  const halfA1 = lateralArcSpan(sampledA, pair.a.s, pair.a, pair.b, maxHalf, -1);
  const halfA2 = lateralArcSpan(sampledA, pair.a.s, pair.a, pair.b, maxHalf, 1);
  const halfB1 = lateralArcSpan(sampledB, pair.b.s, pair.b, pair.a, maxHalf, -1);
  const halfB2 = lateralArcSpan(sampledB, pair.b.s, pair.b, pair.a, maxHalf, 1);

  const sAStart = pair.a.s - halfA1;
  const sAEnd = pair.a.s + halfA2;
  const sBStart = pair.b.s - halfB1;
  const sBEnd = pair.b.s + halfB2;

  const a1 = locateArcLength(sampledA, sAStart).point;
  const a2 = locateArcLength(sampledA, sAEnd).point;
  const b1 = locateArcLength(sampledB, sBStart).point;
  const b2 = locateArcLength(sampledB, sBEnd).point;

  const mid: TailPoint = { x: (pair.a.x + pair.b.x) / 2, y: (pair.a.y + pair.b.y) / 2 };
  const pinch = Math.min(pair.distance * 0.24, maxHalf * 0.45);
  const neck1 = quadToCubic(a1, pinchedControl(a1, b2, mid, pinch), b2);
  const neck2 = quadToCubic(b1, pinchedControl(b1, a2, mid, pinch), a2);

  // Walk A from a2 -> a1, cross neck1 to b2, walk B from b2 -> b1, cross neck2 back to a2.
  const bodyA = extractContourRange(sampledA, sAEnd, sAStart + sampledA.perimeter);
  const bodyB = extractContourRange(sampledB, sBEnd, sBStart + sampledB.perimeter);
  return [...bodyA, neck1, ...bodyB, neck2];
}

/**
 * Combine 2+ connected balloons (overlapping or separated) plus optional tails
 * into a single unified SVG outline with zero interior seams.
 */
export function compoundBalloonGeometry(
  members: readonly CompoundMember[],
  {
    stroke,
    bridgeWidth = 24,
    tails = [],
    tailStyle = 'straight',
    tailWidth = 26,
    tailCurve = 0.22,
    tailLength,
  }: CompoundOptions,
): CompoundGeometry {
  const contours = members.map((member) => {
    const inset = Math.min(member.stroke / 2 + 0.5, member.width / 8, member.height / 8);
    return translateContour(buildShapeContour(member.shape, member.width, member.height, inset, member.radius), member.x, member.y);
  });
  const polygons = contours.map((contour) => contourToPolygon(contour));

  // Detect any member completely swallowed inside another (degenerate overlap).
  const rejectedMemberIndices: number[] = [];
  const unfusedMemberIndices: number[] = [];
  const activeIndices: number[] = [];
  for (let i = 0; i < members.length; i++) {
    let contained = false;
    for (let j = 0; j < members.length; j++) {
      if (i === j) continue;
      const overlap = polygonsOverlap(polygons[i]!, polygons[j]!);
      if (overlap.aInB && !overlap.intersects) {
        contained = true;
        break;
      }
    }
    if (contained) rejectedMemberIndices.push(i);
    else activeIndices.push(i);
  }
  if (!activeIndices.length) activeIndices.push(0);

  // Cluster mutually overlapping active members via union-find.
  const parent = new Map<number, number>(activeIndices.map((idx) => [idx, idx]));
  const find = (idx: number): number => {
    let cur = idx;
    while (parent.get(cur) !== cur) cur = parent.get(cur)!;
    return cur;
  };
  for (let a = 0; a < activeIndices.length; a++) {
    for (let b = a + 1; b < activeIndices.length; b++) {
      const ia = activeIndices[a]!;
      const ib = activeIndices[b]!;
      const overlap = polygonsOverlap(polygons[ia]!, polygons[ib]!);
      if (overlap.intersects || overlap.aInB || overlap.bInA) {
        parent.set(find(ia), find(ib));
      }
    }
  }

  const clusters = new Map<number, number[]>();
  for (const idx of activeIndices) {
    const root = find(idx);
    const list = clusters.get(root) ?? [];
    list.push(idx);
    clusters.set(root, list);
  }

  const clusterContours: ContourSegment[][] = [];
  for (const group of clusters.values()) {
    if (group.length === 1) {
      clusterContours.push(contours[group[0]!]!);
    } else {
      const fused = unionPolygons(group.map((idx) => polygons[idx]!));
      if (fused) {
        clusterContours.push(polygonToContour(fused));
      } else {
        // Fallback: keep anchor member and mark extras rejected rather than producing invalid SVG.
        clusterContours.push(contours[group[0]!]!);
        for (let i = 1; i < group.length; i++) {
          rejectedMemberIndices.push(group[i]!);
          unfusedMemberIndices.push(group[i]!);
        }
      }
    }
  }

  // Connect remaining disjoint clusters via minimum-distance spanning bridges.
  let unified = clusterContours[0]!;
  const remaining = clusterContours.slice(1);
  while (remaining.length > 0) {
    const unifiedSampled = sampleContour(unified);
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const d = closestPairBetweenContours(unifiedSampled, sampleContour(remaining[i]!)).distance;
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    const [next] = remaining.splice(bestIdx, 1);
    unified = bridgeTwoContours(unified, next!, bridgeWidth);
  }

  // Compute group bounds for tail curve center & base clamping.
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const member of members) {
    minX = Math.min(minX, member.x);
    minY = Math.min(minY, member.y);
    maxX = Math.max(maxX, member.x + member.width);
    maxY = Math.max(maxY, member.y + member.height);
  }
  const attached = attachTailsToContour(unified, {
    width: Math.max(1, maxX - minX),
    height: Math.max(1, maxY - minY),
    stroke,
    style: tailStyle,
    tailWidth,
    tailCurve,
    tailLength,
    targets: tails,
    center: { x: (minX + maxX) / 2, y: (minY + maxY) / 2 },
  });
  return {
    path: attached.path,
    renderedTails: attached.renderedCount,
    rejectedTailIndices: attached.rejectedIndices,
    tailTips: attached.tips,
    rejectedMemberIndices,
    unfusedMemberIndices,
  };
}
