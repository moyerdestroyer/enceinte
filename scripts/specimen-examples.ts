import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as sass from 'sass';

export interface ExampleDefinition {
  id: string;
  lab: string;
  summary: string;
  extraSummaries?: string[];
  specimenCss?: boolean;
  placeholderImages?: boolean;
}

interface RawDef {
  lab: string;
  summary: string;
  extraSummaries?: string[];
  specimenCss?: boolean;
  placeholderImages?: boolean;
}

const rawDefs: RawDef[] = [
  { lab: 'layout', summary: 'View specimen HTML', specimenCss: true },
  { lab: 'layout', summary: 'View three-panel HTML' },
  { lab: 'layout', summary: 'View portrait HTML and CSS' },
  { lab: 'layout', summary: 'View grid markup' },
  { lab: 'layout', summary: 'View geometry study HTML' },
  { lab: 'layout', summary: 'View sequence HTML' },
  { lab: 'layout', summary: 'View artwork workbench HTML' },
  { lab: 'layout', summary: 'View comparison HTML' },
  { lab: 'layout', summary: 'View trim workbench HTML' },
  { lab: 'layout', summary: 'View inheritance HTML' },
  { lab: 'layout', summary: 'View ratio HTML' },
  { lab: 'layout', summary: 'View explicit-height HTML', extraSummaries: ['View study Sass'] },
  { lab: 'layout', summary: 'View flow HTML', extraSummaries: ['View study Sass'] },
  { lab: 'layout', summary: 'View spread HTML', extraSummaries: ['View study Sass'] },
  { lab: 'layout', summary: 'View rows HTML' },
  { lab: 'layout', summary: 'View grid HTML' },
  { lab: 'layout', summary: 'View diagonal HTML' },
  { lab: 'layout', summary: 'View planar cuts HTML', extraSummaries: ['View planar cuts Sass'] },
  { lab: 'layout', summary: 'View curved shapes & bleed HTML' },
  { lab: 'layout', summary: 'View row specimen HTML', extraSummaries: ['View Sass approach'], placeholderImages: true },
  { lab: 'lettering', summary: 'View balloon basics HTML' },
  { lab: 'lettering', summary: 'View double balloon HTML' },
  { lab: 'lettering', summary: 'View specimen HTML', specimenCss: true },
  { lab: 'editorial', summary: 'View specimen HTML', specimenCss: true },
  { lab: 'editorial', summary: 'View illustrated prose HTML' },
  { lab: 'motion', summary: 'View looping video HTML' },
  { lab: 'motion', summary: 'View stock effects HTML' },
  { lab: 'motion', summary: 'View edge fade HTML', extraSummaries: ['View edge fade CSS'] },
  { lab: 'motion', summary: 'View specimen HTML', specimenCss: true },
  { lab: 'motion', summary: 'View the authored HTML' },
  { lab: 'theme', summary: 'View specimen HTML', specimenCss: true },
  { lab: 'reader', summary: 'View specimen HTML', specimenCss: true },
  { lab: 'reader', summary: 'View mixed prose and comic HTML without study labels' },
  { lab: 'reader', summary: 'View declarative initial reader attributes HTML' },
];

const slugify = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export const STANDALONE_EXAMPLES: ExampleDefinition[] = rawDefs.map((def) => ({
  id: `${def.lab}-${slugify(def.summary)}`,
  ...def,
}));

export interface CodeBlock {
  lang: string | null;
  text: string;
}

const decodeEntities = (value: string) => value
  .replaceAll('&lt;', '<')
  .replaceAll('&gt;', '>')
  .replaceAll('&quot;', '"')
  .replaceAll('&#39;', "'")
  .replaceAll('&amp;', '&');

export function findDetailsBlocks(html: string) {
  const blocks = [...html.matchAll(/<details\b[^>]*>([\s\S]*?)<\/details>/g)].map((match) => {
    const raw = match[0]!;
    const summaryRaw = raw.match(/<summary>([\s\S]*?)<\/summary>/)?.[1] ?? '';
    const codes = [...raw.matchAll(/<pre><code(?:\s+data-lang="([^"]+)")?>([\s\S]*?)<\/code><\/pre>/g)]
      .map((m) => ({ lang: m[1] ?? null, text: decodeEntities(m[2]!) }));
    return {
      summary: decodeEntities(summaryRaw).trim(),
      specimenCss: raw.startsWith('<details data-specimen-css>'),
      htmlText: codes.filter((c) => c.text.trimStart().startsWith('<')).map((c) => c.text).join('\n'),
      codes,
    };
  });
  const openCount = (html.match(/<details\b/g) ?? []).length;
  if (openCount !== blocks.length) throw new Error('Nested or unclosed <details> elements are not supported by the extractor');
  return blocks;
}

export function loadLabHtml(root: string, lab: string): string {
  return readFileSync(join(root, 'apps/docs/labs', lab, 'index.html'), 'utf8');
}

export function extractDefinitionBlocks(
  labHtml: string,
  summary: string,
  occurrence = 0,
): CodeBlock[] {
  const blocks = findDetailsBlocks(labHtml).filter((b) => b.summary === summary);
  const block = blocks[occurrence];
  if (!block) throw new Error(`Missing disclosure "${summary}" (${occurrence})`);
  return block.codes;
}

export function compileExample(root: string, def: ExampleDefinition) {
  const labHtml = loadLabHtml(root, def.lab);
  const mainBlocks = extractDefinitionBlocks(labHtml, def.summary);
  const cssTexts: string[] = [];
  const htmlParts: string[] = [];
  for (const block of mainBlocks) {
    if (block.lang === 'ts') continue;
    if (block.text.trimStart().startsWith('<')) htmlParts.push(block.text);
    else cssTexts.push(block.lang === 'scss'
      ? sass.compileString(block.text, { loadPaths: [join(root, 'node_modules')] }).css
      : block.text);
  }
  for (const extra of def.extraSummaries ?? []) {
    const extraBlocks = extractDefinitionBlocks(labHtml, extra);
    for (const block of extraBlocks) {
      if (block.text.trimStart().startsWith('<') || block.lang === 'ts') continue;
      cssTexts.push(block.lang === 'scss'
        ? sass.compileString(block.text, { loadPaths: [join(root, 'node_modules')] }).css
        : block.text);
    }
  }
  if (def.specimenCss) {
    const cssBlock = findDetailsBlocks(labHtml).find((b) => b.specimenCss);
    if (!cssBlock) throw new Error(`Missing data-specimen-css block in ${def.lab}`);
    for (const block of cssBlock.codes) {
      cssTexts.push(block.lang === 'scss'
        ? sass.compileString(block.text, { loadPaths: [join(root, 'node_modules')] }).css
        : block.text);
    }
  }
  return { html: htmlParts.join('\n'), css: cssTexts.join('\n') };
}

/** Rewrite relative docs asset paths for a standalone page placed beside an assets/ folder. */
export function portableAssetPaths(html: string): string {
  return html
    .replaceAll('../../assets/', 'assets/')
    .replace(/(?:src|poster)="image-[abc]\.webp"/g, 'src="assets/layout/crop-chart.svg"');
}
