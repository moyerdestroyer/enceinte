# Enceinte product context

<!-- impeccable:product-schema 1 -->

## Platform

web

## Product and audience

Enceinte is an HTML-native framework for digital comics and illustrated reading, serving authors and web developers. Its living specimen book combines an opening origin comic, working component studies, typography specimens and experimental storytelling surfaces across six labs. Documentation grows directly from these studies.

The source technical model is tech-design.md, with the Ink and mixed-format revision adopted in DESIGN.md. Milestones M0 through M4 and the M5 technical release gates are implemented and verified in the 0.1.0 preview candidate (first npm publication remains unscheduled); optional post-roadmap capabilities remain gated by real specimen proofs.

## Confirmed decisions

- One publishable framework (`packages/enceinte`) and one private documentation workspace (`apps/docs`) live in this repository. External comic projects live outside this repository and consume `enceinte` exclusively through its public exports. The specimen book and six labs build as a static site for GitHub Pages.
- TypeScript, Dart Sass, Vite, Vitest, Playwright and GitHub Actions; plain HTML, static sites and no database.
- Enceinte is a JavaScript/Sass framework: HTML preserves narrative content, CSS/tokens own authored styling, and scoped JavaScript (`createReader()`) supplies reader presentation, Pretext text layout/balancing and enhanced SVG geometry. All balloons render through one shared six-silhouette SVG geometry model with single/multi-tail splicing, compound fusion/bridging, automatic sizing from native text widths and Pretext line balancing, contour float rails (`--enc-balloon-fit`) and optical vertical centering; `enceinte/lettering` provides read-only `rich-inline` and contour-aware width diagnostics.
- Fixed comic design width, preserved panel geometry and continuous reading by default. Standalone literary prose reflows at 19px. Mixed and prose-only publications are first-class, without forcing paragraphs onto comic pages.
- Ink is the default authored theme: warm dark surfaces, Paper/Parchment variants and six typography roles. Theme, surface and storytelling format are independent. Literary is a format, not a separate theme.
- Bundle the licensed DeevadHand, Alegreya, Kalam, IBM Plex Mono and IBM Plex Sans font files locally. DeevadHand is provisional for lettering/display; Komika comparisons await licensing verification.
- First-party framework code, documentation prose, lab examples, fixtures and origin comic artwork are licensed under [MITNC-1.0](LICENSE) (`SPDX-License-Identifier: LicenseRef-MITNC-1.0`). Bundled third-party fonts (SIL OFL 1.1) and Pretext (MIT + upstream notices) retain their own upstream licenses, and external comic projects retain separate rights.
- Develop the framework itself through a real specimen book, starting at unpublished version 0.0.1. Use six labs: Layout, Lettering, Editorial, Motion, Theme and Reader. Capabilities originate in a visual or composition question, then receive reusable implementations and isolated proofs.
- Build specimens directly in HTML and Sass. Skip intermediary UI mockup tools. Image generation remains useful for artistic direction, sample illustrations and visual references, with asset provenance recorded separately from the working page.

## Positioning

Enceinte treats ordinary semantic HTML and CSS custom properties as the comic authoring format, with scoped JavaScript (`createReader()`) supplying reader presentation and design-space SVG geometry around live, selectable text. Unlike rasterized webtoon image dumps or canvas-only comic editors, a publication keeps fixed authored stage proportions under uniform scaling, reflows standalone prose at 19px, and restores its source DOM exactly on teardown.

## Operating Context

Authors and evaluators work locally in Node 24+ with TypeScript, Dart Sass and Vite. Development moves between the six source-visible labs (`apps/docs/labs`) and isolated HTML/Sass fixtures (`fixtures/`). Validation runs through Stylelint (including compiled property-ownership rules), Vitest, Playwright across Chromium, Firefox and focused WebKit, and an isolated packed-consumer check before any package or GitHub Pages release.

## Evidence on Hand

- The working 0.1.0 package and six labs in `apps/docs/labs`, including the origin fable on the specimen homepage (`apps/docs/index.html`).
- Isolated HTML/Sass regression fixtures in `fixtures/` proving geometry, planar cuts, lettering, contour wrapping, breakout hoisting, host themes, formats, trim/bleed and media/effects independently of docs styling.
- The local synthetic benchmark measuring reader operations across 100 and 500 stages. No external customer testimonials or published production deployments exist; future work must not fabricate them.

## Product Principles

1. Authored HTML preserves selectable text and semantic reading order without depending on motion or sound; JavaScript (`createReader()`) is required for reader presentation.
2. Fixed comic geometry and reflowing prose keep distinct, explicit scaling contracts.
3. Theme, surface, and storytelling format vary independently.
4. Generalize capabilities through lab studies and isolated fixtures before promising them as public API.
5. Keep story, assets, and creative licensing strictly outside the publishable framework.

## Implemented prototype scope

A buildable 0.1.0 package with compiled CSS (`enceinte/style.css`), ESM, optional `enceinte/lettering` measurement, `enceinte/vite` font- and Pretext-notice integration, declarations and Sass; a source-visible specimen book with six working labs; lint (including compiled `enc/property-ownership`), type, unit, Chromium/Firefox browser, focused WebKit browser, visual and packed-artifact checks. Layout covers grids, fractions, freeform, planar diagonal cuts, per-axis gutters, spread spine margins, edge bleed, polygon/curved panel shapes, inset/zoom callouts (`.enc-panel--inset`, `data-enc-callout`), page formats, trim/bleed, 2D layered artwork transforms, page types and bounded breakout hoisting. Lettering covers six silhouettes, automatic width sizing (`--enc-balloon-aspect`), contour float rails, public appearance tokens, 360° single/multi-tail splicing, compound balloons, caption voices/edge placement and conservative Pretext fitting. Editorial and Theme cover reflowing 19px prose, in-story documents (`.enc-document`, `.enc-messages`, `.enc-note`, `.enc-email`, `.enc-post`), Ink/Noir and Night/Paper/Parchment surfaces. Motion and Reader cover viewport/stage/manual effects, atmospheric overlays (including `--speed-lines` and `--focus-lines`), scroll parallax, visible-only looping video, reduced-motion controls, continuous, continuous-spread, page, spread and panel modes, zoom presets, LTR/RTL navigation and hash deep links.

## Interface scope

The specimen book provides a clean, readable documentation interface. Real HTML specimens lead, with native authoring controls and visible initial source. Working package features and local lab experiments are distinguished, and host documentation controls remain visually independent of authored Ink palettes and typography.

## Open decisions

Custom domain vs. default GitHub Pages URL; package ownership and first npm publication. The registry returned E404 for enceinte on 2026-12-01; the name is not reserved.

## Public learning surface

The six labs are the user-facing documentation: practical compositions, source HTML/CSS and brief explanations live together. Keep installation and a minimal example in the package README; do not develop parallel guides or a separate preset gallery. Lab controls are investigative tools, not a requirement to expose every adjustment as public API. Prefer use-case defaults and add customization only when recurring authoring needs justify it. Ordinary authoring means editing HTML/CSS and reloading; dynamic comic editing is not a current product priority.
