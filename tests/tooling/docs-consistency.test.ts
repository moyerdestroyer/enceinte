import { writeFileSync, mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  collectDocConsistencyErrors,
  collectMarkdownFiles,
  collectMarkdownLinkErrors,
  markdownSlug,
} from '../../scripts/docs-consistency.ts';

const root = fileURLToPath(new URL('../../', import.meta.url));

describe('documentation consistency checks', () => {
  it('keeps repository markdown links, anchors, commands, modes and current/proposal labels consistent', () => {
    expect(collectDocConsistencyErrors(root)).toEqual([]);
    expect(collectMarkdownFiles(root).length).toBeGreaterThanOrEqual(15);
  });

  it('detects broken relative links, missing anchors, unknown html ids and broken fences', () => {
    const temp = mkdtempSync(join(tmpdir(), 'enceinte-docs-test-'));
    try {
      writeFileSync(join(temp, 'target.md'), '# Real Heading\n\n```\n# Fake Heading In Code\n```\n');
      writeFileSync(join(temp, 'page.html'), '<div id="ok-id"></div>');
      writeFileSync(join(temp, 'index.md'), [
        '[ok](target.md#real-heading)',
        '[bad-anchor](target.md#missing)',
        '[fake-code-anchor](target.md#fake-heading-in-code)',
        '[missing-file](nope.md)',
        '[bad-html](page.html#nope)',
        '[bad-line](page.html#L99)',
        '[ok-html](page.html#ok-id)',
        '~~~ts',
        '[inside-fence](nope-in-code.md)',
        '~~~',
      ].join('\n'));
      const files = [join(temp, 'index.md')];
      const errors = collectMarkdownLinkErrors(temp, files);
      expect(errors).toHaveLength(5);
      expect(errors.some((e) => e.includes('#missing'))).toBe(true);
      expect(errors.some((e) => e.includes('#fake-heading-in-code'))).toBe(true);
      expect(errors.some((e) => e.includes('nope.md'))).toBe(true);
      expect(errors.some((e) => e.includes('page.html#nope'))).toBe(true);
      expect(errors.some((e) => e.includes('out of range'))).toBe(true);
    } finally {
      rmSync(temp, { recursive: true, force: true });
    }
  });

  it('flags stale backticked attributes in package READMEs and stale packed counts', () => {
    const temp = mkdtempSync(join(tmpdir(), 'enceinte-doc-api-'));
    try {
      mkdirSync(join(temp, 'packages/enceinte/src'), { recursive: true });
      writeFileSync(join(temp, 'package.json'), JSON.stringify({ scripts: { test: 'vitest' } }));
      writeFileSync(join(temp, 'README.md'), 'No count here.');
      writeFileSync(join(temp, 'tech-design.md'), "type ReaderMode = 'continuous';\n");
      writeFileSync(join(temp, 'playwright.config.ts'), "name: 'webkit' testMatch host-themes lettering- reader-");
      for (const sub of ['', '/effects', '/media', '/lettering']) mkdirSync(join(temp, `packages/enceinte/src${sub}`), { recursive: true });
      writeFileSync(join(temp, 'packages/enceinte/README.md'), 'Uses `data-enc-does-not-exist`.');
      for (const sub of ['effects', 'media', 'lettering']) writeFileSync(join(temp, `packages/enceinte/src/${sub}/README.md`), '');
      writeFileSync(join(temp, 'packages/enceinte/src/dummy.ts'), "el.dataset.encCallout = '';\n");
      const errors = collectDocConsistencyErrors(temp);
      expect(errors).toContain('packages/enceinte/README.md backticks unknown attribute data-enc-does-not-exist');
      expect(errors.some((e) => e.includes('Package README readerModes list'))).toBe(true);
      expect(errors.some((e) => e.includes('packed-check example count'))).toBe(true);
    } finally {
      rmSync(temp, { recursive: true, force: true });
    }
  });

  it('slugifies headings with punctuation the way GitHub anchors do', () => {
    expect(markdownSlug('Vocabulary reference')).toBe('vocabulary-reference');
    expect(markdownSlug('Reading order, zoom & saved positions!')).toBe('reading-order-zoom-saved-positions');
  });
});
