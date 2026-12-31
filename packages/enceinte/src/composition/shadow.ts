import { splitTopLevel, tokenizeTopLevelWhitespace } from '../geometry/cut-syntax.js';

/** Project outer box shadows onto an SVG silhouette. CSS drop-shadow has
 * no spread or inset, and commas inside color functions belong to the color. */
export function boxShadowToDropShadow(raw: string): string | null {
  const value = raw.trim();
  if (!value || value.toLowerCase() === 'none') return null;
  if (/^drop-shadow\(/i.test(value)) return value;
  const filters: string[] = [];
  for (const layer of splitTopLevel(value, ',') ?? []) {
    const parts = tokenizeTopLevelWhitespace(layer);
    if (!parts || parts.includes('inset')) continue;
    let lengths = 0;
    const args = parts.filter(part => {
      if (!/^(?:[+.-]?\d|[+-]?\.\d|(?:calc|min|max|clamp)\()/i.test(part)) return true;
      return ++lengths <= 3;
    });
    if (lengths >= 2) filters.push(`drop-shadow(${args.join(' ')})`);
  }
  return filters.join(' ') || null;
}
