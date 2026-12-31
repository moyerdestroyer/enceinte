import { fileURLToPath } from 'node:url';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [{
    name: 'enceinte-local-fonts',
    enforce: 'post',
    buildStart() {
      const fontRoot = fileURLToPath(new URL('./fonts', import.meta.url));
      for (const name of readdirSync(fontRoot, { recursive: true, withFileTypes: true })) {
        if (name.isFile()) this.addWatchFile(join(name.parentPath, name.name));
      }
    },
    generateBundle(_options, bundle) {
      const fontRoot = fileURLToPath(new URL('./fonts', import.meta.url));
      const faces = readFileSync(join(fontRoot, 'fonts.css'), 'utf8')
        .replaceAll("url('./", "url('./fonts/");
      const stylesheet = bundle['enceinte.css'];
      if (!stylesheet || stylesheet.type !== 'asset') throw new Error('Missing Enceinte stylesheet.');
      stylesheet.source = `${faces}\n${stylesheet.source.toString()}`;
      this.emitFile({ type: 'asset', fileName: 'fonts.css', source: faces });
      this.emitFile({ type: 'asset', fileName: 'style.css.d.ts', source: 'export {};\n' });
      this.emitFile({ type: 'asset', fileName: 'fonts.css.d.ts', source: 'export {};\n' });
      for (const name of readdirSync(fontRoot, { recursive: true, withFileTypes: true })) {
        if (!name.isFile() || name.name === 'fonts.css') continue;
        const absolute = join(name.parentPath, name.name);
        const relative = absolute.slice(fontRoot.length + 1).replaceAll('\\', '/');
        this.emitFile({ type: 'asset', fileName: `fonts/${relative}`, source: readFileSync(absolute) });
      }
      const pretextRoot = fileURLToPath(new URL('.', import.meta.resolve('@chenglou/pretext/package.json')));
      const license = readFileSync(join(pretextRoot, 'LICENSE'));
      const { version } = JSON.parse(readFileSync(join(pretextRoot, 'package.json'), 'utf8')) as { version: string };
      this.emitFile({ type: 'asset', fileName: 'licenses/pretext/LICENSE', source: license });
      this.emitFile({ type: 'asset', fileName: 'licenses/pretext/provenance.json', source: JSON.stringify({
        package: '@chenglou/pretext', version, source: 'https://github.com/chenglou/pretext',
        licenseSha256: createHash('sha256').update(license).digest('hex'),
        usage: 'Bundled into Enceinte lettering auto-sizing and the optional enceinte/lettering measurement entry; full upstream notices retained.',
      }, null, 2) });
    },
  }],
  build: {
    // Preserve public token names; minifier-injected color-scheme helpers are not part of the API.
    cssMinify: false,
    lib: {
      entry: {
        enceinte: fileURLToPath(new URL('./src/index.ts', import.meta.url)),
        lettering: fileURLToPath(new URL('./src/lettering-api.ts', import.meta.url)),
      },
      formats: ['es'],
      fileName: (_format, entryName) => `${entryName}.js`,
      cssFileName: 'enceinte',
    },
    target: 'es2022',
  },
});
