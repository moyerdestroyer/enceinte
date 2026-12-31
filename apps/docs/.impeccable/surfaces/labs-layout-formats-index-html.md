---
version: 1
slug: "labs-layout-formats-index-html"
primary_target: "labs/layout/index.html#formats"
related_targets: []
---

# Page format comparison

Read mode. Extend Layout Lab with a source-visible comparison of the technical design's optional ratios, explicit heights, natural flow and true spreads. Inherit the existing docs composition and controls; no new visual identity or artwork.

## Direction contract

THESIS: Compare the same crop chart at one authored width so page ratio and reader presentation are visibly distinct.

OWN-WORLD: Existing slate documentation, blue links and system type surround Ink/Night specimens using the existing MIT crop chart. No new raster assets.

STORY: Inspect seven named ratios, read how explicit height overrides ratio, then compare natural flow with one shared panoramic spread. Ordinary links and source disclosures work without JavaScript.

FIRST VIEWPORT: The existing docs header and compact title lead into the ratio comparison. Three columns on wide screens become two on narrow screens; only the host gallery rearranges, while each authored page scales uniformly.

FORM: Code-led local extension of Layout Lab's comparison grammar under new-work's "Extend an existing surface" path; seed: none (pinned by existing DESIGN.md and the implemented labs, not a new user concept choice). Project instruction: "Develop specimens directly in HTML and Sass." No new controls; viewport resizing demonstrates uniform fitting, and native disclosures expose authored source.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

Scope: format modifiers own only preferred ratio. Explicit height wins; no format means natural flow. A landscape page stays one book width; a true spread is two. Print profiles, trim/safe area/bleed and page navigation remain open. Preserve the existing homepage work and Squad of Four scene geometry.

## Finish record

2026-12-02: independent finish review disposition **ship** for the desktop/mobile format comparison, with no material fixes. The documentation review confirmed that the extension preserves the incumbent palette, type and authored-geometry rules; the brief's surface description was clarified to Ink/Night. Existing design-sidecar drift remains untouched.

Validation: `npm run check` passed, including all seven selectors in compiled CSS and both packed-consumer Sass paths. `npm run test:browser` passed all 119 tests with existing visual baselines unchanged. Six new format tests cover three scales, inherited ratios and local opt-out, explicit dimensions, flow/absolute overlays, spread scale, refresh/teardown and actual JS-disabled stylesheet loading. Native disclosures were exercised in the live browser. The first-viewport checks passed at 1440×900 and 390×844; both full-page captures were inspected. No new raster assets or Squad of Four composition changes were made. M1 remains open under the roadmap's recorded remaining gates.
