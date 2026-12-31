import type { RichInlineItem } from '@chenglou/pretext/rich-inline';

export const metricProperties = [
  'fontFamily', 'fontSize', 'fontStyle', 'fontWeight', 'letterSpacing', 'wordSpacing', 'textTransform', 'whiteSpace',
  'lineHeight', 'fontKerning', 'fontFeatureSettings', 'fontVariationSettings', 'fontVariantCaps',
  'fontVariantNumeric', 'fontVariantLigatures', 'fontStretch', 'fontSizeAdjust', 'fontOpticalSizing',
  'textRendering', 'wordBreak', 'overflowWrap', 'writingMode', 'direction', 'textIndent', 'hyphens', 'lineBreak',
] as const;
export const fontOf = (style: CSSStyleDeclaration) => `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;

// HTML can carry a private-use or malformed tag that Intl rejects. Keep the
// author's attribute intact and use the same fallback for casing and measurement.
export function letteringLocale(element: HTMLElement): string {
  const lang = element.closest('[lang]')?.getAttribute('lang')?.trim();
  if (!lang || lang === 'en') return 'en';
  try {
    return Intl.getCanonicalLocales(lang)[0] ?? 'en';
  } catch {
    return 'en';
  }
}

export function transformText(raw: string, style: CSSStyleDeclaration, locale: string): string {
  if (style.textTransform === 'uppercase') return raw.toLocaleUpperCase(locale);
  if (style.textTransform === 'lowercase') return raw.toLocaleLowerCase(locale);
  return raw;
}

// Properties that RichInlineItem cannot vary mid-line (unlike fontFamily/fontWeight/fontStyle/letterSpacing/textTransform).
const fixedLineProperties = metricProperties.filter(property =>
  !['fontFamily', 'fontWeight', 'fontStyle', 'letterSpacing', 'textTransform'].includes(property),
);

function unsupported(style: CSSStyleDeclaration): string | null {
  if (!['normal', 'pre-line', 'pre-wrap'].includes(style.whiteSpace)
    || !['normal', 'keep-all'].includes(style.wordBreak)
    || !['break-word', 'normal', 'anywhere'].includes(style.overflowWrap)
    || style.hyphens === 'auto' || style.lineBreak !== 'auto'
    || ['balance', 'pretty', 'nowrap'].some((value) => style.textWrap.includes(value))) return 'unsupported-wrapping';
  if (!['none', 'uppercase', 'lowercase'].includes(style.textTransform)
    || style.writingMode !== 'horizontal-tb') return 'unsupported-text-flow';
  if (style.fontFeatureSettings !== 'normal' || style.fontVariationSettings !== 'normal'
    || style.fontVariantCaps !== 'normal' || style.fontVariantNumeric !== 'normal'
    || style.fontVariantLigatures !== 'normal' || style.fontKerning !== 'auto'
    || !['normal', '100%'].includes(style.fontStretch) || style.fontSizeAdjust !== 'none'
    || style.fontOpticalSizing !== 'auto' || style.textRendering === 'optimizeLegibility'
    || !['normal', '0px'].includes(style.wordSpacing)
    || style.textIndent !== '0px') return 'unsupported-font-settings';
  return null;
}

const inlineTags = new Set(['EM', 'STRONG', 'B', 'I', 'SPAN', 'A', 'CODE', 'MARK', 'SMALL', 'Q', 'ABBR', 'CITE', 'TIME']);

// A full-width flow wrapper participates in ordinary contour wrapping. A
// separately constrained body has its own measured box and safe-area contract.
export function constrainedTextBody(balloon: HTMLElement): HTMLElement | null {
  const child = balloon.querySelector<HTMLElement>(':scope > .enc-balloon-text');
  if (!child) return null;
  const win = balloon.ownerDocument.defaultView!;
  const width = win.getComputedStyle(child).getPropertyValue('--enc-balloon-text-width').trim();
  if (width && width !== '100%' && width !== 'auto') return child;
  return ['block', 'flow-root'].includes(win.getComputedStyle(balloon).display) ? null : child;
}

/** A single read of authored text, style runs and hard breaks for sizing and diagnostics. */
export function readTypography(body: HTMLElement, style: CSSStyleDeclaration, textNodes?: Node[]) {
  const locale = letteringLocale(body);
  const win = body.ownerDocument.defaultView!;
  const fonts = new Set([fontOf(style)]);
  let reason = unsupported(style);
  const rawLines: RichInlineItem[][] = [[]];

  const pushText = (raw: string, nodeStyle: CSSStyleDeclaration, language: string) => {
    const text = transformText(raw, nodeStyle, language);
    const ws = style.whiteSpace;
    const font = fontOf(nodeStyle);
    const letterSpacing = nodeStyle.letterSpacing === 'normal' ? 0 : (Number.parseFloat(nodeStyle.letterSpacing) || 0);

    if (ws === 'pre-line' || ws === 'pre-wrap') {
      const normalized = ws === 'pre-line'
        ? text.replace(/\r\n?/g, '\n').replace(/[\t\f ]+/g, ' ')
        : text.replace(/\r\n?/g, '\n');
      const chunks = normalized.split('\n');
      for (let i = 0; i < chunks.length; i++) {
        if (i > 0) rawLines.push([]);
        if (chunks[i]) rawLines[rawLines.length - 1]!.push({ text: chunks[i]!, font, letterSpacing });
      }
    } else {
      const collapsed = text.replace(/[\t\r\n\f ]+/g, ' ');
      if (collapsed) rawLines[rawLines.length - 1]!.push({ text: collapsed, font, letterSpacing });
    }
  };

  const walk = (node: Node, parentStyle: CSSStyleDeclaration, language: string): string => {
    if (node.nodeType === 3) {
      textNodes?.push(node);
      const value = node.textContent ?? '';
      pushText(value, parentStyle, language);
      return value;
    }
    if (!(node instanceof win.HTMLElement) || node.hasAttribute('data-enc-generated')
      || node.classList.contains('enc-balloon-rail') || node.classList.contains('enc-balloon-shape')) return '';
    if (node.tagName === 'BR') {
      rawLines.push([]);
      return '\n';
    }
    const childStyle = win.getComputedStyle(node);
    const block = node.tagName === 'P' || node.classList.contains('enc-balloon-text');
    if (!block && (!inlineTags.has(node.tagName) || childStyle.display !== 'inline')) reason ??= 'complex-markup';
    fonts.add(fontOf(childStyle));
    reason ??= unsupported(childStyle);
    if (fixedLineProperties.some(property => childStyle[property] !== parentStyle[property]
      && !(property === 'overflowWrap' && block)) || (!block && childStyle.verticalAlign !== 'baseline')) {
      reason ??= 'mixed-typography';
    }

    const childLanguage = node.hasAttribute('lang') ? letteringLocale(node) : language;
    if (block && rawLines.at(-1)!.some(run => run.text.trim())) rawLines.push([]);
    const text = [...node.childNodes].map(child => walk(child, childStyle, childLanguage)).join('');
    if (block) rawLines.push([]);
    return text;
  };

  const text = [...body.childNodes].map(child => walk(child, style, locale)).join('');

  // Trim leading/trailing collapsible spaces per paragraph line, matching HTML block formatting.
  if (style.whiteSpace !== 'pre-wrap') {
    for (const line of rawLines) {
      while (line.length > 0) {
        const first = line[0]!;
        const trimmed = first.text.replace(/^ +/, '');
        if (trimmed) { line[0] = { ...first, text: trimmed }; break; }
        line.shift();
      }
      while (line.length > 0) {
        const last = line[line.length - 1]!;
        const trimmed = last.text.replace(/ +$/, '');
        if (trimmed) { line[line.length - 1] = { ...last, text: trimmed }; break; }
        line.pop();
      }
    }
  }
  if (rawLines.at(-1)?.length === 0) rawLines.pop();

  const whiteSpace = style.whiteSpace === 'pre-wrap' ? 'pre-wrap' : 'normal';
  const wordBreak = style.wordBreak === 'keep-all' ? 'keep-all' : 'normal';
  return { text, fonts, reason, locale, paragraphs: rawLines, whiteSpace, wordBreak } as const;
}
