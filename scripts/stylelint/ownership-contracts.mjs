// Framework-only contracts, checked after Sass expansion. Keep responsibilities
// here and their rationale in SCSS-ARCHITECTURE.md; these are not CSS API exports.
export const classNamePattern = '[a-z][a-z0-9]*(?:-[a-z0-9]+)*(?:--[a-z0-9]+(?:-[a-z0-9]+)*)?';
export const tokenNamePattern = '[a-z][a-z0-9]*(?:-[a-z0-9]+)*';

const properties = (...names) => new Set(names);
const grid = properties(
  'display', 'gap', 'min-width', 'min-height', 'grid-template',
  'grid-template-columns', 'grid-template-rows', 'grid-template-areas',
  '--enc-grid-columns', '--enc-grid-rows', '--enc-grid-areas',
);
const cuts = properties(
  'display', 'grid-auto-rows', 'grid-template-rows', 'grid-template-columns',
  'position', 'gap', 'min-width', 'min-height',
  '--enc-cuts', '--enc-cut-tilt',
);
const alignment = properties('margin-left', 'margin-right', 'margin-inline');

export const modifierContracts = new Map([
  ['enc-band--safe', properties('position', 'inset')],
  ['enc-panel--clip', properties('overflow')],
  ['enc-band--absolute', properties(
    '--enc-band-z', 'position', 'inset-inline-start', 'inset-block-start', 'z-index',
  )],
  ['enc-panel--absolute', properties(
    '--enc-panel-z', 'position', 'inset-inline-start', 'inset-block-start', 'z-index',
  )],
  ['enc-panel--full', properties(
    '--enc-panel-z', 'position', 'inset', 'width', 'height', 'z-index',
  )],
  ['enc-panel--inset', properties(
    '--enc-panel-z', 'position', 'inset-inline-start', 'inset-block-start', 'z-index',
    'outline', 'box-shadow', 'clip-path',
  )],
  ['enc-panel--shaped', properties('clip-path', '--enc-panel-shape')],
  ['enc-panel--shape-circle', properties('clip-path', '--enc-panel-shape')],
  ['enc-panel--shape-ellipse', properties('clip-path', '--enc-panel-shape')],
  ['enc-panel--shape-rounded', properties('clip-path', '--enc-panel-shape', '--enc-panel-radius')],
  ...['left', 'center', 'right'].map((edge) => [`enc-panel--align-${edge}`, alignment]),
  ['enc-panel--bleed', properties('margin')],
  ['enc-panel--bleed-inline', properties('margin-right', 'margin-left')],
  ['enc-panel--bleed-block', properties('margin-top', 'margin-bottom')],
  ['enc-panel--bleed-top', properties('margin-top')],
  ['enc-panel--bleed-right', properties('margin-right')],
  ['enc-panel--bleed-bottom', properties('margin-bottom')],
  ['enc-panel--bleed-left', properties('margin-left')],
  ['enc-art--fill', properties('width', 'height')],
  ['enc-art--flow', properties('height')],
  ['enc-art--layer', properties(
    '--enc-art-crop', '--enc-art-x', '--enc-art-y', '--enc-art-width', '--enc-art-height',
    '--enc-art-scale', '--enc-art-scale-x', '--enc-art-scale-y',
    '--enc-art-skew-x', '--enc-art-skew-y', '--enc-art-rotation', '--enc-art-origin',
    'position', 'inset-inline-start', 'inset-block-start', 'width', 'height',
    'transform-origin', 'transform',
  )],
  ['enc-art--breakout', properties('z-index')],
  ['enc-balloon--breakout', properties('z-index')],
  ...['cover', 'contain', 'stretch', 'none'].map((fit) => [`enc-fit-${fit}`, properties('object-fit')]),
  ['enc-layout--freeform', properties('position')],
  ...['cuts', 'cuts-row', 'cuts-column'].map((layout) => [`enc-layout--${layout}`, cuts]),
  ...[
    'grid', 'grid-2x2', 'hero-top', 'split-vertical', 'columns-full',
    'columns-50-50', 'columns-25-75', 'columns-75-25',
    'rows-25-75', 'rows-50-50', 'rows-75-25',
  ].map((layout) => [`enc-layout--${layout}`, grid]),
  ['enc-balloon--whisper', properties('--enc-balloon-dash', 'font-size', 'font-style', 'line-height')],
  ...['oval', 'rounded-rectangle', 'capsule', 'cloud', 'burst', 'angular']
    .map((shape) => [`enc-balloon--shape-${shape}`, properties('--enc-balloon-shape')]),
  ['enc-balloon--shout', properties('--enc-balloon-padding-block', '--enc-balloon-padding-inline', 'font-size', 'font-weight', 'line-height')],
  ['enc-balloon--thought', properties('--enc-balloon-padding-block', '--enc-balloon-padding-inline')],
  ['enc-balloon--electronic', properties('--enc-balloon-padding-block', '--enc-balloon-padding-inline', 'font-family')],
  ['enc-caption--floating', properties('padding', 'color', 'font-size', 'line-height', 'background', 'border', 'box-shadow')],
  ['enc-caption--literary', properties('font-family', 'text-transform')],
  ['enc-caption--narration', properties('font-style')],
  ['enc-caption--inverted', properties('color', 'background', 'border-color')],
  ...['top-start', 'top-end', 'bottom-start', 'bottom-end']
    .map((corner) => [`enc-caption--${corner}`, properties('inset-block', 'inset-inline')]),
  ...['top', 'bottom']
    .map((edge) => [`enc-caption--${edge}`, properties('inset-block', 'inset-inline', 'width')]),
  ['enc-caption--flush', properties('--enc-caption-inset')],
  ...['comic', 'graphic-novel', 'manga', 'a4', 'square', 'landscape', 'webtoon']
    .map((format) => [`enc-format--${format}`, properties('--enc-page-ratio')]),
  ['enc-prose--novel', properties('--enc-paragraph-indent', '--enc-paragraph-gap')],
  ['enc-prose--editorial', properties('--enc-paragraph-indent', '--enc-paragraph-gap')],
  ['enc-prose--columns', properties(
    '--enc-prose-columns', '--enc-prose-column-width', '--enc-prose-column-gap', '--enc-prose-column-rule',
    'columns', 'column-count', 'column-width', 'column-gap', 'column-rule', 'orphans', 'widows',
  )],
  ['enc-messages--overlay', properties(
    '--enc-messages-padding', 'position', 'inset-inline-start', 'inset-block-start',
    'z-index', 'width', 'max-width',
  )],
  ['enc-message--received', properties('align-self', 'color', 'background', 'border-color', 'border-end-start-radius')],
  ['enc-message--sent', properties('align-self', 'color', 'background', 'border-color', 'border-end-end-radius')],
  ['enc-note--overlay', properties(
    'position', 'inset-inline-start', 'inset-block-start', 'z-index', 'width', 'max-width',
  )],
  ['enc-note--tape', properties(
    'content', 'position', 'inset-block-start', 'inset-inline-start',
    'width', 'height', 'margin-inline-start', 'background', 'border', 'pointer-events',
  )],
  ['enc-email--overlay', properties(
    'position', 'inset-inline-start', 'inset-block-start', 'z-index', 'width', 'max-width',
  )],
  ['enc-post--overlay', properties(
    'position', 'inset-inline-start', 'inset-block-start', 'z-index', 'width', 'max-width',
  )],
  ['enc-reader--endless', properties('--enc-page-gap')],
  ...[
    'rain', 'snow', 'motes', 'sunbeams', 'mist', 'vignette', 'halftone', 'lightning',
    'speed-lines', 'focus-lines',
  ].map((preset) => [`enc-effect--${preset}`, properties(
    '--enc-atmosphere-opacity', '--enc-atmosphere-speed', '--enc-atmosphere-angle',
    '--enc-atmosphere-color', '--enc-atmosphere-size', '--enc-atmosphere-mask',
    'background', 'background-image', 'background-size',
    'opacity', 'mix-blend-mode', 'mask-image',
    'animation', 'animation-duration',
  )]),
]);

export const colorTokens = properties(
  '--enc-canvas-bg', '--enc-graphite', '--enc-stone',
  '--enc-paper', '--enc-parchment', '--enc-ink', '--enc-text', '--enc-muted',
  '--enc-accent', '--enc-panel-background', '--enc-panel-border-color',
);

// Theme switches must preserve inherited book geometry.
export const themeTokens = properties(
  ...colorTokens,
  '--enc-balloon-shadow', '--enc-balloon-fill-opacity', '--enc-balloon-align',
  '--enc-caption-border', '--enc-caption-radius', '--enc-caption-shadow', '--enc-caption-align',
  ...['lettering', 'prose', 'display', 'handwritten', 'mono', 'sans'].map((role) => `--enc-font-${role}`),
  ...['dialogue', 'whisper', 'shout', 'caption', 'annotation', 'sfx', 'display']
    .flatMap((role) => [`--enc-${role}-size`, `--enc-${role}-leading`]),
);

export const bookPageDefaults = properties(
  '--enc-design-width', '--enc-gutter', '--enc-gutter-inline', '--enc-gutter-block',
  '--enc-panel-border', '--enc-panel-radius',
  '--enc-page-margin', '--enc-page-margin-inner', '--enc-page-margin-outer', '--enc-page-bleed',
  '--enc-balloon-padding', '--enc-balloon-padding-block', '--enc-balloon-padding-inline',
  '--enc-balloon-radius', '--enc-balloon-tail-style', '--enc-balloon-tail-width',
  '--enc-balloon-tail-curve', '--enc-balloon-tail-length', '--enc-balloon-bridge-width',
  '--enc-balloon-hover-scale', '--enc-balloon-hover-shadow',
  '--enc-balloon-hover-duration', '--enc-balloon-hover-origin',
);

export const localTokenOwners = new Map([
  ['panel', /^enc-panel(?:--|$)/],
  ['band', /^enc-band(?:--|$)/],
  ['art', /^enc-art(?:--|$|-frame$)/],
  ['balloon', /^enc-balloon(?:--|$|-group$|-text$|-shape$|-rail$)/],
  ['caption', /^enc-caption(?:--|$)/],
  ['sfx', /^enc-sfx(?:-svg)?$/],
  ['halo', /^enc-panel-halo$/],
  ['grid', /^enc-layout--/],
  ['gutter', /^enc-(?:page|spread|band)$/],
  ['cut', /^enc-layout--cuts(?:-|$)/],
  ['cuts', /^enc-layout--cuts(?:-|$)/],
  ['page', /^enc-(?:page|spread|format--(?:comic|graphic-novel|manga|a4|square|landscape|webtoon))$/],
  ['stage', /^enc-(?:page|spread)$/],
  ['spread', /^enc-reader$/],
  ['reader', /^enc-reader(?:--|$)/],
  ['prose', /^enc-prose(?:--|$)/],
  ['paragraph', /^enc-(?:prose(?:--|$)|document$|messages$|note$|email$|post$)/],
  ['document', /^enc-document$/],
  ['messages', /^enc-messages(?:--|$)/],
  ['message', /^enc-(?:messages$|message(?:--|$|-meta$))/],
  ['note', /^enc-note(?:--|$)/],
  ['email', /^enc-email(?:--|$)/],
  ['post', /^enc-post(?:--|$)/],
  ['zoom', /^enc-zoom-callout$/],
  ['lettering', /^enc-(?:balloon|caption|sfx)(?:--|$)/],
  ['atmosphere', /^enc-effect(?:--|$)/],
  ['effect', null],
  ['parallax', null],
]);

export const attributeContracts = new Map([
  ['data-enc-effect', properties(
    '--enc-effect-duration', '--enc-effect-delay', '--enc-effect-distance', '--enc-effect-intensity',
    'opacity', 'translate', 'scale', 'filter',
    'mask-image', 'mask-size', 'mask-position', 'mask-repeat',
    'transition', 'animation', 'animation-composition',
  )],
  ['data-enc-effect-children', properties(
    '--enc-effect-stagger', '--enc-effect-duration', '--enc-effect-delay',
    '--enc-effect-distance', '--enc-effect-intensity',
  )],
  ['data-enc-parallax', properties(
    '--enc-parallax-range', '--_enc-parallax-x', '--_enc-parallax-y',
    'translate', 'will-change',
  )],
]);

// Transform, stacking, containment, clipping, motion and compositing writes
// require an explicit composition owner (see paintOwner in property-ownership.mjs).
export const guardedProperties = /^(?:all|z-index|transform(?:-.*)?|rotate|scale|translate|offset(?:-.*)?|perspective(?:-.*)?|opacity|filter|backdrop-filter|mix-blend-mode|isolation|contain|content-visibility|container(?:-.*)?|view-transition-name|zoom|clip(?:-path)?|mask(?:-.*)?|overflow(?:-[xy]|-block|-inline)?|animation(?:-.*)?|transition(?:-.*)?|will-change)$/;

export const composedArtTransform = 'rotate(var(--enc-art-rotation))skew(var(--enc-art-skew-x),var(--enc-art-skew-y))scale(calc(var(--enc-art-scale)*var(--enc-art-scale-x)),calc(var(--enc-art-scale)*var(--enc-art-scale-y)))';
