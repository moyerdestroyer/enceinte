import { resolveCssLength } from './cut-syntax.js';

const fmt = (n: number) => n.toFixed(2);

function parsePosition(tokens: readonly string[], width: number, height: number): { cx: number; cy: number } | null {
  if (tokens.length === 0) return { cx: width / 2, cy: height / 2 };
  const resolveAxis = (tok: string, ref: number, axis: 'x' | 'y'): number | null => {
    const lower = tok.toLowerCase();
    if (lower === 'center') return ref / 2;
    if (axis === 'x' && lower === 'left') return 0;
    if (axis === 'x' && lower === 'right') return ref;
    if (axis === 'y' && lower === 'top') return 0;
    if (axis === 'y' && lower === 'bottom') return ref;
    return resolveCssLength(tok, ref);
  };

  if (tokens.length === 1) {
    const t = tokens[0]!.toLowerCase();
    if (t === 'top' || t === 'bottom') {
      const cy = resolveAxis(t, height, 'y');
      return cy === null ? null : { cx: width / 2, cy };
    }
    const cx = resolveAxis(tokens[0]!, width, 'x');
    return cx === null ? null : { cx, cy: height / 2 };
  }
  if (tokens.length === 2) {
    let [t0, t1] = [tokens[0]!, tokens[1]!];
    if ((t0.toLowerCase() === 'top' || t0.toLowerCase() === 'bottom')
      && (t1.toLowerCase() === 'left' || t1.toLowerCase() === 'right' || t1.toLowerCase() === 'center')) {
      [t0, t1] = [t1, t0];
    }
    const cx = resolveAxis(t0, width, 'x');
    const cy = resolveAxis(t1, height, 'y');
    return cx === null || cy === null ? null : { cx, cy };
  }
  if (tokens.length === 3) {
    const isHKey = (k: string) => k === 'left' || k === 'right';
    const isVKey = (k: string) => k === 'top' || k === 'bottom';
    const t0 = tokens[0]!.toLowerCase();
    const t1 = tokens[1]!.toLowerCase();
    const t2 = tokens[2]!.toLowerCase();
    if (isHKey(t0) && (isVKey(t2) || t2 === 'center')) {
      const hVal = resolveCssLength(tokens[1]!, width);
      const cy = resolveAxis(tokens[2]!, height, 'y');
      if (hVal === null || cy === null) return null;
      return { cx: t0 === 'right' ? width - hVal : hVal, cy };
    }
    if (isVKey(t0) && (isHKey(t2) || t2 === 'center')) {
      const vVal = resolveCssLength(tokens[1]!, height);
      const cx = resolveAxis(tokens[2]!, width, 'x');
      if (vVal === null || cx === null) return null;
      return { cx, cy: t0 === 'bottom' ? height - vVal : vVal };
    }
    if ((isHKey(t0) || t0 === 'center') && isVKey(t1)) {
      const cx = resolveAxis(tokens[0]!, width, 'x');
      const vVal = resolveCssLength(tokens[2]!, height);
      if (cx === null || vVal === null) return null;
      return { cx, cy: t1 === 'bottom' ? height - vVal : vVal };
    }
    if ((isVKey(t0) || t0 === 'center') && isHKey(t1)) {
      const cy = resolveAxis(tokens[0]!, height, 'y');
      const hVal = resolveCssLength(tokens[2]!, width);
      if (cy === null || hVal === null) return null;
      return { cx: t1 === 'right' ? width - hVal : hVal, cy };
    }
    return null;
  }
  // 4-token edge offsets: e.g. `left 20px top 30px` or `top 30px left 20px`
  if (tokens.length === 4) {
    const k0 = tokens[0]!.toLowerCase();
    const k2 = tokens[2]!.toLowerCase();
    const horizFirst = (k0 === 'left' || k0 === 'right') && (k2 === 'top' || k2 === 'bottom');
    const vertFirst = (k0 === 'top' || k0 === 'bottom') && (k2 === 'left' || k2 === 'right');
    if (!horizFirst && !vertFirst) return null;
    const [hKey, hTok, vKey, vTok] = horizFirst
      ? [k0, tokens[1]!, k2, tokens[3]!]
      : [k2, tokens[3]!, k0, tokens[1]!];
    const hVal = resolveCssLength(hTok, width);
    const vVal = resolveCssLength(vTok, height);
    if (hVal === null || vVal === null) return null;
    const cx = hKey === 'right' ? width - hVal : hVal;
    const cy = vKey === 'bottom' ? height - vVal : vVal;
    return { cx, cy };
  }
  return null;
}

function tokenizeShapeArgs(body: string): string[] {
  const tokens: string[] = [];
  let depth = 0;
  let curr = '';
  for (let i = 0; i < body.length; i++) {
    const ch = body[i]!;
    if (ch === '(') {
      depth++;
      curr += ch;
    } else if (ch === ')') {
      depth = Math.max(0, depth - 1);
      curr += ch;
    } else if (depth === 0 && /\s/.test(ch)) {
      if (curr) {
        tokens.push(curr);
        curr = '';
      }
    } else if (depth === 0 && ch === '/') {
      if (curr) {
        tokens.push(curr);
        curr = '';
      }
      tokens.push('/');
    } else {
      curr += ch;
    }
  }
  if (curr) tokens.push(curr);
  return tokens;
}

function expandQuad(values: readonly number[]): [number, number, number, number] {
  if (values.length === 1) return [values[0]!, values[0]!, values[0]!, values[0]!];
  if (values.length === 2) return [values[0]!, values[1]!, values[0]!, values[1]!];
  if (values.length === 3) return [values[0]!, values[1]!, values[2]!, values[1]!];
  return [values[0]!, values[1]!, values[2]!, values[3]!];
}

function ellipseSvgPath(cx: number, cy: number, rx: number, ry: number): string | null {
  if (!(rx > 0) || !(ry > 0)) return null;
  return `M${fmt(cx - rx)},${fmt(cy)} A${fmt(rx)},${fmt(ry)} 0 1 1 ${fmt(cx + rx)},${fmt(cy)} A${fmt(rx)},${fmt(ry)} 0 1 1 ${fmt(cx - rx)},${fmt(cy)} Z`;
}

/**
 * Convert a CSS basic-shape `clip-path` (`polygon()`, `circle()`, `ellipse()`,
 * or `inset(... round ...)`) into a closed SVG `<path d="...">` in `0..width × 0..height`
 * panel border-box coordinates. Returns `null` for `none` or unsupported values.
 */
export function clipPathToSvgPath(clip: string, width: number, height: number): string | null {
  const trimmed = clip.trim();
  if (!trimmed || trimmed === 'none' || !(width > 0) || !(height > 0)) return null;

  const points = parseClipPolygonVertices(trimmed, width, height);
  if (points) return `M${points.map(({ x, y }) => `${fmt(x)},${fmt(y)}`).join(' L')} Z`;

  const circleMatch = /^circle\((.*)\)$/i.exec(trimmed);
  if (circleMatch) {
    const tokens = tokenizeShapeArgs(circleMatch[1]!);
    const atIdx = tokens.findIndex((t) => t.toLowerCase() === 'at');
    const radTokens = atIdx >= 0 ? tokens.slice(0, atIdx) : tokens;
    const posTokens = atIdx >= 0 ? tokens.slice(atIdx + 1) : [];
    if (radTokens.length > 1) return null;
    const pos = parsePosition(posTokens, width, height);
    if (!pos) return null;
    const { cx, cy } = pos;
    const rawR = radTokens[0]?.toLowerCase() ?? 'closest-side';
    let r: number | null;
    if (rawR === 'closest-side') {
      r = Math.min(cx, width - cx, cy, height - cy);
    } else if (rawR === 'farthest-side') {
      r = Math.max(cx, width - cx, cy, height - cy);
    } else {
      // CSS Shapes §6.1: circle() percentage radius resolves against hypot(w, h) / sqrt(2).
      const refDiag = Math.hypot(width, height) / Math.SQRT2;
      r = resolveCssLength(radTokens[0]!, refDiag);
    }
    if (r === null || !(r > 0)) return null;
    return ellipseSvgPath(cx, cy, r, r);
  }

  const ellipseMatch = /^ellipse\((.*)\)$/i.exec(trimmed);
  if (ellipseMatch) {
    const tokens = tokenizeShapeArgs(ellipseMatch[1]!);
    const atIdx = tokens.findIndex((t) => t.toLowerCase() === 'at');
    const radTokens = atIdx >= 0 ? tokens.slice(0, atIdx) : tokens;
    const posTokens = atIdx >= 0 ? tokens.slice(atIdx + 1) : [];
    if (radTokens.length !== 0 && radTokens.length !== 2) return null;
    const pos = parsePosition(posTokens, width, height);
    if (!pos) return null;
    const { cx, cy } = pos;
    const resolveAxisRadius = (raw: string | undefined, center: number, span: number): number | null => {
      const lower = raw?.toLowerCase() ?? 'closest-side';
      if (lower === 'closest-side') return Math.min(center, span - center);
      if (lower === 'farthest-side') return Math.max(center, span - center);
      return resolveCssLength(raw!, span);
    };
    const rx = resolveAxisRadius(radTokens[0], cx, width);
    const ry = resolveAxisRadius(radTokens[1], cy, height);
    if (rx === null || ry === null || !(rx > 0) || !(ry > 0)) return null;
    return ellipseSvgPath(cx, cy, rx, ry);
  }

  const insetMatch = /^inset\((.+)\)$/i.exec(trimmed);
  if (insetMatch) {
    const tokens = tokenizeShapeArgs(insetMatch[1]!);
    const roundIdx = tokens.findIndex((t) => t.toLowerCase() === 'round');
    const offsetTokens = roundIdx >= 0 ? tokens.slice(0, roundIdx) : tokens;
    const radiusTokens = roundIdx >= 0 ? tokens.slice(roundIdx + 1) : [];
    if (offsetTokens.length < 1 || offsetTokens.length > 4) return null;

    // Resolve 1..4 inset offsets (top/bottom against height, right/left against width).
    const rawQuad = offsetTokens.length === 1
      ? [offsetTokens[0]!, offsetTokens[0]!, offsetTokens[0]!, offsetTokens[0]!]
      : offsetTokens.length === 2
        ? [offsetTokens[0]!, offsetTokens[1]!, offsetTokens[0]!, offsetTokens[1]!]
        : offsetTokens.length === 3
          ? [offsetTokens[0]!, offsetTokens[1]!, offsetTokens[2]!, offsetTokens[1]!]
          : [offsetTokens[0]!, offsetTokens[1]!, offsetTokens[2]!, offsetTokens[3]!];

    const top = resolveCssLength(rawQuad[0]!, height);
    const right = resolveCssLength(rawQuad[1]!, width);
    const bottom = resolveCssLength(rawQuad[2]!, height);
    const left = resolveCssLength(rawQuad[3]!, width);
    if (top === null || right === null || bottom === null || left === null) return null;

    const x0 = left;
    const y0 = top;
    const x1 = width - right;
    const y1 = height - bottom;
    const w = x1 - x0;
    const h = y1 - y0;
    if (!(w > 0) || !(h > 0)) return null;

    let rxQuad: [number, number, number, number] = [0, 0, 0, 0];
    let ryQuad: [number, number, number, number] = [0, 0, 0, 0];

    if (radiusTokens.length > 0) {
      const slashIdx = radiusTokens.indexOf('/');
      const rxRaw = slashIdx >= 0 ? radiusTokens.slice(0, slashIdx) : radiusTokens;
      const ryRaw = slashIdx >= 0 ? radiusTokens.slice(slashIdx + 1) : rxRaw;
      if (rxRaw.length < 1 || rxRaw.length > 4 || ryRaw.length < 1 || ryRaw.length > 4) return null;
      const rxParsed = rxRaw.map((t) => resolveCssLength(t, w));
      const ryParsed = ryRaw.map((t) => resolveCssLength(t, h));
      if (rxParsed.some((v) => v === null || v < 0) || ryParsed.some((v) => v === null || v < 0)) return null;
      rxQuad = expandQuad(rxParsed as number[]);
      ryQuad = expandQuad(ryParsed as number[]);
    }

    // CSS Backgrounds & Borders §4.5 corner overlap clamping
    const scaleFactors = [
      rxQuad[0] + rxQuad[1] > 0 ? w / (rxQuad[0] + rxQuad[1]) : 1,
      rxQuad[3] + rxQuad[2] > 0 ? w / (rxQuad[3] + rxQuad[2]) : 1,
      ryQuad[0] + ryQuad[3] > 0 ? h / (ryQuad[0] + ryQuad[3]) : 1,
      ryQuad[1] + ryQuad[2] > 0 ? h / (ryQuad[1] + ryQuad[2]) : 1,
    ];
    const f = Math.min(1, ...scaleFactors);
    const [rxTL, rxTR, rxBR, rxBL] = rxQuad.map((v) => v * f) as [number, number, number, number];
    const [ryTL, ryTR, ryBR, ryBL] = ryQuad.map((v) => v * f) as [number, number, number, number];

    const segs: string[] = [`M${fmt(x0 + rxTL)},${fmt(y0)}`];
    segs.push(`L${fmt(x1 - rxTR)},${fmt(y0)}`);
    if (rxTR > 0 && ryTR > 0) segs.push(`A${fmt(rxTR)},${fmt(ryTR)} 0 0 1 ${fmt(x1)},${fmt(y0 + ryTR)}`);
    else segs.push(`L${fmt(x1)},${fmt(y0)}`);

    segs.push(`L${fmt(x1)},${fmt(y1 - ryBR)}`);
    if (rxBR > 0 && ryBR > 0) segs.push(`A${fmt(rxBR)},${fmt(ryBR)} 0 0 1 ${fmt(x1 - rxBR)},${fmt(y1)}`);
    else segs.push(`L${fmt(x1)},${fmt(y1)}`);

    segs.push(`L${fmt(x0 + rxBL)},${fmt(y1)}`);
    if (rxBL > 0 && ryBL > 0) segs.push(`A${fmt(rxBL)},${fmt(ryBL)} 0 0 1 ${fmt(x0)},${fmt(y1 - ryBL)}`);
    else segs.push(`L${fmt(x0)},${fmt(y1)}`);

    segs.push(`L${fmt(x0)},${fmt(y0 + ryTL)}`);
    if (rxTL > 0 && ryTL > 0) segs.push(`A${fmt(rxTL)},${fmt(ryTL)} 0 0 1 ${fmt(x0 + rxTL)},${fmt(y0)}`);
    else segs.push(`L${fmt(x0)},${fmt(y0)}`);

    segs.push('Z');
    return segs.join(' ');
  }

  return null;
}

export function parseClipPolygonVertices(clip: string, width: number, height: number) {
  const match = /^polygon\((.+)\)$/i.exec(clip.trim());
  if (!match) return null;
  const pairs = match[1]!.replace(/^(?:nonzero|evenodd)\s*,/i, '').split(',');
  if (pairs.length < 3) return null;
  const points = [];
  for (const pair of pairs) {
    const tokens = tokenizeShapeArgs(pair);
    if (tokens.length !== 2) return null;
    const x = resolveCssLength(tokens[0]!, width);
    const y = resolveCssLength(tokens[1]!, height);
    if (x === null || y === null) return null;
    points.push({ x, y });
  }
  return points;
}
