---
version: 1
slug: "labs-layout-rows-index-html"
primary_target: "labs/layout/index.html#rows"
related_targets: []
---

# Common panel rows

Scope: Layout Lab study at labs/layout/rows/. Mode: Read. Extend the existing specimen book. The original local experiment has now graduated to the creator-reviewed public row/column presets through the composition milestone.

## Direction contract

THESIS: Show the twelve basic combinations of four horizontal arrangements and three height shares on actual image panels; names describe independent axes.

OWN-WORLD: Keep the light slate docs, blue native controls and system typography. A real Ink page contains neutral vector crop charts and selectable lettering. No new visual identity or raster assets.

STORY: Compare full width, 50/50, 25/75 and 75/25 independently in two rows; change height share, gutter, image fit and reader width. Inspect source, public preset ownership and exact authored dimensions. Keep docs controls and authored sample dimensions app-owned.

FIRST VIEWPORT: Inherited header, concise title and explanation, then a complete fixed-stage reader beside native controls on desktop. Mobile shows the stage before controls, with an anchor directly to the controls. An unscaled status explains the proportions.

FORM: Code-led local extension; seed: none (pinned). User requested “a full width image, and 2 side by side images” at “25% of page, 50%, 75%” and “25/75” or “75/25” splits. Signature interaction: change row and column fractions independently while the page remains one fixed stage. Crop changes never resize panels.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

User confirmed “Yes—divide the usable space”: percentages divide the fixed page space after padding and gutters so complementary rows fit exactly. After reviewing the three-strategy comparison, the user answered “Use these names” for the public grid/fraction and panel-dimension/alignment API. Row and column classes now come from the package. Publication and chapter routes are unchanged. SVG crop chart is an original generic MIT diagram, with provenance beside it.

## Finish record

2026-12-01: independent finish review disposition **ship**, with no material findings or recaptures required. Reviewer opened full-page desktop (1440×900 viewport) and mobile (390×844 viewport) captures and reviewed implementation, geometry tests and provenance. First-viewport checks passed: 61%/68% of the stage visible, controls anchor present and functional. Percentages were supplied by the user. Manual interaction also verified opposite unequal splits at equal row heights with Contain fitting.

`npm run check` passed, including the packed consumer; all 48 browser tests passed. New tests verify all twelve row combinations at desktop/mobile sizes, gutter budgeting, independent image fit, static authoring and teardown. DESIGN.md records validation without changing visual tokens. SCSS-ARCHITECTURE.md owns the local naming experiment and fixed-height limit; SPECIMEN-BOOK.md links the study. The neutral SVG has original MIT provenance beside it; no shipping raster was added.

Promotion record: the subsequent composition milestone replaced local row/column classes with the accepted public presets, preserving the same geometry. All twelve combinations remain covered by rows.spec.ts; the full suite now passes 60 browser tests. See labs-layout-composition-index-html.md for the shared panel contract, independent fixture and finish review.

The static detector's flat-type-hierarchy warning was suppressed only for this route after browser measurements confirmed body 16px, section headings 24px and page title 48px. Advisory raw-black skip-link color and em-dash counts are static-analysis artifacts: the actual link is blue and CSS custom-property/class syntax supplies the double hyphens. Existing sidecar drift remains outside this task.
