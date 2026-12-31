# Working on Enceinte

These contributor instructions apply throughout the monorepo. Keep this file as the entry point for architecture rules and required checks. Put detailed rationale and reference material in the documents linked below.

## Project context

Read [README.md](README.md) and [PRODUCT.md](PRODUCT.md) first. Before an architecture change, read the relevant sections of [tech-design.md](tech-design.md). Before visual or interaction changes, read [DESIGN.md](DESIGN.md). For Sass/CSS work, also read [SCSS-ARCHITECTURE.md](SCSS-ARCHITECTURE.md).

The technical design contains both implemented contracts and proposed capabilities. Verify implementation in source and fixtures; a design example or empty module directory is not proof that a feature works.

## Product and package boundaries

- `packages/enceinte` is the only publishable workspace. The private `apps/docs` workspace owns the specimen book (the opening origin comic and six source-visible labs) deployed to GitHub Pages.
- Apps and external projects must import `enceinte` and its public CSS/Sass exports. Never alias package imports to source or reach into `packages/enceinte/src` from a consumer. Preserve the independent packed-consumer check.
- Ink is the default authored visual vocabulary. Artistic theme (Ink/Noir), surface (Night/Paper/Parchment) and storytelling format (comic/novel/editorial) are independent. Literary is not a theme. Keep the system-font reader interface independent of authored colors and type.
- Keep story, characters, assets and application styling outside the framework.
- Keep licensing clear: first-party framework code, documentation prose, specimen labs, fixtures and origin comic artwork are licensed under [MITNC-1.0](LICENSE) (`SPDX-License-Identifier: LicenseRef-MITNC-1.0`). Bundled third-party assets retain their upstream licenses untouched: SIL OFL 1.1 fonts (with source/hash records and family notices copied into deployed app artifacts via `fontNotices()`), `@chenglou/pretext` (MIT + upstream notices preserved via `letteringNotices()`), and test-only DejaVuSans (Bitstream Vera / Public Domain). Komika is not bundled pending authoritative redistribution review. Record third-party asset rights before adding files.

## Public authoring API

- Use ordinary semantic HTML. Framework classes, custom properties, events and behavioral metadata use the `enc` namespace. Treat documented markup and CSS tokens as public API alongside JavaScript.
- Use a component-first CSS model: base primitives, focused modifiers, layout presets, themes and a small set of helpers. One class owns a coherent responsibility; do not impose a one-property or declaration-count rule.
- Separate layout, shape, frame/mask, artwork, lettering and effects. A modifier must not silently take over an unrelated concern. Keep final composition of shared properties such as `transform` in one defined place, with distinct inputs for authored geometry and enhancements.
- Document which tokens inherit. Book-wide theme/type roles may inherit; local position, dimensions and transforms need intentional defaults on each component. Keep public `--enc-*` customization separate from private `--_enc-*` implementation values.
- Scope package styles to its primitives; do not ship a global reset or assume a host application's element styling. Apps may use their own class and token namespaces.

## Sass and lint requirements

- Use `@use` and `@forward` with explicit module dependencies. Sass entry points must not use `@import` or `@extend`.
- Use kebab-case class names with an optional `--modifier`. Framework classes and keyframes require `enc-`; framework custom-property declarations require `--enc-` or `--_enc-`.
- Source nesting is limited to two levels beneath a root rule. Keep selector structure shallow even when that limit permits more nesting.
- Compiled framework CSS must have zero ID selectors, at most two combinators per selector, and specificity no higher than `0,2,0`. Check final CSS because Sass nesting and interpolation can change selectors.
- The compiled `enc/property-ownership` rule checks registered modifier responsibilities, local token owners and guarded composition writes. New framework modifiers or transform/effect channels need explicit contracts and regression fixtures; see [property ownership](SCSS-ARCHITECTURE.md#property-ownership-enforcement). Do not bypass a boundary by moving a declaration into an unrelated selector.
- Avoid `!important`. Necessary exceptions must be scoped to named rules and include a concrete reason. Existing print exceptions override reader-written inline dimensions and transforms. Remove stale disables; do not weaken shared rules to make one violation pass.
- `npm run lint:styles` checks source, builds the package, then checks generated CSS. The two Stylelint configurations and their regression tests enforce these conventions; [SCSS-ARCHITECTURE.md](SCSS-ARCHITECTURE.md) explains scope and commands.

## Composition and reader invariants

- Fixed comic pages/spreads preserve their authored design width, panel arrangement and typography proportions at every viewport. Fit each authored stage uniformly; do not collapse panels into a responsive card list. Standalone enc-prose sections deliberately reflow at viewport width (19px by default) and are not transformed or wrapped as comic stages. A publication can mix both formats or contain only prose.
- Reserve the scaled scroll footprint when applying reader transforms. Keep fixed-height, flow-based and authored spread stages distinct from the reader's presentation.
- Preserve selectable source text and semantic reading order. Do not duplicate narrative DOM or hide essential information behind motion, autoplay, pointer interaction or sound. JavaScript (`createReader()`) is required for reader presentation and enhanced geometry; JS-disabled reading and CSS-only feature-parity fallbacks are not supported.
- Keep enhancements scoped to their reader root and support independent readers, cancellation and teardown. Avoid global event ownership or story-specific behavior in runtime modules.
- Develop specimens directly in HTML and Sass. Use image generation for actual sample assets or artistic references when useful; do not insert an intermediary UI mockup phase or rasterize text/compositions. Record asset origin, prompt and usage terms.
- Follow the technical design's prototype gates for transformed geometry, clipping, breakout lettering, media and effects before promising those capabilities.

## Feature workflow and validation

Develop through the six labs in `apps/docs/labs`: Layout, Lettering, Editorial, Motion, Theme and Reader. Read [SPECIMEN-BOOK.md](SPECIMEN-BOOK.md) for the current studies and workflow. The prototype is the evolving package itself, starting at 0.0.1.

For a new capability: state a specimen or composition question, author a real study, generalize the successful result, prove an isolated fixture, and document the source and validated design decision. Keep local lab experiments labeled until they satisfy the package's acceptance gates.

- Run `npm run check` for code/configuration changes. It includes lint, type checks, unit and lint-policy tests, builds and independent packed-artifact verification.
- Run `npm run test:browser` for composition, styling or reader changes. Inspect intended visual differences before updating baselines. Do not regenerate snapshots merely to make a failure pass. `--update-snapshots` does not rewrite a baseline that still matches within tolerance, so delete the snapshot directory when intentionally refreshing, and stop any manually started dev or fixture servers first: Playwright never reuses running servers, and a stale one serving old builds once produced misleading baselines.
- Documentation-only edits need review for accurate claims, commands and links; do not run unrelated builds or browser suites for prose changes.
- Do not publish packages or deploy sites as part of routine implementation. Release and hosting procedures are in the README.

## Documentation ownership

| Document | Responsibility |
| --- | --- |
| `AGENTS.md` | Contributor instructions, architecture guardrails and required checks |
| `PRODUCT.md` | Product purpose, audience, confirmed scope and open decisions |
| `DESIGN.md` | Composition and visual/interaction guidance, with provisional choices labeled |
| `SCSS-ARCHITECTURE.md` | Detailed Sass conventions, lint enforcement, exceptions and rationale |
| `SPECIMEN-BOOK.md` | Six development labs, experiment promotion, source visibility and asset provenance |
| `tech-design.md` | Detailed technical model, experiments and milestone acceptance gates |
| `README.md` | Setup, commands, current capabilities and release/deployment instructions |

Keep detailed decisions in their owning document and link to them from this entry point. Update the relevant documents alongside implementation changes. Distinguish confirmed rules, current implementation, proposals and unresolved decisions; do not promote scaffold defaults into permanent product requirements.
