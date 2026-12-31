import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import assert from 'node:assert/strict';

const root = fileURLToPath(new URL('../', import.meta.url));
const temporary = mkdtempSync(join(tmpdir(), 'enceinte-consumer-'));
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const run = (command, args, cwd = temporary) => execFileSync(command, args, {
  cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
});

try {
  const rawPacked = JSON.parse(run(npm, [
    'pack', '--workspace', 'enceinte', '--ignore-scripts', '--json', '--pack-destination', temporary,
  ], root));
  const packed = Array.isArray(rawPacked) ? rawPacked[0] : Object.values(rawPacked)[0];
  const archive = join(temporary, packed.filename);
  const { version } = JSON.parse(readFileSync(join(root, 'packages/enceinte/package.json'), 'utf8'));
  assert.equal(packed.filename, 'enceinte-' + version + '.tgz');
  const paths = packed.files.map((file) => file.path);
  for (const required of ['dist/enceinte.js', 'dist/enceinte.css', 'dist/api.d.ts', 'integrations/vite.mjs', 'integrations/vite.d.mts', 'scss/enceinte.scss', 'src/scss/enceinte.scss', 'LICENSE']) {
    assert(paths.includes(required), `Missing packed file: ${required}`);
  }
  for (const family of ['deevadhand', 'alegreya', 'kalam', 'ibm-plex-mono', 'ibm-plex-sans']) {
    assert(paths.includes(`dist/fonts/${family}/OFL.txt`), `Missing font license: ${family}`);
  }
  assert(paths.includes('dist/fonts/manifest.json'), 'Missing font provenance manifest');
  assert(paths.includes('dist/fonts.css'), 'Missing Sass-consumer font stylesheet');
  for (const file of ['dist/lettering.js', 'dist/lettering-api.d.ts', 'dist/licenses/pretext/LICENSE', 'dist/licenses/pretext/provenance.json']) {
    assert(paths.includes(file), `Missing optional lettering artifact: ${file}`);
  }
  assert(paths.every((path) => /^(dist\/|integrations\/|scss\/|src\/scss\/|package.json$|README.md$|LICENSE$)/.test(path)),
    'Unexpected private source or comic content in the tarball');
  const { devDependencies } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  writeFileSync(join(temporary, 'package.json'), JSON.stringify({
    name: 'independent-enceinte-consumer', private: true, type: 'module',
    dependencies: { enceinte: `file:${join(temporary, packed.filename)}` },
    devDependencies: {
      vite: devDependencies.vite, typescript: devDependencies.typescript, sass: devDependencies.sass,
      '@types/node': devDependencies['@types/node'],
    },
  }));
  run(npm, ['install', '--ignore-scripts', '--no-audit', '--no-fund', '--include=dev']);
  const starter = join(temporary, 'node_modules/enceinte/integrations/start.mjs');
  run(process.execPath, [starter, 'starter']);
  assert.throws(() => run(process.execPath, [starter, 'starter']));
  for (const name of ['index.html', 'enceinte/LICENSE', 'enceinte/enceinte.css', 'enceinte/enceinte.js']) {
    assert(existsSync(join(temporary, 'starter', name)));
  }
  // Compile every complete disclosed reader example as a separate page outside the workspace.
  const { STANDALONE_EXAMPLES, compileExample, portableAssetPaths } = await import('./specimen-examples.ts');
  const packedReadme = readFileSync(join(temporary, 'node_modules/enceinte/README.md'), 'utf8');
  const examplePages = STANDALONE_EXAMPLES.map((def) => def.id);
  cpSync(join(root, 'apps/docs/assets'), join(temporary, 'assets'), { recursive: true });
  writeFileSync(join(temporary, 'example-entry.ts'), `import { createReader } from 'enceinte';\ndocument.querySelectorAll<HTMLElement>('.enc-reader').forEach((root) => createReader(root));\n`);
  for (const def of STANDALONE_EXAMPLES) {
    const example = compileExample(root, def);
    const html = portableAssetPaths(example.html);
    assert(html.includes('enc-reader') && !html.includes('enc-stage-slot'), def.id);
    assert(!html.includes('src="chart.svg"') && !html.includes('>…<') && !html.includes('>...<'), `Placeholder in ${def.id}`);
    assert(!/--_enc-|packages\/enceinte/.test(html + example.css), `Nonportable ${def.id} source`);
    writeFileSync(join(temporary, def.id + '.html'), `<!doctype html><html lang="en">
      <title>${def.id}</title><link rel="stylesheet" href="enceinte/style.css">
      <style>${example.css}</style><body>${html}
      <script type="module" src="./example-entry.ts"></script></body></html>`);
  }
  const { collectApiDocErrors, loadLabSources } = await import('./api-docs.ts');
  const { labTerms } = await import('../apps/docs/reference.ts');
  const apiDocErrors = collectApiDocErrors({
    root,
    cssText: readFileSync(join(temporary, 'node_modules/enceinte/dist/enceinte.css'), 'utf8'),
    labTerms: labTerms(),
    labSources: loadLabSources(root),
    readme: packedReadme,
  });
  assert.deepEqual(apiDocErrors, [], 'Public API docs coverage failed:\n' + apiDocErrors.join('\n'));
  writeFileSync(join(temporary, 'index.html'), '<!doctype html><html lang="en"><title>Independent consumer</title><script type="module" src="/main.ts"></script></html>');
  writeFileSync(join(temporary, 'main.ts'), `import { createReader, fitScale, computeScale, buildSpreads, readerModes, readingDirections, readerZoomPresets, pageTypes, pagePlacements, type Reader, type ReaderMode, type ReaderZoom, type ReaderPosition, type ReaderReadyEventDetail, type StageInfo, type PageType, type PagePlacement, type CompositionWarningDetail, type CompositionWarningReason } from 'enceinte';
import 'enceinte/style.css';
import 'enceinte/fonts.css';
import { getLetteringBounds, measureLettering, type LetteringMeasurement } from 'enceinte/lettering';
export const measure: (element: HTMLElement) => Promise<LetteringMeasurement> = measureLettering;
export const bounds = getLetteringBounds;
const initialize: (root: HTMLElement | null) => Reader = createReader;
export const stagesOf = (reader: Reader): readonly StageInfo[] => reader.stages;
export const positionOf = (reader: Reader): ReaderPosition => reader.position;
export const readyReader = (detail: ReaderReadyEventDetail): Reader => detail.reader;
export const modeSample: ReaderMode = readerModes[1];
export const zoomSample: ReaderZoom = readerZoomPresets[1];
export const typeSample: PageType = pageTypes[1];
export const placementSample: PagePlacement = pagePlacements[1];
export type WarningCheck = CompositionWarningDetail['reason'] extends CompositionWarningReason ? true : never;
export const mount = () => createReader(document.querySelector('.enc-reader'), { mode: modeSample, zoom: zoomSample });
console.log(initialize, fitScale(400, 1000), computeScale('actual', 400, 600, 1000, 1500), buildSpreads, readingDirections, typeSample, placementSample);
`);
  writeFileSync(join(temporary, 'tsconfig.json'), JSON.stringify({
    compilerOptions: {
      target: 'ES2022', module: 'ESNext', moduleResolution: 'Bundler',
      strict: true, noEmit: true, types: ['vite/client', 'node'],
    }, include: ['main.ts', 'example-entry.ts', 'vite.config.mts'],
  }));
  writeFileSync(join(temporary, 'vite.config.mts'), `import { defineConfig } from 'vite';
import { fontNotices, letteringNotices } from 'enceinte/vite';
export default defineConfig({
  plugins: [fontNotices(), letteringNotices()],
  build: { rolldownOptions: { input: ${JSON.stringify(['index.html', ...examplePages.map(id => id + '.html')])} } },
});
`);
  writeFileSync(join(temporary, 'verify.mjs'), `import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createReader, fitScale, computeScale, buildSpreads, readerModes, readingDirections, readerZoomPresets, pageTypes, pagePlacements, effectPresets, effectTriggers, atmospherePresets, videoPlayPolicies, motionPreferences, computeParallaxShift } from 'enceinte';
import { getLetteringBounds, measureLettering } from 'enceinte/lettering';
import * as sass from 'sass';
assert.equal(typeof createReader, 'function');
assert.equal(typeof computeScale, 'function');
assert.equal(typeof buildSpreads, 'function');
assert.equal(typeof computeParallaxShift, 'function');
assert.deepEqual([...readerModes], ['continuous', 'continuous-spread', 'page', 'spread', 'panel']);
assert.deepEqual([...readingDirections], ['ltr', 'rtl']);
assert.deepEqual([...readerZoomPresets], ['fit-width', 'fit-composition', 'actual']);
assert.deepEqual([...pageTypes], ['ordinary', 'cover', 'divider', 'credits', 'blank']);
assert.deepEqual([...pagePlacements], ['auto', 'standalone', 'left', 'right', 'center']);
assert.deepEqual([...effectPresets], ['fade', 'rise', 'pop', 'flash', 'shake', 'wipe']);
assert.deepEqual([...effectTriggers], ['enter', 'stage', 'manual']);
assert.deepEqual([...atmospherePresets], ['rain', 'snow', 'motes', 'sunbeams', 'mist', 'vignette', 'halftone', 'lightning', 'speed-lines', 'focus-lines']);
assert.deepEqual([...videoPlayPolicies], ['visible', 'enter', 'manual']);
assert.deepEqual([...motionPreferences], ['auto', 'reduced']);
assert.equal(typeof getLetteringBounds, 'function');
assert.equal(typeof measureLettering, 'function');
const measurementNotice = JSON.parse(readFileSync('node_modules/enceinte/dist/licenses/pretext/provenance.json', 'utf8'));
const measurementLicense = readFileSync('node_modules/enceinte/dist/licenses/pretext/LICENSE');
const { version: expectedPretextVersion } = JSON.parse(readFileSync('${join(root, 'node_modules/@chenglou/pretext/package.json').replaceAll('\\', '/')}', 'utf8'));
assert.equal(measurementNotice.version, expectedPretextVersion);
assert.equal(createHash('sha256').update(measurementLicense).digest('hex'), measurementNotice.licenseSha256);
assert(measurementLicense.toString().includes('Unicode'));
assert(!existsSync('node_modules/@chenglou/pretext'), 'Optional engine must be bundled, without a consumer runtime install');
assert.equal(fitScale(600, 1000), 0.6);
for (const options of [
  { source: '@use "enceinte/scss/enceinte" with ($gutter: 31px);', loadPaths: ['node_modules'] },
  { source: '@use "pkg:enceinte/scss/enceinte" with ($gutter: 31px);', importers: [new sass.NodePackageImporter()] },
  { source: '@use "pkg:enceinte" with ($gutter: 31px);', importers: [new sass.NodePackageImporter()] }
]) {
  const { source, ...config } = options;
  const compiled = sass.compileString(source, config).css;
  assert(compiled.includes('--enc-gutter: 31px'));
  for (const selector of ['.enc-layout--grid', '.enc-layout--cuts', '.enc-layout--cuts-row', '.enc-layout--cuts-column', '.enc-layout--columns-25-75', '.enc-layout--rows-75-25', '.enc-panel--align-right',
    '.enc-panel--bleed', '.enc-panel--bleed-left', '.enc-panel--shape-circle', '.enc-panel--shape-ellipse', '.enc-panel--shape-rounded',
    '.enc-caption--narration', '.enc-caption--inverted', '.enc-caption--top-start', '.enc-caption--bottom-end', '.enc-caption--top', '.enc-caption--flush',
    '.enc-prose--columns',
    ...['comic', 'graphic-novel', 'manga', 'a4', 'square', 'landscape', 'webtoon'].map((name) => '.enc-format--' + name)]) {
    assert(compiled.includes(selector), 'Missing public composition selector: ' + selector);
  }
  assert(compiled.includes('--enc-panel-ratio: auto'));
  assert(compiled.includes('--enc-page-margin: 0px'));
  assert(compiled.includes('--enc-page-bleed: 0px'));
  assert(compiled.includes('--enc-art-skew-x: 0deg'));
  assert(compiled.includes('--enc-art-origin: 50% 50%'));
  assert(compiled.includes('overflow: clip'));
}
assert(readFileSync('node_modules/enceinte/dist/enceinte.css', 'utf8').includes('.enc-reader'));
const css = readFileSync('node_modules/enceinte/dist/enceinte.css', 'utf8');
for (const name of ['comic', 'graphic-novel', 'manga', 'a4', 'square', 'landscape', 'webtoon']) {
  assert(css.includes('.enc-format--' + name), 'Missing public page format: ' + name);
}
for (const token of [
  '--enc-grid-columns', '--enc-grid-rows', '--enc-grid-areas', '--enc-cuts', '--enc-cut-tilt', '--enc-panel-region', '--enc-panel-ratio',
  '--enc-gutter-inline', '--enc-gutter-block', '--enc-page-margin', '--enc-page-margin-inner', '--enc-page-margin-outer', '--enc-page-bleed', '--enc-stage-bg',
  '--enc-balloon-shadow', '--enc-balloon-fill-opacity', '--enc-balloon-align', '--enc-balloon-vertical-align', '--enc-balloon-height', '--enc-balloon-max-width', '--enc-balloon-aspect', '--enc-balloon-fit',
  '--enc-art-rotation', '--enc-art-scale-x', '--enc-art-scale-y',
  '--enc-art-skew-x', '--enc-art-skew-y', '--enc-art-origin',
  '--enc-balloon-tail-style', '--enc-balloon-tail-width', '--enc-balloon-tail-curve', '--enc-balloon-tail-length',
  '--enc-balloon-bridge-width',
  '--enc-balloon-padding-block', '--enc-balloon-padding-inline',
  '--enc-sfx-rotation', '--enc-sfx-font', '--enc-sfx-shadow',
  '--enc-effect-duration', '--enc-effect-delay', '--enc-atmosphere-opacity', '--enc-parallax-range',
]) {
  assert(css.includes(token), 'Missing public composition token: ' + token);
}
for (const selector of ['.enc-effect', '.enc-effect--rain', '.enc-effect--motes', '.enc-effect--sunbeams', '.enc-effect--mist']) {
  assert(css.includes(selector), 'Missing public M4 effect selector: ' + selector);
}
assert(css.includes('overflow: clip'), 'Missing digital trim clipping on stages');
const fontUrls = [...css.matchAll(/url\\(['"]?(\\.\\/fonts\\/[^'"\\)]+)['"]?\\)/g)];
assert.equal(fontUrls.length, 9);
for (const match of fontUrls) assert(existsSync('node_modules/enceinte/dist/' + match[1]));
const manifest = JSON.parse(readFileSync('node_modules/enceinte/dist/fonts/manifest.json', 'utf8'));
for (const file of manifest.files) {
  const data = readFileSync('node_modules/enceinte/dist/fonts/' + file.file);
  assert.equal(createHash('sha256').update(data).digest('hex'), file.sha256);
}
`);
  run(process.execPath, ['verify.mjs']);
  run(process.execPath, ['node_modules/typescript/bin/tsc', '--noEmit']);
  writeFileSync(join(temporary, 'strict-consumer.mts'), `import { createReader, type Reader, type SpreadStage } from 'enceinte';
import 'enceinte/style.css';
import 'enceinte/fonts.css';
import { measureLettering, type LetteringMeasurement } from 'enceinte/lettering';
import { fontNotices, letteringNotices } from 'enceinte/vite';
export const measure: (element: HTMLElement) => Promise<LetteringMeasurement> = measureLettering;
export const mount = (): Reader => createReader(document.querySelector('.enc-reader'));
export const notices = [fontNotices(), letteringNotices()];
export type StageCheck = SpreadStage['placement'];
const reader = mount();
const { pageId, offsetY } = reader.position;
if (pageId !== null) reader.goTo({ pageId, offsetY });
reader.goTo({ stageIndex: 0 });
// @ts-expect-error A target needs exactly one locator.
reader.goTo({});
// @ts-expect-error Conflicting targets are rejected.
reader.goTo({ pageId: 'first', stageIndex: 1 });
`);
  run(process.execPath, ['node_modules/typescript/bin/tsc', '--ignoreConfig', '--noEmit', '--strict',
    '--module', 'NodeNext', '--moduleResolution', 'NodeNext', '--target', 'ES2022',
    '--noUncheckedSideEffectImports', 'strict-consumer.mts']);
  run(process.execPath, ['node_modules/vite/bin/vite.js', 'build']);
  assert(existsSync(join(temporary, 'dist/index.html')));
  for (const pageId of examplePages) {
    const built = readFileSync(join(temporary, 'dist', pageId + '.html'), 'utf8');
    assert(built.includes('enc-reader') && !built.includes('href="enceinte/style.css"'), pageId);
    assert(!built.includes('../../assets/') && !built.includes('image-a.webp'), `Unresolved asset URL in built ${pageId}`);
  }
  const fontRoot = join(temporary, 'node_modules/enceinte/dist/fonts');
  const manifest = JSON.parse(readFileSync(join(fontRoot, 'manifest.json'), 'utf8'));
  for (const name of ['README.md', 'manifest.json', ...manifest.files.map(({ file }) => file)]) {
    const output = join(temporary, 'dist/licenses/fonts', name);
    if (/\.(?:ttf|woff2)$/i.test(name)) {
      assert(!existsSync(output), `Font binary duplicated as a notice: ${name}`);
    } else {
      assert.deepEqual(readFileSync(output), readFileSync(join(fontRoot, name)), `Font notice changed: ${name}`);
    }
  }
  const pretextRoot = join(temporary, 'node_modules/enceinte/dist/licenses/pretext');
  for (const name of ['LICENSE', 'provenance.json']) {
    const output = join(temporary, 'dist/licenses/pretext', name);
    assert.deepEqual(readFileSync(output), readFileSync(join(pretextRoot, name)), `Pretext notice changed: ${name}`);
  }
  if (process.argv.includes('--keep')) {
    const out = join(root, 'dist/release');
    mkdirSync(out, { recursive: true });
    const hash = createHash('sha256').update(readFileSync(archive)).digest('hex');
    copyFileSync(archive, join(out, packed.filename));
    writeFileSync(join(out, packed.filename + '.sha256'), hash + '  ' + packed.filename + '\n');
  }
  console.log(`Packed ${packed.filename}: isolated install, ESM, declarations, CSS, both Sass imports, ${examplePages.length} standalone example builds and font notices passed.`);
} catch (error) {
  console.error([error.stdout?.toString(), error.stderr?.toString()].filter(Boolean).join('\n') || error.message);
  process.exitCode = 1;
} finally {
  rmSync(temporary, { recursive: true, force: true });
}
