---
version: 1
slug: "labs-layout-composition-index-html"
primary_target: "labs/layout/index.html#composition"
related_targets: []
---

# Layout strategies

Scope: Layout Lab comparison of rows, spanning grids and freeform diagonal panels, followed by a small public API and behavior-preserving Squad of Four adoption. Read mode; inherit the existing docs interface and Ink specimens.

## Direction contract

THESIS: One semantic panel model supports several independent layout strategies. Show shared image content in three real authored stages and annotate ownership rather than treating rows as mandatory structure.

OWN-WORLD: Light slate documentation, blue system-font controls, actual Ink lettering, and the existing MIT SVG crop chart. Geometry remains native HTML/CSS/SVG, without new raster assets or a new identity.

STORY: Compare row fractions, a panel spanning rows/columns, and the shared diagonal reference. Inspect source and candidate names; narrow the readers and switch enhancement without reflow. Review the names before migrating the local row API.

FIRST VIEWPORT: Existing header, compact title and navigation precede the first stage. Each authored plate sits beside an unscaled ownership key on desktop; mobile stacks its key and preserves the complete fixed stage. Native width/lifecycle controls apply only to these three readers.

FORM: Code-led extension; seed: none (pinned). User's active goal explicitly requests three comparable studies, shared diagonal geometry, public API extraction and adoption in Squad of Four while preserving creator-authored intent. The supplied references pin the topology, not assets to redistribute. Named interactions are shared reader width and reversible enhancement; no motion is required.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

Keep the existing chapter route and story/assets intact. Pretext is not a prerequisite or included in this milestone. Validate geometry independently at multiple scales, including normal distance across the diagonal gutter, frame coverage over images, safe captions, semantic order, static content and exact teardown. Review candidate names on the working studies before replacing row-study classes.

## Accepted names and validation

The creator reviewed the working annotated comparison and answered **“Use these names”** before migration: enc-layout--grid with local --enc-grid-columns/rows/areas inputs; columns-full/50-50/25-75/75-25 and rows-25-75/50-50/75-25 presets; --enc-panel-ratio; enc-panel--align-left/center/right. Existing freeform and polygon names remain. Row/column layout classes are now public exports; docs classes own only interface and authored study geometry.

## Finish record

2026-12-01: independent finish review disposition **ship**, with no material findings or recaptures required. Reviewer opened the full comparison at desktop/mobile and the existing chapter at desktop/mobile, and reviewed source, public API, isolated fixture, tests and documentation. The first-viewport checks passed at both sizes. No visual identity, font/color system or story content changed; no new raster assets were added.

Completion evidence:

- Contract: SCSS-ARCHITECTURE.md records stage/group/layout/bounds/shape/frame/artwork/lettering ownership, local defaults and supported limits; tech-design.md records the accepted vocabulary.
- Comparable studies: row, spanning-grid and shared-diagonal plates use the same MIT crop chart and expose source and ownership annotations. The common-row controls consume the public presets.
- Geometry gate: fixtures/composition.html consumes only public package exports and its own authored Sass. Tests cover 1000/600/400px, exact tracks and scroll footprints, a true 24px normal diagonal gutter, safe/selectable captions and semantic order, frame border-box alignment/layering, fractional bounds, 0/8px borders, nested defaults, independent readers and exact teardown. Static fallback remains scrollable at narrow widths.
- Package gate: npm run check passed, including source/generated selector lint, types, 36 unit tests, lint-policy checks, app builds and packed-artifact verification of the new selectors/tokens through compiled CSS and both Sass imports.
- Browser gate: npm run test:browser passed all 60 tests, including existing visual baselines without regeneration. The composition suite also passed after adding the final narrow no-JavaScript scroll assertion.
- Integration: Squad of Four's existing page uses public width/ratio/alignment while preserving its pre-migration measured panel boxes, image focal positions, captions, assets and /chapters/01/ URL.

Detector triage: browser measurements confirmed 48px title, 24px sections and 16px body. A route-scoped flat-type-hierarchy suppression records that the static scanner misses Sass imported through TypeScript. No visual fix was needed; all other rules stay enabled. Advisory black skip-link color and double-hyphen counts reflect the same missing CSS and literal code examples. Pre-existing design sidecar drift was not repaired.
