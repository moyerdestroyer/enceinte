export interface ZoomTargetSpec {
  id?: string;
  x: number;
  y: number;
  radius?: number;
}

export interface ZoomPoint {
  x: number;
  y: number;
}

export interface ZoomBox {
  x: number;
  y: number;
  width: number;
  height: number;
  isCircular?: boolean;
  rotate?: number;
  /** Optional custom silhouette vertices (e.g. polygon clip) in the same coordinate space as x/y. */
  vertices?: readonly ZoomPoint[];
}

export interface ZoomGeometry {
  start1: ZoomPoint;
  end1: ZoomPoint;
  start2: ZoomPoint;
  end2: ZoomPoint;
  conePath: string;
  targetCircle?: { cx: number; cy: number; r: number };
}

const fmt = (n: number): string => String(Math.round(n * 100) / 100);

/**
 * Parse data-enc-callout:
 *   "x,y"
 *   "x,y,r"
 *   "panelId:x,y"
 *   "panelId:x,y,r"
 */
export function parseZoomTarget(raw: string | null | undefined): ZoomTargetSpec | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let id: string | undefined;
  let coords = trimmed;
  const colon = trimmed.indexOf(':');
  if (colon > 0) {
    id = trimmed.slice(0, colon).trim();
    coords = trimmed.slice(colon + 1).trim();
    if (!id) return null;
  }

  const rawParts = coords.split(',').map((part) => part.trim());
  if (rawParts.length < 2 || rawParts.length > 3) return null;
  if (rawParts.some((part) => !/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(part))) return null;
  const parts = rawParts.map(Number);
  const x = parts[0];
  const y = parts[1];
  const radius = parts[2];
  if (x === undefined || y === undefined || !Number.isFinite(x) || !Number.isFinite(y)) return null;
  if (radius !== undefined && (!Number.isFinite(radius) || radius < 0)) return null;

  return {
    ...(id ? { id } : {}),
    x,
    y,
    ...(radius !== undefined && radius > 0 ? { radius } : {}),
  };
}

function normalizeAngle(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Compute silhouette leader lines and cone polygon from a target point (with
 * optional focus reticle radius) to an inset panel's bounding box.
 */
export function computeZoomGeometry(
  target: { x: number; y: number; radius?: number },
  inset: ZoomBox,
): ZoomGeometry | null {
  if (inset.width <= 0 || inset.height <= 0) return null;
  const cx = inset.x + inset.width / 2;
  const cy = inset.y + inset.height / 2;
  const dx = cx - target.x;
  const dy = cy - target.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 1) return null;

  let end1: ZoomPoint;
  let end2: ZoomPoint;

  if (inset.isCircular) {
    const rx = inset.width / 2;
    const ry = inset.height / 2;
    const baseAngle = Math.atan2(dy, dx);
    const perp = baseAngle + Math.PI / 2;
    const rot = ((inset.rotate ?? 0) * Math.PI) / 180;
    const cosR = Math.cos(rot);
    const sinR = Math.sin(rot);
    const rotPt = (lx: number, ly: number): ZoomPoint => ({
      x: cx + lx * cosR - ly * sinR,
      y: cy + lx * sinR + ly * cosR,
    });
    const localAngle = perp - rot;
    // Perpendicular diameter endpoints on the (optionally rotated) ellipse give clean tangents.
    end1 = rotPt(Math.cos(localAngle) * rx, Math.sin(localAngle) * ry);
    end2 = rotPt(-Math.cos(localAngle) * rx, -Math.sin(localAngle) * ry);
  } else {
    const rot = ((inset.rotate ?? 0) * Math.PI) / 180;
    const rotatePoint = (px: number, py: number): ZoomPoint => {
      if (rot === 0) return { x: px, y: py };
      const ox = px - cx;
      const oy = py - cy;
      return {
        x: cx + ox * Math.cos(rot) - oy * Math.sin(rot),
        y: cy + ox * Math.sin(rot) + oy * Math.cos(rot),
      };
    };
    const basePts: readonly ZoomPoint[] = inset.vertices && inset.vertices.length >= 3
      ? inset.vertices
      : [
          { x: inset.x, y: inset.y },
          { x: inset.x + inset.width, y: inset.y },
          { x: inset.x + inset.width, y: inset.y + inset.height },
          { x: inset.x, y: inset.y + inset.height },
        ];
    const corners = basePts.map((pt) => rotatePoint(pt.x, pt.y));
    const centerAngle = Math.atan2(dy, dx);
    let minCorner: ZoomPoint = corners[0]!;
    let maxCorner: ZoomPoint = corners[0]!;
    let minDiff = Infinity;
    let maxDiff = -Infinity;
    for (const corner of corners) {
      const diff = normalizeAngle(Math.atan2(corner.y - target.y, corner.x - target.x) - centerAngle);
      if (diff < minDiff) {
        minDiff = diff;
        minCorner = corner;
      }
      if (diff > maxDiff) {
        maxDiff = diff;
        maxCorner = corner;
      }
    }
    end1 = minCorner;
    end2 = maxCorner;
  }

  const r = target.radius && target.radius > 0 ? target.radius : 0;
  const pointOnReticle = (end: ZoomPoint): ZoomPoint => {
    if (r <= 0) return { x: target.x, y: target.y };
    const angle = Math.atan2(end.y - target.y, end.x - target.x);
    return {
      x: target.x + Math.cos(angle) * r,
      y: target.y + Math.sin(angle) * r,
    };
  };

  const start1 = pointOnReticle(end1);
  const start2 = pointOnReticle(end2);
  const conePath = `M ${fmt(start1.x)} ${fmt(start1.y)} L ${fmt(end1.x)} ${fmt(end1.y)} L ${fmt(end2.x)} ${fmt(end2.y)} L ${fmt(start2.x)} ${fmt(start2.y)} Z`;

  return {
    start1,
    end1,
    start2,
    end2,
    conePath,
    ...(r > 0 ? { targetCircle: { cx: target.x, cy: target.y, r } } : {}),
  };
}
