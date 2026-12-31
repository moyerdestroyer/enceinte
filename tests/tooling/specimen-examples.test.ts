import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as sass from 'sass';
import { describe, expect, it } from 'vitest';
import {
  STANDALONE_EXAMPLES,
  compileExample,
  findDetailsBlocks,
  loadLabHtml,
  portableAssetPaths,
} from '../../scripts/specimen-examples.ts';

const root = fileURLToPath(new URL('../../', import.meta.url));

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

describe('standalone specimen example manifest', () => {
  const compiledCss = sass.compile(join(root, 'packages/enceinte/src/scss/enceinte.scss'), { loadPaths: [join(root, 'node_modules')] }).css;
  const frameworkClasses = new Set([...compiledCss.matchAll(/\.(enc-[a-z0-9_-]+)/g)].map((m) => m[1]));

  it('covers every complete .enc-reader disclosure with a unique id', () => {
    const completeDisclosures = [];
    for (const lab of ['layout', 'lettering', 'editorial', 'motion', 'theme', 'reader']) {
      for (const block of findDetailsBlocks(loadLabHtml(root, lab))) {
        if (block.htmlText.includes('enc-reader')) completeDisclosures.push(`${lab}:${block.summary}`);
      }
    }
    expect(STANDALONE_EXAMPLES.length).toBe(completeDisclosures.length);
    expect(new Set(STANDALONE_EXAMPLES.map((def) => def.id)).size).toBe(STANDALONE_EXAMPLES.length);
    expect(completeDisclosures.length).toBeGreaterThanOrEqual(30);
  });

  it('extracts self-contained HTML/CSS without private tokens, ellipses or undisclosed custom classes', () => {
    for (const def of STANDALONE_EXAMPLES) {
      const { html, css } = compileExample(root, def);
      const portable = portableAssetPaths(html);
      expect(portable, def.id).toContain('enc-reader');
      expect(html, def.id).not.toMatch(/--_enc-|packages\/enceinte|src="chart\.svg"|>…<|>\.\.\.<|alt="\.\.\."/);
      expect(portable, def.id).not.toContain('../../assets/');
      expect(portable, def.id).not.toContain('image-a.webp');
      expect(html, def.id).not.toContain('enc-stage-slot');

      const customClasses = new Set<string>();
      for (const match of html.matchAll(/\bclass="([^"]+)"/g)) {
        for (const name of match[1]!.split(/\s+/)) {
          if (name && !frameworkClasses.has(name)) customClasses.add(name);
        }
      }
      for (const name of customClasses) {
        const selector = new RegExp(`\\.${escapeRegExp(name)}(?![\\w-])`);
        expect(selector.test(html + '\n' + css), `${def.id} must disclose styling for custom class .${name}`).toBe(true);
      }
    }
  });

  it('rejects nested or unclosed details tags', () => {
    expect(() => findDetailsBlocks('<details><summary>a</summary><details><summary>b</summary></details></details>')).toThrow(/Nested or unclosed/);
    expect(() => findDetailsBlocks('<details><summary>a</summary>')).toThrow(/Nested or unclosed/);
  });

  it('finds only docs assets in portable paths and leaves non-asset text intact', () => {
    const portable = portableAssetPaths('<img src="../../assets/layout/crop-chart.svg" alt="x">');
    expect(portable).toBe('<img src="assets/layout/crop-chart.svg" alt="x">');
  });

  it('keeps the lab directory set aligned with docs labs', () => {
    const dirs = readdirSync(join(root, 'apps/docs/labs')).sort();
    expect([...new Set(STANDALONE_EXAMPLES.map((d) => d.lab))].sort()).toEqual(dirs);
  });
});
