import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as sass from 'sass';
import { describe, expect, it } from 'vitest';
import { labTerms } from '../../apps/docs/reference.ts';
import {
  collectApiDocErrors,
  collectCodeAttributes,
  collectCssNames,
  collectModuleExports,
  generatedClasses,
  labs,
  loadLabSources,
} from '../../scripts/api-docs.ts';

const root = fileURLToPath(new URL('../../', import.meta.url));

function compileFrameworkCss(): string {
  return sass.compile(join(root, 'packages/enceinte/src/scss/enceinte.scss'), { loadPaths: [join(root, 'node_modules')] }).css;
}

function realInput() {
  return {
    root,
    cssText: compileFrameworkCss(),
    labTerms: labTerms(),
    labSources: loadLabSources(root),
    readme: readFileSync(join(root, 'packages/enceinte/README.md'), 'utf8'),
  };
}

describe('public API documentation coverage', () => {
  it('documents every compiled authored class, token, attribute and JS export', () => {
    expect(collectApiDocErrors(realInput())).toEqual([]);
  });

  it('compiles non-trivial coverage sets and keeps generated classes distinct', () => {
    const { authoredClasses, generatedClasses: foundGenerated, tokens } = collectCssNames(compileFrameworkCss());
    expect(authoredClasses.length).toBeGreaterThan(120);
    expect(tokens.length).toBeGreaterThan(150);
    expect(foundGenerated).toEqual([...generatedClasses].sort());
    for (const name of authoredClasses) expect(foundGenerated).not.toContain(name);
  });

  it('flags undocumented classes, tokens, missing search entries and broken anchors', () => {
    const input = realInput();
    const cssText = input.cssText + '\n.enc-synthetic-widget, .enc-stage-slot { --enc-synthetic-token: 1; }';
    const errors = collectApiDocErrors({ ...input, cssText });
    expect(errors).toContain('Authored class missing from package README reference: .enc-synthetic-widget');
    expect(errors).toContain('Authored class missing from example search index: .enc-synthetic-widget');
    expect(errors).toContain('Public CSS token undocumented in README and labs: --enc-synthetic-token');

    const brokenTerms = {
      ...input.labTerms,
      '.enc-reader': 'layout/#no-such-anchor',
      '.enc-panel': 'unknownlab/#modes',
      '.enc-page': 'unknown-lab/#modes',
      'data-enc-enhanced': 'reader/#modes',
      '.enc-stage-slot': 'reader/#modes',
    };
    const termErrors = collectApiDocErrors({ ...input, labTerms: brokenTerms });
    expect(termErrors.some((error) => error.includes('anchor missing in layout for .enc-reader'))).toBe(true);
    expect(termErrors.some((error) => error.includes('unknown lab for .enc-panel'))).toBe(true);
    expect(termErrors.some((error) => error.includes('malformed for .enc-page'))).toBe(true);
    expect(termErrors).toContain('Runtime-only attribute indexed in example search: data-enc-enhanced');
    expect(termErrors).toContain('Generated class indexed in example search: .enc-stage-slot');

    const staleLab = { ...input.labSources, layout: input.labSources.layout + '<div class="enc-removed-panel" data-enc-removed-opt="1"></div>' };
    const staleErrors = collectApiDocErrors({ ...input, labSources: staleLab });
    expect(staleErrors).toContain('Example uses unknown or removed enc-* class in layout: .enc-removed-panel');
    expect(staleErrors).toContain('Example uses unknown or removed data-enc-* attribute in layout: data-enc-removed-opt');
  });

  it('collects source data-enc attributes with exact kebab-case names', () => {
    const attrs = collectCodeAttributes(join(root, 'packages/enceinte/src'));
    for (const expected of [
      'data-enc-callout', 'data-enc-tail', 'data-enc-hash', 'data-enc-effect-target',
      'data-enc-parallax-axis', 'data-enc-direction', 'data-enc-zoom', 'data-enc-compound',
    ]) {
      expect(attrs).toContain(expected);
    }
    expect(attrs.every((attr) => /^data-enc-[a-z0-9-]+$/.test(attr) && !attr.startsWith('data-enc--'))).toBe(true);
  });

  it('collects value and type exports from both public entry modules', () => {
    const main = collectModuleExports(join(root, 'packages/enceinte/src/api.ts'));
    const lettering = collectModuleExports(join(root, 'packages/enceinte/src/lettering-api.ts'));
    expect(main).toEqual(expect.arrayContaining(['createReader', 'Reader', 'ReaderOptions', 'computeScale', 'buildSpreads', 'EffectEventDetail']));
    expect(lettering).toEqual(expect.arrayContaining(['getLetteringBounds', 'measureLettering', 'findBalloonOverlaps', 'BalloonOverlap']));
  });

  it('keeps example search complete for authored classes with valid built-source anchors', () => {
    const terms = labTerms();
    const { authoredClasses } = collectCssNames(compileFrameworkCss());
    for (const name of authoredClasses) expect(terms['.' + name]).toBeTruthy();
    expect(terms['.enc-prose--columns']).toBe('editorial/#illustrations');
    expect(terms['--enc-stage-bg']).toBe('theme/#stage-background');
    expect(terms['.enc-panel--align-center']).toBe('layout/#candidate-names');
    expect(terms['data-enc-enhanced']).toBeUndefined();
    for (const lab of labs) {
      const html = loadLabSources(root)[lab]!;
      expect(html).toContain('<main id="main">');
    }
  });
});
