interface ParsedCutPoint {
  readonly rawX: string;
  readonly rawY: string;
  readonly meet: boolean;
}

export function splitTopLevel(input: string, delimiter: string): string[] | null {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i]!;
    if (ch === '(') depth++;
    else if (ch === ')') {
      depth--;
      if (depth < 0) return null;
    } else if (depth === 0 && ch === delimiter) {
      parts.push(input.slice(start, i));
      start = i + 1;
    }
  }
  if (depth !== 0) return null;
  parts.push(input.slice(start));
  return parts;
}

export function tokenizeTopLevelWhitespace(input: string): string[] | null {
  const tokens: string[] = [];
  let depth = 0;
  let current = '';
  for (let i = 0; i < input.length; i++) {
    const ch = input[i]!;
    if (ch === '(') {
      depth++;
      current += ch;
    } else if (ch === ')') {
      depth--;
      if (depth < 0) return null;
      current += ch;
    } else if (depth === 0 && /\s/.test(ch)) {
      if (current) {
        tokens.push(current);
        current = '';
      }
    } else {
      current += ch;
    }
  }
  if (depth !== 0) return null;
  if (current) tokens.push(current);
  return tokens;
}

/**
 * Resolve a CSS coordinate token (`<px>`, `<%>`, `0`, or `calc(...)` over them)
 * against `ref` (width for X, height for Y) in design pixels.
 */
export function resolveCssLength(raw: string, ref: number): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const direct = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(px|%)?$/i.exec(trimmed);
  if (direct) {
    const num = Number.parseFloat(direct[1]!);
    if (!Number.isFinite(num)) return null;
    const unit = direct[2]?.toLowerCase();
    if (unit === 'px') return num;
    if (unit === '%') return (num / 100) * ref;
    return num === 0 ? 0 : null;
  }

  if (!/^calc\(/i.test(trimmed) || !trimmed.endsWith(')')) return null;

  // Tokenize arithmetic inside calc(...)
  const expr = trimmed.slice(5, -1);
  const tokens: string[] = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i]!;
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if ('+-*/()'.includes(ch)) {
      tokens.push(ch);
      i++;
      continue;
    }
    if (/^calc\(/i.test(expr.slice(i))) {
      tokens.push('(');
      i += 5;
      continue;
    }
    const numMatch = /^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?(?:[a-z%]+)?/i.exec(expr.slice(i));
    if (!numMatch) return null;
    tokens.push(numMatch[0]);
    i += numMatch[0].length;
  }

  let pos = 0;
  type Val = { v: number; kind: 'len' | 'num' | 'zero' };

  const parseExpr = (): Val | null => {
    let left = parseTerm();
    if (!left) return null;
    while (pos < tokens.length && (tokens[pos] === '+' || tokens[pos] === '-')) {
      const op = tokens[pos++]!;
      const right = parseTerm();
      if (!right) return null;
      // Addition/subtraction requires compatible types (lengths or zero, or both numbers)
      const leftIsNum = left.kind === 'num';
      const rightIsNum = right.kind === 'num';
      if (leftIsNum !== rightIsNum && left.kind !== 'zero' && right.kind !== 'zero') return null;
      const kind: Val['kind'] = left.kind === 'len' || right.kind === 'len'
        ? 'len'
        : left.kind === 'num' || right.kind === 'num' ? 'num' : 'zero';
      left = { v: op === '+' ? left.v + right.v : left.v - right.v, kind };
    }
    return left;
  };

  const parseTerm = (): Val | null => {
    let left = parseFactor();
    if (!left) return null;
    while (pos < tokens.length && (tokens[pos] === '*' || tokens[pos] === '/')) {
      const op = tokens[pos++]!;
      const right = parseFactor();
      if (!right) return null;
      if (op === '*') {
        if (left.kind === 'len' && right.kind === 'len') return null;
        const kind: Val['kind'] = left.kind === 'len' || right.kind === 'len' ? 'len' : 'num';
        left = { v: left.v * right.v, kind };
      } else {
        if (right.kind === 'len' || Math.abs(right.v) < 1e-12) return null;
        const kind: Val['kind'] = left.kind === 'len' ? 'len' : 'num';
        left = { v: left.v / right.v, kind };
      }
    }
    return left;
  };

  const parseFactor = (): Val | null => {
    if (pos >= tokens.length) return null;
    const tok = tokens[pos]!;
    if (tok === '+' || tok === '-') {
      pos++;
      const inner = parseFactor();
      if (!inner) return null;
      return { v: tok === '-' ? -inner.v : inner.v, kind: inner.kind };
    }
    if (tok === '(') {
      pos++;
      const inner = parseExpr();
      if (!inner || tokens[pos] !== ')') return null;
      pos++;
      return inner;
    }
    const m = /^((?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)([a-z%]+)?$/i.exec(tok);
    if (!m) return null;
    pos++;
    const n = Number.parseFloat(m[1]!);
    if (!Number.isFinite(n)) return null;
    const unit = m[2]?.toLowerCase();
    if (!unit) return { v: n, kind: n === 0 ? 'zero' : 'num' };
    if (unit === 'px') return { v: n, kind: 'len' };
    if (unit === '%') return { v: (n / 100) * ref, kind: 'len' };
    return null;
  };

  const result = parseExpr();
  if (!result || pos !== tokens.length || result.kind === 'num') return null;
  return Number.isFinite(result.v) ? result.v : null;
}

export function parseCutSyntax(raw: string): { cuts: ParsedCutPoint[][]; error: string | null } {
  const cutStrings = splitTopLevel(raw, '/');
  if (!cutStrings) return { cuts: [], error: 'Unbalanced parentheses in --enc-cuts.' };

  const cuts: ParsedCutPoint[][] = [];
  for (const rawCut of cutStrings) {
    const trimmedCut = rawCut.trim();
    if (!trimmedCut) return { cuts: [], error: 'Empty cut segment in --enc-cuts.' };
    const pointStrings = splitTopLevel(trimmedCut, ',');
    if (!pointStrings || pointStrings.length < 2) {
      return { cuts: [], error: `Each cut in --enc-cuts needs at least two points ("${trimmedCut}").` };
    }
    const points: ParsedCutPoint[] = [];
    for (let idx = 0; idx < pointStrings.length; idx++) {
      const tokens = tokenizeTopLevelWhitespace(pointStrings[idx]!.trim());
      if (!tokens || (tokens.length !== 2 && tokens.length !== 3)) {
        return { cuts: [], error: `Invalid cut point "${pointStrings[idx]!.trim()}" in --enc-cuts.` };
      }
      let meet = false;
      let coords = tokens;
      if (tokens.length === 3) {
        if (tokens[0]!.toLowerCase() === 'meet') {
          meet = true;
          coords = tokens.slice(1);
        } else if (tokens[2]!.toLowerCase() === 'meet') {
          meet = true;
          coords = tokens.slice(0, 2);
        } else {
          return { cuts: [], error: `Unexpected keyword in cut point "${pointStrings[idx]!.trim()}".` };
        }
        if (idx !== 0 && idx !== pointStrings.length - 1) {
          return { cuts: [], error: 'The "meet" keyword is only valid on the start or end point of a cut.' };
        }
      }
      points.push({ rawX: coords[0]!, rawY: coords[1]!, meet });
    }
    cuts.push(points);
  }
  return { cuts, error: null };
}
