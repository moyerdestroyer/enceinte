import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolve } from 'node:path';
import stylelint from 'stylelint';
import { compile, compileString } from 'sass';

const sourcePath = resolve('packages/enceinte/src/scss/_lint-fixture.scss');
const sourceConfig = resolve('stylelint.config.js');
const buildConfig = resolve('stylelint.build.config.js');

async function warnings(code, { path = sourcePath, configFile = sourceConfig } = {}) {
  const result = await stylelint.lint({ code, codeFilename: path, configFile });
  const configurationErrors = result.results.flatMap((file) => file.invalidOptionWarnings);
  assert.deepEqual(configurationErrors, [], 'Stylelint configuration must be valid');
  return result.results.flatMap((file) => file.warnings);
}

const sourceRules = (code, options) => warnings(code, options).then((items) => items.map((item) => item.rule));
const compiledRules = (source) => sourceRules(compileString(source).css, {
  path: resolve('packages/enceinte/dist/enceinte.css'), configFile: buildConfig,
});

test('accepts nested framework modifiers, public/private variables and namespaced animation', async () => {
  const result = await sourceRules(`
.enc-balloon {
  --enc-ink: #fff;
  --_enc-tail-x: 12px;

  color: var(--enc-ink);

  &--whisper {
    opacity: 0.8;
  }
}

@keyframes enc-fade {
  from { opacity: 0; }
  to { opacity: 1; }
}
`);
  assert.deepEqual(result, []);
});

test('enforces framework namespaces without imposing them on either app', async () => {
  const code = `
.study-wide {
  --study-ink: #fff;

  color: var(--study-ink);
}

@keyframes study-fade {
  from { opacity: 0; }
  to { opacity: 1; }
}
`;
  const framework = await sourceRules(code);
  for (const rule of ['scss/selector-class-pattern', 'custom-property-pattern', 'keyframes-name-pattern']) {
    assert(framework.includes(rule), `Framework must enforce ${rule}`);
  }
  for (const section of ['apps/docs', 'fixtures']) {
    assert.deepEqual(await sourceRules(code, { path: resolve(`${section}/styles/lint-fixture.scss`) }), []);
  }
});

test('rejects deep source nesting and arbitrary important declarations', async () => {
  const rules = await sourceRules(`
.enc-page {
  .enc-band {
    .enc-panel {
      .enc-art { color: red !important; }
    }
  }
}
`);
  assert(rules.includes('max-nesting-depth'));
  assert(rules.includes('declaration-no-important'));
});

test('rejects legacy imports and selector extension', async () => {
  const rules = await sourceRules('@import "legacy";\n.enc-panel { @extend %shared; }\n');
  assert.equal(rules.filter((rule) => rule === 'at-rule-disallowed-list').length, 2);
});

test('requires narrow, explained and necessary disable comments', async () => {
  const explained = `
.enc-panel {
  /* stylelint-disable-next-line declaration-no-important -- A specific external inline-style constraint. */
  color: red !important;
}
`;
  assert.deepEqual(await sourceRules(explained), []);
  assert((await sourceRules(explained.replace(' -- A specific external inline-style constraint.', '')))
    .includes('--report-descriptionless-disables'));
  assert((await sourceRules(explained.replace(' !important', '')))
    .includes('--report-needless-disables'));
  assert((await sourceRules(explained.replace(' declaration-no-important', '')))
    .includes('--report-unscoped-disables'));
});

test('evaluates specificity after Sass expands nested selectors', async () => {
  const rules = await compiledRules('.enc-page { .enc-panel { .enc-art { color: red; } } }');
  assert(rules.includes('selector-max-specificity'));
  assert.deepEqual(await compiledRules('.enc-panel > :where(.enc-art) { color: red; }'), []);
});

test('rejects generated IDs, long ancestor chains and interpolated foreign classes', async () => {
  assert((await compiledRules('#opening { color: red; }')).includes('selector-max-id'));
  assert((await compiledRules('.enc-book .enc-page .enc-panel .enc-art { color: red; }'))
    .includes('selector-max-combinators'));
  assert((await compiledRules('.#{"foreign"} { color: red; }')).includes('selector-class-pattern'));
});

const ownershipRule = 'enc/property-ownership';
const artTransform = 'rotate(var(--enc-art-rotation)) skew(var(--enc-art-skew-x), var(--enc-art-skew-y)) scale(calc(var(--enc-art-scale) * var(--enc-art-scale-x)), calc(var(--enc-art-scale) * var(--enc-art-scale-y)))';
const stageReset = '[data-enc-enhanced] .enc-stage-slot > :where(.enc-page, .enc-spread)';

async function ownershipWarnings(code) {
  return (await warnings(code, {
    path: resolve('packages/enceinte/dist/enceinte.css'), configFile: buildConfig,
  })).filter((warning) => warning.rule === ownershipRule);
}

test('accepts the real compiled framework, including theme defaults and print overrides', async () => {
  const result = await warnings(compile('packages/enceinte/src/scss/enceinte.scss').css, {
    path: resolve('packages/enceinte/dist/enceinte.css'), configFile: buildConfig,
  });
  assert.deepEqual(result, []);
});

test('accepts independent placement, shape, fit, layer-band and typography responsibilities', async () => {
  assert.deepEqual(await compiledRules(`
.enc-panel {
  --enc-panel-width: auto;
  --_enc-panel-measured-width: 20px;
  width: var(--enc-panel-width);
  rotate: var(--enc-panel-rotation);
  &--absolute { position: absolute; z-index: var(--enc-panel-z); }
  &--shaped { clip-path: var(--enc-panel-shape); }
  &--align-center { margin-inline: auto; }
}
.enc-art--layer {
  --enc-art-scale: 1;
  --enc-art-scale-x: 1;
  --enc-art-skew-x: 0deg;
  --enc-art-origin: 50% 50%;
  width: var(--enc-art-width);
  transform-origin: var(--enc-art-origin);
  transform: ${artTransform};
}
.enc-art--breakout { z-index: 2000; }
.enc-fit-contain { object-fit: contain; }
.enc-layout--columns-50-50 { --enc-grid-columns: 1fr 1fr; }
.enc-balloon--whisper { font-style: italic; line-height: var(--enc-whisper-leading); }
.enc-caption { color: var(--enc-text); }
`), []);
});

test('rejects modifiers taking over another concern, including shorthands and local tokens', async () => {
  for (const code of [
    '.enc-art--breakout { position: absolute; }',
    '.enc-art--breakout { --enc-art-width: 50%; }',
    '.enc-panel--absolute { width: 50%; }',
    '.enc-panel--align-center { margin: auto; }',
    '.enc-panel--shaped { font-size: 40px; }',
    '.enc-fit-cover { height: 100%; }',
    '.enc-layout--grid { font: 20px serif; }',
    '.enc-layout--grid { --enc-balloon-width: 50%; }',
    '.enc-balloon--whisper { inset: 0; }',
  ]) {
    assert((await ownershipWarnings(code)).length > 0, code);
  }
});

test('requires registration for new modifiers and checks every selector alternative', async () => {
  const unknown = await ownershipWarnings('.enc-art--parallax { color: red; }');
  assert(unknown.some((warning) => warning.text.includes('Define an ownership contract')));
  const unknownAncestor = await ownershipWarnings('.enc-panel--unregistered > .enc-art { width: 50%; }');
  assert(unknownAncestor.some((warning) => warning.text.includes('Define an ownership contract')));
  assert.deepEqual(await ownershipWarnings(':is(.enc-art--breakout, .enc-balloon--breakout) { z-index: 3000; }'), []);
  for (const code of [
    '.enc-art--layer.enc-art--breakout { width: 50%; }',
    ':where(.enc-art--layer, .enc-art--breakout) { width: 50%; }',
    '.enc-art--layer, .enc-art--breakout { width: 50%; }',
    ':is(:where(.enc-art--layer, .enc-art--breakout)) { width: 50%; }',
    '.enc-art\\--breakout { width: 50%; }',
  ]) assert((await ownershipWarnings(code)).length > 0, code);
});

test('page formats own only the preferred ratio', async () => {
  for (const format of ['comic', 'graphic-novel', 'manga', 'a4', 'square', 'landscape', 'webtoon']) {
    const selector = `.enc-format--${format}`;
    assert.deepEqual(await ownershipWarnings(`${selector} { --enc-page-ratio: 3 / 4; }`), []);
    for (const declaration of ['height: 500px', '--enc-page-height: 500px', '--enc-page-margin: 40px', '--enc-page-bleed: 24px', 'overflow: hidden', '--enc-font-lettering: serif']) {
      assert((await ownershipWarnings(`${selector} { ${declaration}; }`)).length > 0, `${selector}: ${declaration}`);
    }
  }
});

test('trim clip and safe-area/bleed tokens stay scoped to book defaults and stages', async () => {
  assert.deepEqual(await ownershipWarnings(`
.enc-book { --enc-page-margin: 0px; --enc-page-bleed: 0px; }
.enc-page, .enc-spread { --enc-page-margin: 40px; --enc-page-bleed: 24px; overflow: clip; }
.enc-layout--freeform { position: relative; }
`), []);
  for (const code of [
    '.enc-page { overflow: hidden; }',
    '.enc-page { overflow: visible; }',
    '.enc-spread { overflow: auto; }',
    '.enc-panel { overflow: clip; }',
    '.enc-layout--freeform { overflow: visible; }',
    '.enc-theme-ink { --enc-page-margin: 40px; }',
    '.enc-theme-noir { --enc-page-bleed: 24px; }',
    '.enc-surface-paper { --enc-page-margin: 40px; }',
    '.enc-panel { --enc-page-margin: 40px; }',
    '.enc-band { --enc-page-bleed: 24px; }',
  ]) assert((await ownershipWarnings(code)).length > 0, code);
});

test('checks token writes on the actual target while allowing inherited token reads', async () => {
  for (const code of [
    '.enc-balloon { --enc-panel-width: 50%; }',
    '.enc-balloon { --_enc-panel-width: 50%; }',
    '.enc-panel .enc-balloon { --enc-panel-width: 50%; }',
    '.enc-panel > :where(.enc-balloon, .enc-caption) { --enc-panel-width: 50%; }',
    '.enc-panel { --enc-grid-columns: 1fr 1fr; }',
    '.enc-page { --enc-page-gap: 20px; }',
    '.enc-panel { --enc-spread-gap: 20px; }',
    '.enc-panel { --enc-reader-bg: #000; }',
    '.enc-panel { --enc-prose-size: 20px; }',
    '.enc-book { --enc-reader-bg: #000; }',
    '.enc-theme-ink { --enc-font-ui: sans-serif; }',
  ]) assert((await ownershipWarnings(code)).length > 0, code);
  assert.deepEqual(await ownershipWarnings(`
.enc-balloon { width: var(--enc-panel-width); }
.enc-reader { --enc-reader-bg: #111110; --enc-page-gap: 20px; --enc-spread-gap: 0px; }
.enc-format--square { --enc-page-ratio: 1; }
`), []);
});

test('limits themes and surfaces to their distinct inherited roles', async () => {
  assert.deepEqual(await ownershipWarnings(`
.enc-book { --enc-panel-border: 3px; --enc-gutter: 24px; --enc-design-width: 800px; }
.enc-theme-noir { --enc-font-prose: serif; --enc-dialogue-size: 40px; }
.enc-surface-paper { --enc-text: black; color: var(--enc-text); }
`), []);
  for (const code of [
    '.enc-theme-noir { width: 1000px; }',
    '.enc-theme-noir { --enc-panel-border: 3px; }',
    '.enc-theme-ink { --enc-panel-radius: 4px; }',
    '.enc-theme-ink { --enc-gutter: 24px; }',
    '.enc-theme-noir { --enc-design-width: 1000px; }',
    '.enc-theme-noir { --enc-panel-width: 50%; }',
    '.enc-theme-noir { --enc-balloon-x: 20%; }',
    '.enc-surface-paper { --enc-dialogue-size: 20px; }',
    '.enc-surface-paper { --enc-panel-rotation: 20deg; }',
    '.enc-panel.enc-theme-noir { height: 100px; }',
  ]) assert((await ownershipWarnings(code)).length > 0, code);
});

test('protects final transforms and shape geometry from replacement and selector borrowing', async () => {
  assert.deepEqual(await ownershipWarnings(`.enc-art--layer { transform-origin: var(--enc-art-origin); transform: ${artTransform}; }`), []);
  for (const selector of [
    '.enc-panel', '.enc-page', '.enc-art', '.enc-art--layer .enc-panel',
    '.enc-panel:not(.enc-art--layer)', '.enc-panel:has(.enc-art--layer)',
    ':where(.enc-art--layer, .enc-panel)', '.enc-art--layer::before',
    '.enc-panel.enc-art--layer',
  ]) {
    assert((await ownershipWarnings(`${selector} { transform: ${artTransform}; }`)).length > 0, selector);
    assert((await ownershipWarnings(`${selector} { transform-origin: var(--enc-art-origin); }`)).length > 0, `${selector} origin`);
  }
  for (const code of [
    '.enc-art--layer { transform: translateX(20px); }',
    '.enc-art--layer { transform: rotate(var(--enc-art-rotation)) scale(var(--enc-art-scale)); }',
    '.enc-art--layer { transform-origin: center; }',
    '.enc-art--layer { rotate: 20deg; }',
    '.enc-art--breakout { --enc-art-skew-x: -5deg; }',
    '.enc-panel { -webkit-transform: rotate(20deg); }',
    '.enc-panel { rotate: 20deg; }',
    '.enc-sfx { rotate: -12deg; }',
    '.enc-balloon { --enc-sfx-rotation: -12deg; }',
    '.enc-panel { overflow: hidden; }',
    '.enc-panel--shaped { clip-path: polygon(0 0, 100% 0, 100% 100%); }',
    '.enc-panel { all: initial; }',
  ]) assert((await ownershipWarnings(code)).length > 0, code);
  assert.deepEqual(await ownershipWarnings('.enc-sfx { --enc-sfx-rotation: none; rotate: var(--enc-sfx-rotation); }'), []);
  assert.deepEqual(await ownershipWarnings(`
.enc-caption--narration { font-style: italic; }
.enc-caption--inverted { color: var(--enc-caption-ink, var(--enc-paper)); background: var(--enc-caption-background, var(--enc-ink)); border-color: var(--enc-caption-outline, var(--enc-paper)); }
.enc-caption--bottom-start { inset-block: auto var(--enc-caption-inset); inset-inline: var(--enc-caption-inset) auto; }
.enc-caption--flush { --enc-caption-inset: 0px; }
`), []);
  assert((await ownershipWarnings('.enc-caption--bottom-start { background: #000; }')).length > 0);
  assert((await ownershipWarnings('.enc-caption--narration { padding: 12px; }')).length > 0);
});

test('requires an explicit composition owner for effects and keyframe writes', async () => {
  for (const declaration of [
    'opacity: 0.5', 'filter: blur(2px)', 'backdrop-filter: blur(2px)',
    'mix-blend-mode: multiply', 'animation: enc-fade 1s', 'transition: transform 1s',
    'will-change: transform', 'scale: 2', 'translate: 10px', 'mask-image: none',
    'contain: paint', 'content-visibility: auto', 'container-type: inline-size', 'zoom: 0.5',
    'z-index: 5',
  ]) assert((await ownershipWarnings(`.enc-panel { ${declaration}; }`)).length > 0, declaration);
  assert((await ownershipWarnings('.enc-band { z-index: 1; }')).length > 0);
  assert((await ownershipWarnings('@keyframes enc-turn { to { transform: rotate(20deg); } }')).length > 0);
  // Approved M4 effect, atmosphere, parallax and non-colliding keyframe channels pass while transform/rotate/layout remain blocked.
  assert.deepEqual(await ownershipWarnings(`
.enc-effect { --enc-atmosphere-opacity: 1; overflow: hidden; opacity: var(--enc-atmosphere-opacity); z-index: 1; }
.enc-effect--rain { --enc-atmosphere-speed: 0.9s; animation: enc-atmosphere-rain var(--enc-atmosphere-speed) linear infinite; }
[data-enc-effect] { --enc-effect-duration: 0.6s; }
[data-enc-effect='rise'][data-enc-effect-state='armed'] { opacity: 0; translate: 0 var(--enc-effect-distance); }
[data-enc-parallax] { --_enc-parallax-x: 0px; --_enc-parallax-y: 0px; translate: var(--_enc-parallax-x, 0) var(--_enc-parallax-y, 0); }
[data-enc-parallax][data-enc-parallax-active] { will-change: translate; }
@keyframes enc-effect-shake { 50% { translate: 4px 0; } }
`), []);
  assert((await ownershipWarnings('.enc-effect { --enc-effect-duration: 1s; }')).length > 0);
  assert((await ownershipWarnings('.enc-effect { translate: 10px 20px; }')).length > 0);
  assert((await ownershipWarnings('.enc-effect--rain { width: 100%; }')).length > 0);
  assert((await ownershipWarnings('[data-enc-effect] { --enc-atmosphere-opacity: 0.5; }')).length > 0);
  assert((await ownershipWarnings('[data-enc-effect] { will-change: opacity; }')).length > 0);
  assert((await ownershipWarnings('[data-enc-effect] { width: 500px; }')).length > 0);
  assert((await ownershipWarnings('[data-enc-effect] { transform: translateY(10px); }')).length > 0);
  assert((await ownershipWarnings('[data-enc-parallax] { width: 500px; }')).length > 0);
  assert((await ownershipWarnings('[data-enc-parallax] { translate: 10px 20px; }')).length > 0);
  assert((await ownershipWarnings('[data-enc-effect][data-enc-parallax] { translate: 0 4px; }')).length > 0);
  assert((await ownershipWarnings('[data-enc-effect] { animation-composition: replace; }')).length > 0);
  assert((await ownershipWarnings('[data-enc-parallax] { transform: translateY(10px); }')).length > 0);
  assert((await ownershipWarnings('[data-enc-hidden] { width: 500px; }')).length > 0);
  assert((await ownershipWarnings('@keyframes enc-effect-bad { to { transform: rotate(10deg); } }')).length > 0);
  assert((await ownershipWarnings('@keyframes enc-effect-layout { to { width: 400px; } }')).length > 0);
});

test('keeps the print stage reset narrow and prevents generated disable bypasses', async () => {
  const code = `${stageReset} { transform: none !important; }`;
  assert.deepEqual(await ownershipWarnings(`@media print { ${code} }`), []);
  const slot = '[data-enc-enhanced] .enc-stage-slot';
  const size = 'zoom: min(1, tan(atan2(100cqw, var(--enc-design-width))))';
  assert.deepEqual(await ownershipWarnings(`@media print { ${slot} { container-type: inline-size; } ${slot} > .enc-page { ${size}; } }`), []);
  for (const invalid of [
    `${slot} > .enc-page { ${size}; }`,
    `@media print { ${slot} > .enc-page { zoom: 2; } }`,
    `@media print { ${slot} { container-type: size; } }`,
  ]) assert.ok((await ownershipWarnings(invalid)).length > 0);
  for (const invalid of [code, `@media screen { ${code} }`, `@media print, screen { ${code} }`]) {
    assert((await ownershipWarnings(invalid)).length > 0, invalid);
  }
  assert((await ownershipWarnings(`
/* stylelint-disable enc/property-ownership -- Attempt to bypass compiled checks. */
.enc-art--breakout { width: 50%; }
`)).length > 0);
});

test('ownership contracts do not restrict app-owned appearance experiments', async () => {
  assert.deepEqual(await sourceRules(`
.appearance-balloon {
  --appearance-opacity: 0.5;

  opacity: var(--appearance-opacity);
  transform: translateX(10px);
}
`, { path: resolve('apps/docs/styles/appearance.scss') }), []);
});

test('balloon shape modifiers own geometry only, independently of voice', async () => {
  assert.deepEqual(await compiledRules(`
.enc-balloon--shape-oval { --enc-balloon-shape: oval; }
.enc-balloon--shape-rounded-rectangle { --enc-balloon-shape: rounded-rectangle; }
`), []);
  for (const declaration of ['font-size: 40px', 'padding: 40px', '--enc-balloon-padding-inline: 64px', 'width: 100px', '--enc-balloon-x: 20px', 'border-radius: 50%']) {
    assert((await ownershipWarnings(`.enc-balloon--shape-cloud { ${declaration}; }`)).length > 0, declaration);
  }
});

test('the lettering text block owns its width input without granting shape modifiers text layout', async () => {
  assert.deepEqual(await compiledRules(`
.enc-balloon > .enc-balloon-text { --enc-balloon-text-width: 300px; width: var(--enc-balloon-text-width); }
`), []);
  assert((await ownershipWarnings('.enc-balloon--shape-oval { --enc-balloon-text-width: 300px; }')).length > 0);
  assert((await ownershipWarnings('.enc-balloon--shape-oval > .enc-balloon-text { --enc-balloon-text-width: 300px; }')).length > 0);
  assert((await ownershipWarnings('.enc-balloon--shape-oval > .enc-balloon-text { font-size: 12px; }')).length > 0);
  assert((await ownershipWarnings(':has(.enc-balloon--shape-oval) > .enc-balloon-text { font-size: 12px; }')).length > 0);
  assert((await ownershipWarnings(':not(.enc-theme-noir) > .enc-balloon { font-size: 12px; }')).length > 0);
  assert((await ownershipWarnings('.enc-balloon-text { --enc-panel-width: 300px; }')).length > 0);
});

test('planar cut layouts own cut tokens and gap without leaking into panels or themes', async () => {
  assert.deepEqual(await compiledRules(`
.enc-layout--cuts, .enc-layout--cuts-row, .enc-layout--cuts-column {
  --enc-cuts: none;
  --enc-cut-tilt: 8%;
  display: grid;
  grid-auto-rows: minmax(0, 1fr);
  position: relative;
  gap: var(--enc-gutter);
}
.enc-layout--cuts-row { --enc-cuts: 0% calc(50% - var(--enc-cut-tilt)), 100% calc(50% + var(--enc-cut-tilt)); }
.enc-panel { --enc-panel-region: auto; }
`), []);
  for (const invalid of [
    '.enc-layout--cuts { grid-area: a; }',
    '.enc-layout--cuts { clip-path: polygon(0 0, 100% 0, 100% 100%); }',
    '.enc-layout--cuts { overflow: hidden; }',
    '.enc-layout--cuts { --enc-panel-region: 2; }',
    '.enc-layout--cuts-row { --enc-grid-columns: 1fr 1fr; }',
    '.enc-layout--grid { --enc-cuts: 0% 30%, 100% 70%; }',
    '.enc-layout--grid { --enc-cut-tilt: 12%; }',
    '.enc-panel { --enc-cuts: 0% 30%, 100% 70%; }',
    '.enc-panel { --enc-cut-tilt: 12%; }',
    '.enc-panel--shaped { --enc-panel-region: 2; }',
    '.enc-theme-ink { --enc-cuts: none; }',
    '.enc-surface-paper { --enc-cut-tilt: 10%; }',
  ]) assert((await ownershipWarnings(invalid)).length > 0, invalid);
});

test('per-axis gutters, spine margins, panel bleed, curved shapes and balloon appearance tokens stay scoped', async () => {
  assert.deepEqual(await compiledRules(`
.enc-book {
  --enc-gutter-inline: 12px;
  --enc-gutter-block: 24px;
  --enc-page-margin-inner: 20px;
  --enc-page-margin-outer: 48px;
  --enc-balloon-shadow: none;
  --enc-balloon-fill-opacity: 1;
  --enc-balloon-align: center;
}
.enc-page { --enc-gutter-inline: 16px; --enc-page-margin-inner: 24px; }
.enc-band { --enc-gutter-block: 32px; }
.enc-panel--bleed-left { margin-left: -40px; }
.enc-panel--bleed { margin: -40px; }
.enc-panel--shape-circle { --enc-panel-shape: circle(closest-side at 50% 50%); clip-path: var(--enc-panel-shape); }
.enc-panel--shape-ellipse { --enc-panel-shape: ellipse(50% 50% at 50% 50%); clip-path: var(--enc-panel-shape); }
.enc-panel--shape-rounded { --enc-panel-radius: 24px; --enc-panel-shape: inset(0 round var(--enc-panel-radius)); clip-path: var(--enc-panel-shape); }
.enc-balloon {
  --enc-balloon-fit: auto;
  --enc-balloon-height: auto;
  --enc-balloon-vertical-align: normal;
  box-shadow: var(--enc-balloon-shadow, none);
}
.enc-balloon-shape {
  fill-opacity: var(--enc-balloon-fill-opacity, 1);
  filter: var(--_enc-balloon-shadow-override, var(--_enc-balloon-filter, none));
}
`), []);
  for (const invalid of [
    '.enc-panel { --enc-gutter-inline: 16px; }',
    '.enc-balloon { --enc-gutter-block: 24px; }',
    '.enc-surface-paper { --enc-gutter-inline: 16px; }',
    '.enc-theme-ink { --enc-page-margin-inner: 20px; }',
    '.enc-format--manga { --enc-page-margin-outer: 48px; }',
    '.enc-balloon { --_enc-stage-pad-top: 10px; }',
    '.enc-panel--bleed-left { width: 100%; }',
    '.enc-panel--bleed-left { margin: -40px; }',
    '.enc-panel--bleed-top { margin-bottom: -40px; }',
    '.enc-panel--shape-circle { clip-path: circle(50%); }',
    '.enc-panel--shape-circle { --enc-panel-radius: 24px; }',
    '.enc-panel--shape-rounded { width: 400px; }',
    '.enc-balloon { filter: drop-shadow(0 4px 8px black); }',
    '.enc-balloon-shape { filter: blur(4px); }',
    '.enc-surface-paper { --enc-balloon-shadow: 0 4px 8px black; }',
  ]) assert((await ownershipWarnings(invalid)).length > 0, invalid);
});

test('messaging thread tokens, placement overlay and sender modifiers stay scoped', async () => {
  assert.deepEqual(await compiledRules(`
.enc-messages {
  --enc-paragraph-indent: 0;
  --enc-messages-gap: 10px;
  --enc-message-radius: 18px;
  display: flex;
  flex-direction: column;
}
.enc-messages--overlay {
  --enc-messages-padding: 0px;
  position: absolute;
  inset-inline-start: var(--enc-messages-x);
  inset-block-start: var(--enc-messages-y);
  z-index: 2;
  width: var(--enc-messages-width);
}
.enc-message--received {
  align-self: flex-start;
  color: var(--enc-ink);
  background: var(--enc-paper);
  border-color: var(--enc-ink);
  border-end-start-radius: var(--enc-message-tail-radius);
}
.enc-message--sent {
  align-self: flex-end;
  color: var(--enc-ink);
  background: var(--enc-parchment);
  border-color: var(--enc-ink);
  border-end-end-radius: var(--enc-message-tail-radius);
}
`), []);
  for (const invalid of [
    '.enc-messages--overlay { display: grid; }',
    '.enc-messages--overlay { z-index: 99; }',
    '.enc-message--sent { width: 50%; }',
    '.enc-message--received { position: absolute; }',
    '.enc-panel { --enc-messages-gap: 12px; }',
    '.enc-balloon { --enc-message-radius: 12px; }',
    '.enc-theme-ink { --enc-messages-gap: 12px; }',
    '.enc-surface-paper { --enc-message-radius: 12px; }',
  ]) assert((await ownershipWarnings(invalid)).length > 0, invalid);
});

test('sticky notes, email, social post, inset zoom and action lines respect ownership boundaries', async () => {
  assert.deepEqual(await compiledRules(`
.enc-note {
  --enc-note-rotation: -1.5deg;
  rotate: var(--enc-note-rotation);
}
.enc-note--overlay {
  position: absolute;
  inset-inline-start: var(--enc-note-x);
  inset-block-start: var(--enc-note-y);
  z-index: 2;
  width: var(--enc-note-width);
}
.enc-email--overlay {
  position: absolute;
  inset-inline-start: var(--enc-email-x);
  inset-block-start: var(--enc-email-y);
  z-index: 2;
}
.enc-post--overlay {
  position: absolute;
  inset-inline-start: var(--enc-post-x);
  inset-block-start: var(--enc-post-y);
  z-index: 2;
}
.enc-band--safe { position: absolute; inset: 20px; }
.enc-panel--clip { overflow: clip; }
.enc-panel--inset {
  clip-path: var(--enc-panel-shape);
  --enc-panel-z: 2;
  position: absolute;
  inset-inline-start: var(--enc-panel-x, 0);
  inset-block-start: var(--enc-panel-y, 0);
  z-index: var(--enc-panel-z);
  outline: 4px solid var(--enc-canvas-bg);
}
.enc-zoom-callout {
  --enc-zoom-stroke: var(--enc-ink);
  position: absolute;
  inset: 0;
  z-index: 1;
  overflow: visible;
}
.enc-effect--speed-lines {
  --enc-atmosphere-opacity: 0.45;
  animation: enc-atmosphere-speed-lines 0.9s linear infinite;
}
.enc-effect--focus-lines {
  --enc-atmosphere-opacity: 0.42;
  animation: enc-atmosphere-focus-lines 1.8s ease-in-out infinite alternate;
}
`), []);
  for (const invalid of [
    '.enc-note--overlay { z-index: 99; }',
    '.enc-email--overlay { display: grid; }',
    '.enc-post--overlay { padding: 12px; }',
    '.enc-band--safe { width: 40%; }',
    '.enc-panel--clip { overflow: hidden; }',
    '.enc-panel--clip { rotate: 10deg; }',
    '.enc-panel--inset { clip-path: circle(); }',
    '.enc-panel--inset { width: 40%; }',
    '.enc-panel { --enc-note-rotation: 2deg; }',
    '.enc-panel { --enc-zoom-stroke: red; }',
    '.enc-balloon { --enc-email-padding: 12px; }',
    '.enc-balloon { --enc-post-radius: 8px; }',
    '.enc-effect--speed-lines { z-index: 5; }',
    '.enc-effect--focus-lines { width: 50%; }',
  ]) assert((await ownershipWarnings(invalid)).length > 0, invalid);
});

test('multi-column prose modifier owns column layout tokens and properties only', async () => {
  assert.deepEqual(await compiledRules(`
.enc-prose--columns {
  --enc-prose-columns: 2;
  --enc-prose-column-width: 28ch;
  --enc-prose-column-gap: 48px;
  --enc-prose-column-rule: none;
  columns: var(--enc-prose-column-width) var(--enc-prose-columns);
  column-gap: var(--enc-prose-column-gap);
  column-rule: var(--enc-prose-column-rule);
  orphans: 2;
  widows: 2;
}
`), []);
  for (const invalid of [
    '.enc-prose--columns { color: black; }',
    '.enc-prose--columns { max-width: 80ch; }',
    '.enc-panel { --enc-prose-columns: 2; }',
  ]) assert((await ownershipWarnings(invalid)).length > 0, invalid);
});

test('balloon groups own lettering placement, tail controls and the lettering layer', async () => {
  assert.deepEqual(await compiledRules(`
.enc-balloon-group { --enc-balloon-x: 10%; --enc-balloon-tail-length: 32px; z-index: 2; }
.enc-page > .enc-balloon-group { z-index: 3000; }
.enc-balloon:hover { z-index: 3001; }
`), []);
  for (const declaration of ['z-index: 2000', '--enc-panel-width: 10%', 'transform: scale(2)']) {
    assert((await ownershipWarnings(`.enc-balloon-group { ${declaration}; }`)).length > 0);
  }
});
