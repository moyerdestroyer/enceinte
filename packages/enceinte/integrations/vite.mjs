import { readFileSync } from 'node:fs';
import { URL } from 'node:url';

/** Keep bundled font notices in a Vite application's deployed artifacts. */
export function fontNotices() {
  return {
    name: 'enceinte-font-notices',
    apply: 'build',
    generateBundle() {
      const fontRoot = new URL('../dist/fonts/', import.meta.url);
      const manifest = JSON.parse(readFileSync(new URL('manifest.json', fontRoot), 'utf8'));
      const notices = ['README.md', 'manifest.json', ...manifest.files
        .map(({ file }) => file)
        .filter((name) => !/\.(?:ttf|woff2)$/i.test(name))];
      for (const name of notices) {
        this.emitFile({
          type: 'asset',
          fileName: `licenses/fonts/${name}`,
          source: readFileSync(new URL(name, fontRoot)),
        });
      }
    },
  };
}

/** Keep bundled Pretext measurement-engine notices in a Vite application's deployed artifacts. */
export function letteringNotices() {
  return {
    name: 'enceinte-lettering-notices',
    apply: 'build',
    generateBundle() {
      const pretextRoot = new URL('../dist/licenses/pretext/', import.meta.url);
      for (const name of ['LICENSE', 'provenance.json']) {
        this.emitFile({
          type: 'asset',
          fileName: `licenses/pretext/${name}`,
          source: readFileSync(new URL(name, pretextRoot)),
        });
      }
    },
  };
}
