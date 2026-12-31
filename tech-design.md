# Enceinte

*A declarative framework for digital comics and visual storytelling.*
## Technical design & architectural guardrails

**Status:** Revised design baseline (v0.5) · 2026-12-01  
**Audience:** Framework maintainers and downstream developers  
**Scope:** HTML-native comic publishing, composition, lettering, reading and effects. No visual editor.

**Current 0.1.0 vs. historical/proposal content (2026-12-24):** The published package is `enceinte` 0.1.0. For shipped markup, tokens, methods, options, events and support claims, [packages/enceinte/README.md](packages/enceinte/README.md) and the source exports (`packages/enceinte/src/api.ts`, `lettering-api.ts`) are authoritative; [PRODUCT.md](PRODUCT.md) owns product scope and [AGENTS.md](AGENTS.md) owns contributor guardrails. This file keeps the v0.5 baseline and dated decision history, so several snippets below are proposals or superseded sketches, not copy-paste API:
- **Default theme and modes:** Ink (`enc-theme-ink`) is the shipped default theme (the v0.5 "Noir flagship" bullet below is superseded by the 2026-12-01 Ink decision). Shipped `readerModes` is `continuous`, `continuous-spread`, `page`, `spread` and `panel`. Zero-gap reading is the `.enc-reader--endless` modifier (not a mode enum value). The 2026-12-03 guided-removal note below is superseded in part: `panel` mode later shipped with guided per-panel framing. Individual balloon focus (`Detail`), thumbnail `Overview` and sequential step-reveal reading remain unimplemented proposals.
- **Superseded or unimplemented names in historical snippets/tables below:** `data-enc-version`, `data-enc-reveal` (sequential step reveals), `data-enc-anchor` (individual marker anchor; implemented reference marker class is `.enc-anchor` with `data-enc-ref`), `data-enc-range` and `data-enc-trigger="scroll"`, `data-enc-trigger="reveal"` (implemented triggers are `enter`, `stage`, `manual`), `data-enc-effect="fade-in"` (implemented presets are `fade`, `rise`, `pop`, `flash`, `shake`, `wipe`), `data-enc-type="speech"`/`"shout"` on balloons (`data-enc-type` is stage page-type metadata only in 0.1.0), `.enc-balloon--burst` (current shape class `.enc-balloon--shape-burst` or voice `.enc-balloon--shout` whose default shape is `burst`), `.enc-panel--polygon` (`.enc-panel--shaped`), `.enc-art--background`/`.enc-art--foreground` (`.enc-art` or `.enc-art--layer` with placement tokens), `--enc-intensity` on overlays (`--enc-atmosphere-opacity` or `--enc-effect-intensity`), `--enc-art-fit` (hard-renamed to `.enc-fit-*`), and `enc-balloon--telepathy`, `enc-caption--internal`, `enc-sfx--impact` (unimplemented proposal rows). Shipped events are `enc:reader-ready`, `enc:page-enter`, `enc:page-exit`, `enc:position-change`, `enc:effect-enter` and `enc:composition-warning` — not `enc:panel-enter/exit`, `enc:reveal`, `enc:advance` or `enc:scroll-progress`. `Reader` has no `Enceinte` namespace object; import `{ createReader }` from `'enceinte'`.

**Revision v0.5:** Preset-first creative authoring; Noir flagship theme and curated color/type roles; reusable story-oriented layouts, lettering and effects; first-class layered parallax, animated images, visibility-controlled looping video and scroll-driven motion; optional interaction.

**Audio removal (2026-12-01):** Audio management is no longer a framework goal. The runtime has no audio module, `enc-audio` is not part of the vocabulary, and milestones no longer schedule audio work. Video and animated imagery remain. Creators may still embed their own native HTML media; the accessibility invariant that no story information depends on sound continues to apply.

**Guided mode removal (2026-12-03; superseded in part by shipped `panel` mode — see the 2026-12-24 status note above and §8):** Guided multi-step camera progression was removed from the planned default at this point. The reader at this decision supported `continuous` (including zero-gap `.enc-reader--endless` gaps), `page`, and `spread` (synthetic pairing plus intact true authored spreads) with uniform scaling and explicit zoom presets (`fit-width`, `fit-composition`, `actual`, numeric). Removing guided camera framing keeps authored compositions intact across every viewport and prioritizes **M4 viewport-driven motion and effects** (bubbles fading in, art/panels flashing or revealing on viewport entry, parallax, and visible-only media).

**M0 rendering decision (2026-12-01, hardened):** The bounded architectural spike passed its §12 gate (`fixtures/breakout.html`, `tests/integration/breakout.spec.ts`, three-scale visual baselines). Panels use individual CSS `rotate` so untransformed panels create no stacking context. Layer bands use stage art 0, panel groups auto, foreground 2000 and lettering 3000. One `--enc-panel-shape` polygon drives mask and enhanced frame; the stroke is doubled because clipping removes its outer half. Static shaped panels omit enhanced frames. A trailing, absolutely positioned breakout suffix in one rotated panel may move immediately after the panel within its existing band/group. Shared geometry helpers account for borders and transform origins; dimensions and inheritance are measured before moving, and an internal authored index retains ownership independently of paint ancestry. Refresh and teardown preserve focus, source-text selection and scroll state. Relocation that would reorder later narrative content is refused with `enc:composition-warning`, as is unsupported geometry; external stage overlays are the dependable alternative. Locked vocabulary: `enc-panel--absolute`, `--enc-panel-rotation`, `enc-panel--shaped` / `--enc-panel-shape`, `enc-art-frame`, additive `enc-art--breakout` / `enc-balloon--breakout`, `data-enc-owner`, `data-enc-ref`. Curves, ellipses, skew, multiple rotated ancestors, transformed breakout elements and additional enclosing clip/stacking contexts remain unproven. See the [bounded breakout contract](tech-design.md#bounded-breakout-enhancement) for diagnostics and exact support.

**Composition vocabulary decision (2026-12-01):** Rows, spanning grids and freeform panels share the page/band/panel model; rows are optional layout patterns, not required document structure. The creator reviewed and accepted `enc-layout--grid` with `--enc-grid-columns/rows/areas`, independent `enc-layout--columns-*` / `--rows-*` fractions, `--enc-panel-ratio`, and `enc-panel--align-left/center/right` on the [annotated studies](apps/docs/labs/layout/index.html#composition) before the row study migrated. Panel width uses `--enc-panel-width` and band width `--enc-band-width` in flow as well as absolute placement. Grid inputs and panel geometry reset locally. The [independent fixture](fixtures/composition.html) and [browser tests](tests/integration/composition.spec.ts) prove spans, normal diagonal gutters, safe/selectable lettering, fractional border-box frames above artwork, static fallback, independent roots and exact teardown at three scales. Squad of Four adopts width/ratio/alignment while preserving its measured composition and chapter URL. See [the composition contract](SCSS-ARCHITECTURE.md#composition-contract) for exact ownership and tokens.

**Planar cuts decision (2026-12-04):** Shared diagonal gutters, T-junctions, parallel slashes, corner cuts and spanning bent seams use `.enc-layout--cuts` (plus 2-way `.enc-layout--cuts-row` and `.enc-layout--cuts-column` presets tuned by signed `--enc-cut-tilt`). Slash-separated point lists in `--enc-cuts` (`%`, `px`, `0`, `calc()`, `1px` endpoint snapping and `meet` prior-cut termination) slice definite-height bands or stages in `createReader()` with exact perpendicular `--enc-gutter` offsets, tight `.enc-panel` bounding boxes, `ltr`/`rtl` reading-order face assignment (overridable via 1-based `--enc-panel-region`), matched `.enc-panel-frame` strokes, unrotated polygon breakout hoisting, CSS Grid static fallback and `invalid-cuts` diagnostics (`fixtures/cuts.html`, `tests/integration/cuts.spec.ts`). Squad of Four's crosscut scene migrates off manual Sass trigonometry onto `.enc-layout--cuts` while `#composition` retains the low-level freeform polygon proof.

**Gutters, bleed, curved shapes & contour lettering decision (2026-12-05):** Inner gutters separate horizontal and vertical axes via `--enc-gutter-inline` and `--enc-gutter-block` (defaulting to `var(--enc-gutter)`) across CSS Grid and planar cuts; `--enc-page-margin-inner` and `--enc-page-margin-outer` mirror spine/fore-edge margins in `spread` mode across `ltr`/`rtl` (`data-enc-spread-side`); `.enc-panel--bleed*` extends outer panel edges to trim/bleed while keeping inner gutters; `.enc-panel--shaped` and `.enc-panel--shape-circle/ellipse/rounded` support `circle()`, `ellipse()` and `inset(... round ...)` with matched SVG frames (`fixtures/gutters-shapes.html`, `tests/integration/gutters-shapes.spec.ts`). Multi-line `oval`, `cloud` and `burst` balloons automatically wrap single-DOM HTML text along curved CSS `shape-outside` float rails (`data-enc-contoured`, `--enc-balloon-fit: auto | contour | box`), accompanied by public `--enc-balloon-shadow`, `--enc-balloon-fill-opacity`, `--enc-balloon-align`, `--enc-balloon-vertical-align` and `--enc-balloon-height` tokens (`fixtures/balloon-appearance.html`, `tests/integration/balloon-appearance.spec.ts`).

**Artwork modes and owner-scoped geometry (2026-12-01):** Geometry tokens name their owner (`--enc-panel-*`, `--enc-band-*`, `--enc-art-*`, `--enc-balloon|caption|sfx-*`); layout stays on `--enc-grid-*`. Bare `.enc-art` defaults to fill with cover fitting and stays in normal flow so an unsized panel still receives intrinsic height. Explicit `.enc-art--fill`, `--flow`, `--layer` and additive `--breakout` compose on separate axes; `.enc-fit-*` replaces `--enc-art-fit`. Hard rename at 0.0.1 with no aliases.

**Freeform layout (2026-12-01):** Absolute placement is `enc-layout--freeform`, parallel to `enc-layout--grid`—a layout capability, not a band modifier. Contract: local positioning context; definite container height/ratio when all children are absolute; overlap and overflow allowed; optional `--enc-panel-z`; DOM reading order preserved; CSS-only positioning; scales with the authored canvas.

**Composable coordinate spaces (2026-12-01):** Positioning method, coordinate ownership and measurement units are independent. `enc-page` / `enc-spread` are canvas coordinate stages; `enc-band` and `enc-panel` each establish a local origin for their positioned children; `enc-layout--freeform` is a layout capability that creates a positioning context, not a new document element. Markup placement chooses the coordinate owner (panel-local vs band-local vs canvas-local); overflow and breakout do not change that ownership. Prefer `%` for relative placement and proportional sizes, ratios for panel aspect, and `px` for gutters, borders, lettering size and fine tweaks. Vertical `%` requires a definite container height. Reader viewport changes scale the whole canvas uniformly; changing authored design width adapts relative geometry while fixed `px` stays fixed; resizing a panel adapts panel-local `%` without auto-scaling lettering `px`. No `--enc-unit` abstraction. Do not introduce `enc-canvas` or a new `enc-layer` container in this pass; keep `enc-art--layer` as artwork mode. See §5.2 and [SCSS-ARCHITECTURE.md](SCSS-ARCHITECTURE.md#composition-contract).

**Ink and mixed-format revision (2026-12-01):** The user-approved default is now Ink, not Noir. Theme, surface and storytelling format are independent. Standalone prose reflows at 19px; fixed comic pages/spreads keep their authored coordinate systems. Pure prose and mixed publications are valid. Use `enc-theme-ink`, `enc-theme-noir` and `enc-surface-night/paper/parchment`. DeevadHand, Alegreya, Kalam and IBM Plex Mono are bundled with their own notices; Komika remains unbundled. This revision supersedes older default-theme and universal fixed-book prose assumptions below; DESIGN.md records the implemented visual system.

**Current implementation approach:** Develop the real 0.1.0 package through a live HTML/Sass specimen book with Layout, Lettering, Editorial, Motion, Theme and Reader labs. Squad of Four is the flagship integration consumer. Prove capabilities incrementally in those labs and deterministic fixtures rather than building a comprehensive throwaway prototype. The architecture and acceptance gates below remain relevant; see [SPECIMEN-BOOK.md](SPECIMEN-BOOK.md) for the current development workflow.

**Retained from v0.4:** Fixed book design width, logical CSS-pixel coordinates, optional page height, vertical flow and optional bounded composition bands. Uniform reader scaling preserves every authored geometry and typographic proportion.

**Retained from v0.3:** Adopt Enceinte and the enc namespace. Make continuous, fit-width reading the digital-first default, add a seamless/endless presentation preset and long authored canvases, preserve all page geometry on mobile, and keep guided navigation opt-in.

**Retained from v0.2:** First-class artwork transformations; unconventional panels; nested and external breakout lettering; page format, trim, bleed and authored spread conventions. All remain part of the design.

### 1. Product definition

Enceinte is a digital-first framework for describing and presenting comics using ordinary web documents. It standardizes the elements, visual conventions, composition rules and reader behavior of a comic while leaving artwork, script writing, asset production and hosting to the author.

The same authored document supports continuous scrolling by default, seamless/endless reading, single-page and two-page presentation, optional guided panel navigation and motion-comic effects. Printing and export are secondary consumers of the document, not constraints on digital authorship. An authored composition can be a conventional page, wide spread, or deliberately elongated canvas.

**Design principle:** A comic page is an intentional, scalable composition stage, not a responsive application grid or necessarily a physical sheet of paper. The book locks a design width; the vertical dimension may be fixed, or flow according to the authored geometry. A panel is a narrative region with geometry, not necessarily a container that clips its descendants. The reader controls the viewport, presentation and progression, never the authored composition by default. Digital-first means removing unnecessary paper-sized constraints and navigation barriers, not converting comics into responsive cards.

#### Goals

- Hand-authorable, agent-authorable, diffable source.
- A predictable and small public convention; sophisticated output is composed from a few primitives.
- Familiar CSS customization and native HTML/SVG rendering. Strong, coordinated presets should inspire authors without requiring knowledge of internal geometry, animation or typography engines.
- First-class typography, balloon geometry, layering, clipping, effects, layered parallax, native animated imagery and video, and reading order.
- Useful static rendering without JavaScript; additional capabilities with JavaScript.
- Integration with plain HTML, static generators, CMSs, Vue, React and other hosts.
- Deterministic layout across viewport sizes, stable IDs and independent art/text assets.
- Continuous reading with native scrolling, including long digital-native stages and seamless joins; mobile users retain the composition and choose their own zoom/navigation mode.

#### Non-goals

Visual editor, drawing tools, asset library, AI generation, content management, collaboration, authentication, DRM, store, hosted service, automatic comic page composition, document database or proprietary binary format.

### 2. Architecture decision: Bootstrap-inspired, not Bootstrap-dependent

Borrow the conventions of a component-based CSS framework, not its actual grid or UI components. Bootstrap's component base/modifier pattern, Sass maps and utility API, local CSS variables and separately initialized JS offer a good precedent.

**Implemented ownership enforcement (2026-12-02):** The compiled framework Stylelint pass now runs `enc/property-ownership` against explicit modifier, local-token and transform/mask/compositing contracts. This extends the component convention with mechanically checked boundaries; it does not prove runtime composition or introduce effect APIs. See [the enforcement scope and contracts](SCSS-ARCHITECTURE.md#property-ownership-enforcement).

| Adopt | Do not adopt |
|---|---|
| Namespaced base and modifier classes | Bootstrap's generic twelve-column responsive grid as page geometry |
| CSS custom properties on components | A large global CSS reset or mandatory theme |
| Sass-generated layouts and enumerated variants | Thousands of generic utility classes |
| Small scoped JavaScript controllers and data API | Bootstrap JS, jQuery, Popper, or a UI framework as a core dependency |
| Modular imports and documented extension points | A requirement that users compile Sass |
| Examples as visual regression fixtures | Using generic responsive breakpoints to rearrange authored panels |

**Canonical authoring format:** standard HTML with classes and data attributes. Custom elements may eventually be thin wrappers with equivalent behavior, but must not become a second public document standard. The canonical representation stays ordinary HTML; other tools can generate it from any source they wish.

**Naming and public namespace**

| API | Convention |
|---|---|
| Brand | Enceinte |
| Repository / proposed npm package | enceinte (package availability not verified) |
| Component selectors | .enc-* |
| Visual modifiers | .enc-component--variant |
| Data attributes | data-enc-* |
| Public CSS variables | --enc-* |
| Private CSS variables | --_enc-* |
| DOM events | enc:page-enter, enc:panel-enter, enc:position-change, enc:reveal |
| JS API | Enceinte.createReader(root, options) |
| Main stylesheet | enceinte.css |
| Sass entry | enceinte.scss |

Use one namespace consistently across docs, tests, outputs and runtime. The project name references both pregnancy and the idea of an enclosure; the latter is directly relevant to panel boundaries and intentional breakout. Avoid exposing generic unprefixed selectors or events.

**Conventions**

- `.enc-*`: component classes.
- `.enc-<component>--<variant>`: appearance modifiers (e.g. `.enc-balloon--burst`).
- `.enc-layout--<name>`: page layout preset.
- `data-enc-*`: behavioral options, identity references and semantic metadata only.
- `--enc-*`: documented public CSS tokens and geometry.
- `--_enc-*`: private implementation CSS variables; no compatibility promise.
- Framework-owned generated nodes use a reserved internal marker and must not be mistaken for authored content.
- Reset per-element geometry tokens (positions, dimensions, scale, skew, rotation, origin and local layer offset) on component roots so they do not unintentionally inherit from a parent panel. Book-wide typography, theme and page-format tokens intentionally inherit.
- One canonical way to express each setting. Do not provide class, attribute and JS options for the same setting without a documented precedence rule.

### 3. Document model

| Primitive | HTML convention | Role |
|---|---|---|
| Book | article.enc-book | Root, language, theme, direction and version |
| Spread | section.enc-spread | Authored shared wide composition canvas |
| Page | section.enc-page | Scalable composition stage; conventional or long digital canvas; unique anchor |
| Band | div.enc-band | Optional bounded or flow-based grouping within a page |
| Panel | div.enc-panel | Narrative and geometric region; unique anchor |
| Art | img.enc-art / picture.enc-art / video.enc-art | One visual layer: static or animated image, background, character, overlay or video |
| Effect | div.enc-effect | Optional decorative visual/atmospheric layer |
| Balloon | div.enc-balloon | Dialogue/thought/etc., HTML text plus decorative outline |
| Caption | p.enc-caption | Narration, time, place, internal monologue |
| Sound effect | span.enc-sfx | Textual or art-based onomatopoeia |
| Reader | div.enc-reader | Viewport, controls, navigation and effect orchestration |

A true authored spread is different from displaying two ordinary pages side by side. Synthetic spreads pair ordinary pages at presentation time; a true spread is a single authored reading unit with one shared canvas and one coordinate system. Support the authored-spread document convention from the start, even if advanced spread navigation and export arrive later.

The root is an article; chapters optionally group page/spread units. A long digital-first scene remains an enc-page with either an explicit height/aspect ratio or content-determined height. Optional enc-band groups compose vertically without requiring artificial page breaks. A true spread directly contains panels and page-level compositions, not two required nested page stages. This avoids forcing a cross-gutter illustration to be divided into individual images. See section 5.1 for the page contract.

Chapters, pages and panels retain stable unique IDs. Assign IDs to balloons and art when referenced, animated or deep-linkable. All source text is retained in the DOM. Use headings, native images, alt text and language/direction attributes. Decorative layers use empty alt text; meaningful narrative art has useful descriptions.

**No required JSON mirror.** A typed internal representation may be derived during initialization or precompilation. Do not make consumers synchronize a JSON document with the HTML. Schema validation applies to the authored HTML convention.

### 4. Canonical authoring example

Historical v0.5 illustrative sketch, not 0.1.0 API (several attributes/classes inside are non-shipped or superseded — see the "Current 0.1.0 vs. historical/proposal content" note at the top of this file for exact current replacements). The example exercises a predefined layout, contained artwork, cross-panel art and balloons, and a proposed reveal step. For working copy-paste HTML, use the package README or the six labs.

~~~html
<div class="enc-reader" data-enc-mode="continuous">
  <article class="enc-book" lang="en" dir="ltr"
           data-enc-version="0.5"
           data-enc-direction="ltr"
           style="--enc-design-width: 1000px">

    <section class="enc-page enc-layout--hero-top"
             id="page-01" aria-label="Page 1"
             style="--enc-page-height: 1500px">

      <div class="enc-panel" id="p1"
           style="--enc-panel-area: a">

        <!-- Art clips by default; the frame remains independent. -->
        <img class="enc-art enc-art--layer enc-art--background"
             src="station.webp"
             alt="An empty train station at night."
             style="--enc-art-position: 70% center;
                    --enc-art-scale: 1.2;
                    --enc-art-rotation: -3deg;">

        <p class="enc-caption"
           style="--enc-caption-x: 4%; --enc-caption-y: 5%">
          11:42 PM.
        </p>

        <div class="enc-balloon" id="b1"
             data-enc-type="speech"
             data-enc-tail="78,67"
             style="--enc-balloon-x: 12%; --enc-balloon-y: 16%;
                    --enc-balloon-width: 42%">
          <span class="enc-sr-only">John says: </span>
          Did you hear that?
        </div>
      </div>

      <div class="enc-panel enc-panel--polygon" id="p2"
           style="--enc-panel-area: b;
                  --enc-panel-shape: polygon(0% 0%, 100% 8%, 95% 100%, 0% 100%);">
        <img class="enc-art enc-art--background"
             src="door.webp" alt="A door swings open.">

        <!-- Panel-relative; explicitly breaks the panel's boundary. -->
        <img class="enc-art enc-art--layer enc-art--foreground enc-art--breakout"
             src="figure-cutout.webp"
             alt="A figure bursts through the door."
             style="--enc-art-x: 55%; --enc-art-y: -15%;
                    --enc-art-width: 85%; --enc-art-rotation: -8deg;">

        <div class="enc-balloon enc-balloon--burst enc-balloon--breakout"
             id="b2" data-enc-type="shout"
             data-enc-tail="82,52"
             data-enc-reveal="step"
             style="--enc-balloon-x: 70%; --enc-balloon-y: 4%;
                    --enc-balloon-width: 75%">
          Get down!
        </div>
      </div>

      <div class="enc-panel" id="p3"
           style="--enc-panel-area: c">
        <img class="enc-art enc-art--background"
             src="reaction.webp" alt="John ducks.">
        <span class="enc-sfx"
              data-enc-effect="shake"
              data-enc-trigger="reveal"
              style="--enc-sfx-x: 5%; --enc-sfx-y: 12%">
          CRASH!
        </span>
      </div>
    </section>
  </article>
</div>
~~~

The most common panel requires only a panel wrapper and one image. Advanced metadata is opt-in. Nested breakout art and lettering retain panel-relative geometry and logical ownership. The reader collects owned elements without a second accessible copy. The exact behavior of nested cross-context rendering is a required prototype gate, not an existing implementation claim.

### 5. Page, panel and artwork geometry

#### 5.1 Page and spread conventions

The page is a composition stage of fixed authored width and optional height. The book declares its design width; pages inherit it, except explicitly authored wider stages such as double spreads. A page is either fixed-height (explicit design height or aspect ratio), or auto-height (normal flow of authored geometry). In digital-first publishing, the term page means an authored coordinate stage, not a viewport-sized screen or a required sheet of paper. A single page may be several screens tall; scrolling shows its entire composition without forcing a page transition.

| Format class | Suggested ratio (width:height) |
|---|---|
| enc-format--comic | 2:3 (opt-in) |
| enc-format--graphic-novel | 3:4 |
| enc-format--manga | 5:8 |
| enc-format--a4 | 210:297 |
| enc-format--square | 1:1 |
| enc-format--landscape | 3:2 |
| enc-format--webtoon | Long digital canvas, e.g. 1:3; explicit override encouraged |

**Implemented ratio step (2026-12-02):** All seven presets above are public CSS/Sass exports. They own only `--enc-page-ratio`: book/chapter defaults inherit, a stage may choose another format, and explicit `--enc-page-height` wins. Unformatted pages retain natural flow; set the local ratio to `auto` to opt a stage out of an inherited format. A landscape page remains one book width; `enc-spread` remains twice that width regardless of format. The [Layout Lab comparison](apps/docs/labs/layout/index.html#formats), [isolated fixture](fixtures/formats.html) and [browser checks](tests/integration/formats.spec.ts) cover this bounded step.

**Implemented trim, safe-area and bleed step (2026-12-02):** `.enc-book` defaults `--enc-page-margin: 0px` and `--enc-page-bleed: 0px`, inherited by chapters and stages and overridable per `.enc-page` / `.enc-spread` (accepting 1–4 CSS lengths for uniform or asymmetric margins). Stages apply `padding: var(--enc-page-margin, 0)` with `box-sizing: border-box` and `overflow: clip`: grid tracks and flow content stay inside the safe area, while stage-relative absolute coordinates, layered art, `data-enc-ref` anchors and rotated-panel breakouts retain the `(0, 0)` trim origin and cross the safe-area margin unclipped. Digital views clip painting at the trim box without scrollbars, including freeform stages (`enc-layout--freeform` owns `position` only) and two-width spreads; authored bleed art can extend outward by `--enc-page-bleed` for inspection or future print profiles. Proven in the [Layout Lab trim study](apps/docs/labs/layout/index.html#trim), [isolated fixture](fixtures/trim.html), [browser checks](tests/integration/trim.spec.ts) and Squad of Four's Chapter One composition.

**Implemented page-type step (2026-12-02):** Semantic page types use `data-enc-type` (`ordinary` default, `cover`, `divider`, `credits`, `blank`), independent of format, theme, surface, layout and margins; `splash` is a layout, not a page type. Optional `data-enc-placement` (`auto`, `standalone`, `left`, `right`, `center`) defaults to `standalone` on covers and authored spreads, and optional `data-enc-number` carries presentation numbering without affecting sequence. `createReader()` exposes read-only `reader.stages` in document order alongside exported `pageTypes`/`pagePlacements` and emits deduplicated `enc:composition-warning` diagnostics for `invalid-page-type`, `invalid-placement` and zero-height `unbounded-stage`. Stage `.enc-prose` uses `position: relative` so cover/credits/divider prose paints cleanly above direct stage `enc-art--layer` artwork. Proven in unit tests ([stages.test.ts](packages/enceinte/tests/stages.test.ts)), the [Layout Lab page types study](apps/docs/labs/layout/index.html#pages), [isolated fixture](fixtures/pages.html) and [browser proofs](tests/integration/pages.spec.ts). Physical print profiles and M3 synthetic spread pairing remain separate work.

These are optional design presets, not industry-mandated print sizes or constraints on digital compositions. Actual print dimensions and bleed must be chosen for the publication; the ratio alone is not a print specification.

~~~css
.enc-book {
    --enc-design-width: 1000px;
    --enc-page-margin: 40px;
    --enc-page-bleed: 0px;
    --enc-gutter: 20px;
    --enc-page-background: white;
}
~~~

- **Trim/content box:** canonical origin and size for all stage-relative coordinates. Digital views clip to this box by default; on a long digital page this is the entire elongated composition, not the viewport.
- **Safe area:** inward margins determine the default grid placement; not a clipping boundary.
- **Bleed:** additional region beyond trim, independently configurable for print. Art can extend there intentionally; a print profile determines physical trim/bleed requirements.
- **Gutter:** spacing between neighboring panels, not an intrinsic panel property.
- Page backgrounds and direct page artwork may cover the trim or bleed without being in a panel.
- Specify physical width, height, and bleed in a print profile when needed; do not infer them from screen pixels.
- Page numbering is presentation metadata; stable IDs and source order identify reading units. Covers, dividers and blank pages can participate in the sequence without printed numbers.

Format and type are independent. Page types are ordinary (default), cover, divider, credits and blank; splash is a layout, not a special document element. No panel is required on any page; a wholly absolute or blank stage must still declare a height or ratio. The reader must respect cover/standalone behavior and optional forced left/right/center placement for synthetic spreads; page numbering never drives sequence.

~~~html
<article class="enc-book enc-format--comic"
         lang="en" dir="ltr" data-enc-direction="ltr"
         style="--enc-design-width: 1000px">
  <section class="enc-page" id="cover" data-enc-type="cover">
    <img class="enc-art enc-art--background"
         src="cover.webp" alt="Cover: Night Train.">
  </section>
  <section class="enc-page enc-layout--grid-2x2" id="page-01">
    <!-- Four panels -->
  </section>
  <section class="enc-spread" id="spread-02"
           style="--enc-page-ratio: 4 / 3">
    <!-- One shared canvas with artwork spanning the center seam. -->
    <img class="enc-art enc-art--background"
         src="panorama.webp" alt="A city panorama.">
  </section>
</article>
~~~

A true spread defaults to twice the inherited book design width and must declare a height or ratio when its geometry requires definite bounds. Its design-pixel coordinate system spans the complete shared stage. Its contents and seam do not reflow. A reader must treat it as one unit and fit/zoom it on narrow screens, never silently split its narrative content into unrelated pages. Advanced print splitting can be deferred; maintain a valid single-landscape export fallback. The authoring convention and geometry are part of the initial architecture, not an afterthought.

#### 5.1.1 Digital-native pages, endless presentation and seams

Distinguish an authored stage from its viewport and from the space between stages.

- Standard pages and long pages are the same primitive. The aspect ratio may be individually set; no paper dimensions or fixed viewport height are required. A 1:5 composition can occupy several screens while retaining all panel geometry, masks, captions and cross-cutting balloons.
- Continuous mode vertically stacks complete stages in source order. Use configurable inter-stage gap, not panel gutters, for the space between compositions.
- Endless is a continuous presentation preset with zero inter-stage gap and no mandatory snapping. It presents a seamless strip where authors intentionally match widths, artwork and edge colors at adjacent joins.
- Seamless presentation does not automatically merge adjacent coordinate systems. A balloon or image crossing an intended visual seam belongs to one elongated composition (or actual shared spread), not two unrelated pages. Preserve overlapping elements inside that shared stage. Do not introduce universal cross-page portals just to implement endless scrolling.
- A long canvas is a valid standalone reading unit. When a paged view encounters one, fit to width and permit vertical panning/scrolling and zoom rather than shrinking the entire canvas to a tiny viewport-sized miniature. Never split or auto-rearrange its panels.
- Authors can mix conventional pages, long sequences, dividers, spreads and splash pages in one publication.
- A continuous reader works with a finite locally available book; endless presentation does not mean an infinite recommendation feed or mandatory network retrieval. Later, an optional chapter-loading adapter may append authored units while retaining stable IDs.

~~~html
<div class="enc-reader enc-reader--endless" data-enc-mode="continuous">
  <article class="enc-book" style="--enc-design-width: 1000px">
    <section class="enc-page" id="opening">
      <!-- Standard art, panels, captions and balloons -->
    </section>
    <section class="enc-page enc-format--webtoon" id="chase"
             style="--enc-page-ratio: 1 / 5; --enc-page-margin: 0%">
      <!-- A single tall scene with cross-cutting lettering and art -->
    </section>
    <section class="enc-page" id="arrival">
      <!-- Another authored composition -->
    </section>
  </article>
</div>
~~~

~~~css
.enc-reader {
    --enc-page-gap: 1rem;
}
.enc-reader--endless {
    --enc-page-gap: 0;
}
~~~

The gap is a reader presentation token, not part of page geometry; customization can override it. The same content can be viewed with the gap restored or in page/spread mode without changing its markup. No separate endless document schema or separate mode enum is necessary.

#### 5.1.2 Fixed-width, variable-height flow

**Canonical sizing convention:** CSS lengths on the unscaled design stage. Declare --enc-design-width on the book (required explicit positive length in design px); --enc-page-height on a page is optional, and --enc-page-ratio is an optional alternative for a fixed composition. A specified height takes precedence over a ratio; absent both, height is auto. Format presets opt into a ratio; none is imposed by default. Use CSS custom properties instead of duplicate data-enc-width/height attributes to keep geometry authorable with CSS alone. Earlier width/height data attributes were illustrative, not a separate standard.

An authored 1000px-wide artboard is a logical reference, not the user's viewport. A 600px by 400px panel remains the same 600 by 400 design box on every screen. At 0.4 display scale it appears as 240 by 160 CSS pixels; the ratio, border weights, font metrics, art positions, line breaks and overlaps do not change.

- A flow page may contain ordinary full-width panels, rows/grids of panels, optional bands, spacers and page-owned art/lettering. The author establishes panel heights or ratios, track sizes, and explicit spacing. Layout runs at the fixed design width, never the display width.
- An enc-band is an optional full-width (within the safe area) composition group. It can define a grid, freeform geometry or nested flow, with explicit height/ratio or natural height from in-flow authored children. It is a local positioning stage, not a narrative panel and not a clipping boundary. It does not create a separate page or reader step.
- Flow panels/bands are placed in document order; horizontal arrangements use explicit grids/rows rather than viewport-dependent wrap. Each following group starts after the previous group's layout box plus authored spacing.
- An absolutely positioned panel, balloon, or breakout image does not implicitly increase layout height. Reserve space using a band's declared height or deliberate spacing if its painted extent should affect subsequent flow. A page-owned overlay can cross bands without changing narrative ownership.
- A fully freeform stage with only absolute children requires explicit height or ratio. A grid in auto-height flow requires definite tracks or stable intrinsic sizes; percentage heights and fractional rows dependent on an undefined total height are invalid and produce diagnostics.
- Use fixed design lengths for deliberate vertical spacing, including negative space and pacing. A reader gap between pages is separate from authored spacers and band spacing; endless mode removes reader gaps, not story pacing.
- Keep the design stage at its authored width and measure the final unscaled flow height. The reader computes one uniform scale for the book and reserves scaled stage widths/heights in the scroll layout. Do not perform layout at the fitted viewport width. A scaled CSS transform alone is insufficient unless the outer scroll footprint is adjusted to match.

~~~html
<article class="enc-book" style="--enc-design-width: 1000px">
  <section class="enc-page" id="sequence">
    <div class="enc-panel"
         style="--enc-panel-height: 320px">
      <img class="enc-art" src="arrival.webp" alt="A train arrives.">
    </div>
    <div class="enc-band enc-layout--split-vertical"
         style="--enc-band-height: 500px; --enc-band-gap-before: 40px">
      <div class="enc-panel" style="--enc-panel-area: a">...</div>
      <div class="enc-panel" style="--enc-panel-area: b">...</div>
    </div>
    <div class="enc-band"
         style="--enc-band-height: 650px; --enc-band-gap-before: 180px">
      <!-- Overlapping freeform panels, breakout art and lettering -->
    </div>
  </section>
  <section class="enc-page" id="fixed"
           style="--enc-page-height: 1500px">
    <!-- Fixed composition -->
  </section>
</article>
~~~

`--enc-panel-height` / `--enc-band-height` specify height. `--enc-panel-gap-before` / `--enc-band-gap-before` is authored vertical space in design px, not reader page gap. A fixed page is the same stage primitive as a flow page. Bands are optional, not a required wrapper around every panel. The implementation spike must establish the exact CSS-only and enhanced sizing behavior before the markup contract freezes.

#### 5.2 Coordinate spaces

Enceinte is a hierarchy of composable coordinate spaces, not one absolute-positioned canvas. Keep three concerns separate:

| Concern | Meaning | Examples |
| --- | --- | --- |
| Positioning method | How the box participates in layout | flow, grid/`fr`, `enc-panel--absolute` |
| Coordinate ownership | Which ancestor's origin resolves x/y/% | nearest `enc-page`/`enc-spread`, `enc-band` or `enc-panel` in markup |
| Measurement unit | How a length is expressed | `%` of the owner, design `px`, ratio, `deg` |

**Coordinate owners (current primitives):**

| Container | Establishes coordinates for |
| --- | --- |
| `enc-page` / `enc-spread` | Canvas-level compositions (the authored stage) |
| `enc-band` | Groups of panels and shared overlays |
| `enc-panel` | Artwork, balloons, captions and SFX |
| `enc-layout--freeform` | Local absolute positioning context on a band or page (layout capability, not a document element) |

Rules:

1. Every positioned composition container establishes a local origin.
2. Positioned children use their nearest applicable composition container in markup. A balloon inside a panel is panel-local even when CSS `position` is absolute.
3. Overflow and breakout change paint/clipping, not coordinate ownership. Clipping and stacking remain independently configurable.
4. Prefer `%` for relative placement and proportional dimensions; ratios for panel aspect; `px` for gutters, borders, lettering size and fine positional tweaks.
5. Vertical `%` requires a definite container height; do not invent one for auto-height flow.
6. Three scaling behaviors: reader viewport → uniform canvas scale; authored design-width change → relative geometry adapts, fixed `px` stays fixed; individual panel resize → panel-local `%` adapts, lettering `px` does not auto-scale with panel size.

- Page/spread space is measured against the unscaled trim/content box. Bands and panels establish local positioning spaces using their rectangular bounds, including nonrectangular shapes. The safe area is not the page origin.
- Owner-scoped x/y tokens, `--enc-panel-width` / `--enc-band-width`, `--enc-panel-height` / `--enc-band-height` accept design-pixel CSS lengths and percentages against a definite authored containing box; x/y locate the top-left corner. Panel and band placement defaults to flow unless explicitly absolute; artwork and lettering may default to positioned. Prefer `%` for placement within a definite owner; prefer design `px` for auto-height vertical pacing. Percentages requiring an indefinite height are invalid; avoid circular geometry. The renderer resolves percentages at design size, not display width.
- Negative positions and positions beyond 100% are intentional. Negative dimensions are invalid. Mirroring uses negative scale instead.
- Tail references use dimensionless 0–100 coordinate pairs. Unqualified targets use the balloon's physical authored coordinate stage, not an external ownership reference. An explicit target like `p2:82,52` addresses a specific panel. This distinguishes page-relative positioning from semantic ownership.
- Font size, line height, padding, borders and gutters are authored in design `px` and scale only with the uniform reader transform—not with an individual panel's width. Do not independently use viewport-dependent fonts. User accessibility preferences remain available through browser zoom, reader zoom and transcript.
- A panel transformation changes its local-to-page coordinate mapping. Artwork transformations do not change the panel coordinate space or the location of unrelated lettering.
- No `--enc-unit` abstraction; native CSS percentages, aspect ratios and local positioning contexts are the public tools.

For an untransformed panel:

    pageX = 100 * (panelLeft + panelWidth * targetX / 100) / pageWidth
    pageY = 100 * (panelTop  + panelHeight * targetY / 100) / pageHeight

For transformed panels, resolve through a composed affine matrix from local panel space to page space. Apply the inverse viewport matrix when measuring transformed DOM geometry. Do not use getBoundingClientRect alone to reconstruct points on rotated or skewed panels; it returns an axis-aligned viewport bounding box. The initial release proposes 2D affine transforms only; perspective and 3D transforms are out of scope.

#### 5.3 Layout strategies

A layout resolves panel bounding boxes in design pixels; shape, transformation and clipping are separate concerns.

0. **Vertical flow:** normal flow of authored panels and optional bands at design width; no forced total height.
1. **Preset grid:** SCSS-generated grid templates (splash, grid-2x2, grid-2x3, hero-top, hero-left, cinematic, strip-3).
2. **Custom grid:** CSS variables for grid template rows, columns and areas.
3. **Freeform:** absolute positions, explicit dimensions, overlapping and inset regions. A enc-panel--absolute may coexist with grid panels.
4. **Shape geometry:** rectangle, ellipse, polygon, arbitrary normalized vector path. Shape applies to any placement strategy.

Grid tracks operate within the safe area. The page establishes separate grid and absolute positioning stages without changing the absolute trim-relative origin. Mobile normally displays the intact composition at width, with natural vertical scrolling. Zoom, camera framing and optional alternative authored layouts are explicit choices; no mobile breakpoint automatically reflows a fixed page or selects guided mode.

#### 5.4 Unconventional panel geometry

A panel consists of **bounds, shape, transform, frame and mask**. These are independent from the panel's contents.

| Concern | Convention |
|---|---|
| Bounds | Grid area or explicit position/dimensions |
| Shape | Rectangle (default), ellipse, polygon, custom vector path |
| Transform | 2D rotate, skew, scale, origin |
| Frame | Thickness, color, style, visibility |
| Clip/mask | Derived from the shape; independent on/off per artwork layer |
| Overlap | Layer bands and explicit ordering, not inferred from position |

Support diagonal splits, polygons, trapezoids, circles, irregular shapes, overlapping frames, panels with open borders, full-bleed panels, borderless panels and floating insets. They are compositions of these primitives, not a new component for each visual style. Shape presets are optional conveniences.

~~~html
<div class="enc-panel enc-panel--absolute enc-panel--polygon"
     id="p-inset"
     style="--enc-panel-x: 62%; --enc-panel-y: 45%;
            --enc-panel-width: 33%; --enc-panel-height: 28%;
            --enc-panel-shape: polygon(0% 0%, 100% 12%, 85% 100%, 0% 80%);
            --enc-panel-rotation: -5deg;">
  <img class="enc-art" src="detail.webp" alt="A broken watch.">
</div>
~~~

A geometry service resolves one canonical shape to both the artwork clip and visible frame. A CSS border around a clipped rectangular box does not draw the slanted or curved edges; for nonrectangles use a corresponding SVG outline or equivalent geometry. Define shape coordinates against panel bounds. Custom vector paths are normalized to a 0–100 local view box; exact attribute/syntax for serialized paths is an experiment before the public API freezes. Disallow arbitrary executable SVG content in geometry attributes.

Clip artwork in an independent internal layer; never put an unconditional overflow:hidden or clip-path on the entire narrative panel. A frame can be absent while the mask remains active. A transformed panel frame and its clipped art move together; its local lettering follows the transform unless explicitly authored at page level. Page-level lettering may target that transformed region through its ID.

#### 5.5 Artwork framing and transformations

Artwork is an independently positionable native image, not a synonym for a panel background. Composed panels can combine background, character cutout, foreground, lighting and effects. One conventional background image remains the shortest path.

| Public CSS property | Meaning / default |
|---|---|
| --enc-art-x / --enc-art-y | Layered image bounds top-left; defaults 0% 0% |
| --enc-art-width / --enc-art-height | Layered image box; defaults 100% 100%; flow art uses intrinsic height |
| `.enc-fit-*` | cover (default), contain, stretch (`object-fit: fill`), none |
| --enc-art-position | Focal point / object-position, default center |
| --enc-art-scale | Uniform multiplier on layered art, default 1 |
| --enc-art-scale-x / --enc-art-scale-y | Per-axis multipliers on layered art, default 1; negative for mirroring |
| --enc-art-rotation | 2D rotation on layered art, default 0deg |
| --enc-art-skew-x / --enc-art-skew-y | Axis skew on layered art, default 0deg |
| --enc-art-origin | Transform origin on layered art, default 50% 50% |
| --enc-opacity | 0–1, default 1 (proposed; M4/appearance) |
| --enc-blend | CSS blend mode, default normal (proposed; M4/appearance) |

**Implemented artwork-transform step (2026-12-02):** `.enc-art--layer` owns the single guarded `transform` and `transform-origin` channel: `rotate(var(--enc-art-rotation)) skew(var(--enc-art-skew-x), var(--enc-art-skew-y)) scale(calc(var(--enc-art-scale) * var(--enc-art-scale-x)), calc(var(--enc-art-scale) * var(--enc-art-scale-y)))` around `var(--enc-art-origin)`. All seven transform tokens reset locally on `.enc-art--layer` so nested art does not inherit an ancestor's transform, and apply identically to `<img>` and `<picture>` elements inside `.enc-art-frame` or `.enc-panel--shaped` without affecting panel bounds or sibling lettering. Proven in the [Layout Lab artwork study](apps/docs/labs/layout/index.html#artwork), [isolated fixture](fixtures/artwork.html) and [three-scale browser proofs](tests/integration/artwork.spec.ts). Opacity, blend modes and separate parallax/motion transform channels remain later M4/appearance work.

Positioning sizes the element box; object-fit and object-position place image pixels in that box; then the authored transform operates on the box. Clip the result in the panel's local geometry, not in the image's transformed box. Changes to art must never resize the panel, rotate the border or move a sibling balloon.

Use a documented transform composition equivalent to CSS `rotate(...) skew(...) scale(...)`: scale is applied first, followed by skew, then rotation, around --enc-origin. Uniform and per-axis scale multiply. X/y placement is layout positioning, not another translation in that transform list. An author can use ordinary CSS as an escape hatch; geometry-dependent features then require supported affine transforms and documented diagnostics.

~~~html
<div class="enc-panel">
  <img class="enc-art enc-art--layer enc-art--background"
       src="city.webp" alt="The Manhattan skyline."
       style="--enc-art-position: 70% center;
              --enc-art-scale: 1.4;
              --enc-art-rotation: -8deg;">
  <img class="enc-art enc-art--layer enc-art--foreground"
       src="character.png" alt="A person steps out of the shadows."
       style="--enc-art-x: 18%; --enc-art-y: 9%;
              --enc-art-width: 55%;
              --enc-art-scale-x: 1.13;
              --enc-art-skew-x: -4deg;">
</div>
~~~

Support non-destructive cropping, pan, zoom, stretch, mirroring, rotate and skew. The foreground default is clipped unless explicitly marked breakout. The same transform convention can apply to panel or page artwork without needing source image preprocessing.

Keep four transform layers distinct: reader camera; page scaling/transition; panel geometry; artwork transform. Motion effects run on separate wrappers or an explicitly composed animation channel, never overwrite authored transforms. Avoid clipping the page or panel merely to simplify an animation.

### 6. Composition, ownership and stacking

A CSS stacking context is atomic from the viewpoint of its parent. A nested child cannot escape it merely by raising z-index. Transform, clip-path and some containment/opacity properties also establish contexts. Ordinary overflow:visible is therefore necessary in some cases but not a complete solution.

**The authoring contract supports both nested breakout and external overlays.** The implementation must distinguish the authored narrative tree from the paint structure, without requiring authors to reorganize dialogue just to make it paint over another panel.

#### 6.1 Three standard lettering cases

| Case | Markup placement | Coordinate space | Ownership |
|---|---|---|---|
| Local | Inside panel | Panel | Ancestor panel |
| Nested breakout | Inside panel, enc-balloon--breakout | Panel | Ancestor panel |
| External | Direct page/spread child | Page/spread | Stage by default; optional panel ID list |

The same structural rule applies to foreground artwork, captions and SFX. Each has its own breakout modifier. A direct stage-level element may cover multiple panels and may reference one or more panel IDs without changing its positioning origin. (`data-enc-owner` is implemented for external elements; in the sketch below omit `data-enc-type` on balloons, replace `enc-balloon--burst` with `enc-balloon--shout` or `enc-balloon--shape-burst`, and note `data-enc-anchor` in the following paragraph is an unimplemented proposal — use `data-enc-ref` on `.enc-anchor` or `data-enc-tail` coordinate targets.)

~~~html
<div class="enc-panel" id="p1">
  <img class="enc-art" src="one.webp" alt="John turns.">
  <div class="enc-balloon" data-enc-type="speech"
       data-enc-tail="70,75"
       style="--enc-balloon-x: 8%; --enc-balloon-y: 4%; --enc-balloon-width: 45%">
    Look!
  </div>
  <div class="enc-balloon enc-balloon--breakout"
       data-enc-type="speech" data-enc-tail="70,75"
       style="--enc-balloon-x: 65%; --enc-balloon-y: 4%; --enc-balloon-width: 80%">
    Did you hear that?
  </div>
</div>
<div class="enc-panel" id="p2">
  <img class="enc-art" src="two.webp" alt="Two people recoil.">
</div>
<!-- Page-relative shared balloon, one semantic utterance. -->
<div class="enc-balloon enc-balloon--burst"
     data-enc-type="shout"
     data-enc-owner="p1 p2"
     data-enc-tail="p1:50,75 p2:50,75"
     style="--enc-balloon-x: 27%; --enc-balloon-y: 40%; --enc-balloon-width: 46%">
  What?!
</div>
~~~

- Owner lists are space-separated panel IDs, unique within the containing stage. Nested elements inherit their ancestor panel; use external placement for explicit multi-panel ownership.
- A tail list is space-separated coordinate references; the normalized pair uses a comma. Omit tails or use the visual tail-less variant for captions or disembodied speech.
- Physical position does not imply ownership; ownership never changes the coordinate origin.
- Reading sequence follows authored DOM order; multi-owner elements occur once in the narrative sequence, may be included in several guided focus regions, and do not repeat a reveal step for every owner. For shared content, the default progression anchor is the last referenced panel preceding the overlay in authored DOM order (or the first referenced panel if none precedes it). An explicit data-enc-anchor may choose another owner when intentional. This determines guided progression, not the semantic DOM order.
- Breakout is a visual composition choice, not a different semantic element. Without the enhancement runtime it must still render legibly; a static fallback or precompiled complete composition may be used when cross-context placement is not achievable in CSS alone.

#### Bounded breakout enhancement

Ordinary untransformed, unclipped panel shells support breakout through CSS layer bands. For a single rotated panel, the reader may move absolutely positioned `enc-balloon--breakout` / `enc-art--breakout` elements immediately after that panel, within its existing band/group. They must form a trailing suffix of the panel’s authored content. Width, height, inherited authored tokens/type, border offsets and the panel’s transform origin are measured before relocation; refresh remeasures in the authored context. Focus, source-text selection and scroll state survive refresh, resize and teardown. An internal index retains authored panel/owner relationships after paint ancestry changes; `data-enc-owner` remains an authored, stage-scoped ID list.

Lettering measures and wraps in the original panel before each relocation. This keeps percentage limits and the right-hand anchor in RTL. For rotated speech the reader projects the hover pivot through the panel and subtracts its local offset. A stem-tip pivot change on an individually rotated balloon gets a compensating position adjustment so its resting box stays put. Explicit owners take precedence for unqualified tail targets. External owner-relative positions use the panel padding box.

This normalization has limits. Elements with their own transforms, multiple rotated ancestors, non-absolute placement or additional enclosing clipping/stacking contexts remain in their authored location. A panel or enclosing group with opacity below 1, a filter/backdrop filter or non-normal blending also retains its breakout children, even without rotation: hoisting would change the group’s compositing. Inherited text shadows are preserved for the supported relocation cases and remeasured on refresh. A flat shaped panel’s clip also cannot be escaped by raising z-index. If moving an element would cross later local narrative content, source order takes priority and the element stays in place. Use a direct stage-level overlay with `data-enc-owner` when these arrangements require breakout paint order.

Subscribe before initialization to `enc:composition-warning` on the reader root for these fallbacks. Its `detail` (`CompositionWarningDetail`) contains `element`, `owners` (the resolved authored panel elements, or `[]` for stage diagnostics), `reason` (`narrative-order` or `unsupported-geometry` for breakouts; `invalid-page-type`, `invalid-placement` or `unbounded-stage` for stages; `invalid-tail-target` for unresolvable or interior balloon tails; `invalid-balloon-connection` for incompatible or swallowed compound connections; `invalid-effect` for unknown `data-enc-effect` presets; `invalid-cuts` for malformed or degenerate `--enc-cuts` / `--enc-panel-region` specifications) and `message`. It does not bubble into another reader. Identical warnings are deduplicated across refreshes; reinitialization starts a new diagnostic lifecycle. The event reports an authoring limitation; it does not add a reader-facing control or hide source content. Structural edits or changes to ownership metadata require destroy/reinitialization, as do stage additions/removals.

#### 6.2 Layer bands

The page/spread establishes an isolated top-level composition context. Use independent artwork masks and frame nodes, and define page-wide ordering of breakout elements.

| Page band | Default | Purpose |
|---|---:|---|
| Stage art | 0 | Artwork below panels |
| Panel groups | 1000 | Local artwork, frame, ordinary lettering |
| Foreground | 2000 | Page-level art and nested breakout art |
| Lettering | 3000 | Page-level balloons/captions and nested breakout lettering |
| Effects/SFX | 4000 | Page-wide effects or SFX |

Within a panel group, use background, art, frame, local foreground and lettering bands in that order. Within each band use authored DOM order for ties; a bounded integer --enc-z offset (e.g. -99 to 99) provides deterministic overrides without accidentally crossing bands. Explicit stage-level overlays can be placed in different bands by a documented component modifier. Arbitrarily interleaving every local layer of a transformed panel is not necessary initially.

#### 6.3 Rendering proof of concept (mandatory)

Prefer native CSS for simple pages: a narrative panel shell without clipping or an unnecessary stacking context, independently clipped art/frame children and explicit breakout paint order. Measure whether this handles actual grid layout and overlapping panels. A transformed panel may create a stacking context regardless; do not promise universal breakout via a CSS z-index trick.

If CSS alone cannot support the fixtures, prototype a small, explicitly enhanced breakout renderer that resolves panel-to-page geometry and places the necessary artwork/lettering into page-level paint layers, retaining ownership and the authored reading sequence. Evaluate runtime normalization (one live node, no duplicate accessible dialogue) and optional precompile normalization. Verify focus, selectable text, source-order accessibility, resize and teardown. If node relocation cannot preserve all of these invariants, do not silently ship it: keep direct stage-level overlays as the dependable alternative until the nested implementation passes the gates.

This is an implementation experiment, not a mandate to use canvas, a global scene graph or a general-purpose portal engine. The public authoring intent is stable; the rendering approach is not yet decided.

Clipping cannot escape an actual ancestor boundary merely by declaring a different clip setting. Breakouts may escape the panel mask but the page trim still bounds the digital composition. To cross the spine of a true spread, author in its shared stage. To reach print bleed, use its configured bleed stage. Never treat a two-page reader pairing as one authored stage.

### 7. Lettering and typography

#### Typography contracts

- Semantic roles: dialogue, narration, electronic, thought, whisper, shout and SFX; visual style can be overridden without changing semantics.
- Native HTML text supports emphasis, punctuation, ligatures, language, bidi and explicit line breaks. Use standard em/strong and br; do not invent inline markup.
- CSS token families for font family, weight, size, line-height, alignment, spacing, padding, foreground, background and stroke.
- Normal dialogue is legible at intended view size, does not require uppercase, and is not reduced to an unreadable minimum to fit.
- Font loading must be accounted for before computing geometry. Licensed bundled fonts are optional, not required. A missing font or glyph has an explicit fallback.
- Provide a text-only representation derived from the original markup for narrow viewports and accessibility.

#### Balloon tiers

**Implemented shape step (2026-12-02):** Six opt-in `enc-balloon--shape-*` presets share a pure design-space geometry model and root-scoped SVG decoration: oval, rounded rectangle, capsule, cloud, burst and angular. Explicit shape is independent of voice and does not resize or fit text. `reader.refresh()` recollects balloon choices without reader teardown or narrative node replacement; box/font changes update geometry and destroy cancels scheduled work. Existing voice presets retain their legacy paint box/inset through the same model. The [comparison](apps/docs/labs/lettering/index.html#shapes), [isolated fixture](fixtures/lettering.html) and [tests](tests/integration/balloon-shapes.spec.ts) prove this bounded step. Conservative interior bounds now feed the optional measurement step below; shape-sensitive wrapping, tails and compound balloons remain separate gates.

| Tier | Capabilities | Strategy |
|---|---|---|
| CSS baseline | Oval/rounded speech, rectangular narration, fixed-direction CSS tail, simple thought | CSS and decorative pseudo-elements |
| Geometry | Arbitrary anchored tails, curved tapered tails, burst, scalloped, dashed and electronic variants | SVG outline under selectable HTML text |
| Compound | Connected and merged balloons, multiple tails | Geometry adapter; prove with fixtures |
| Text fitting | Natural wrap, explicit breaks, width constraint and overflow diagnostics | HTML/CSS first, font measurement if needed |
| Advanced fitting | Shape-sensitive balanced line breaks, optimizing wrap against outline | Separate opt-in algorithm, not MVP |

**Author chooses placement.** The framework guarantees predictable rendering and reports overflow; it does not guess where a speaker is, auto-move balloons to avoid faces, infer panel reading order, or silently rewrite line breaks.

Pipeline:

1. Load fonts and obtain actual text metrics.
2. Layout HTML lettering with its width constraint and padding.
3. Derive an SVG outline from measured bounds and chosen variant.
4. Resolve tail target to the lettering coordinate frame; construct a joined outline without a doubled seam.
5. Recompute on meaningful font, content or stage-size changes; coalesce measurements and updates.
6. Warn for overflows or impossible targets, preserve readable fallback.

**Implemented balloon-tail step & Comical-JS decision (2026-12-03):** Evaluated `comicaljs@0.4.2` (MIT) against a focused native SVG contour splicer before choosing reuse. Comical-JS depends directly on `paper@0.12.8` (~7.75 MB unpacked across both packages), centers on an interactive HTML Canvas editor storing `data-comical` JSON state, and does not map through Enceinte's unscaled design-space affine panels or hoisted breakouts. Adopted a focused native SVG contour splicer instead (~1.1 kB gzip added to the zero-dependency runtime). `data-enc-tail` accepts space-separated `x,y` (authored panel/band/stage percentage) or `panelId:x,y` targets, supporting single and multi-tail outlines across all six shapes as well as ordinary auto-shape balloons (defaulting to oval). Curved and straight tails splice directly into the closed clockwise contour so fill and stroke share one continuous `<path>` with zero interior seam—preserving translucent fills and whisper dash patterns; thought balloons render detached trailing circles in the same `<path>`. Local CSS tokens `--enc-balloon-tail-style` (`auto` | `curved` | `straight` | `thought`), `--enc-balloon-tail-width` (`15px` default, `26px` lab example) and `--enc-balloon-tail-curve` (`0.22`) reset on `.enc-balloon`. Unqualified targets keep their authored panel origin even after rotated breakout hoisting, and inverse panel mapping (`stagePointToPanel`) handles rotated local, hoisted and cross-panel targets identically across scales. Malformed, missing-panel, inside-balloon or colliding targets are omitted without hiding text and emit deduplicated `enc:composition-warning` (`invalid-tail-target`). Proven in [unit tests](packages/enceinte/tests/balloon-tails.test.ts), the [Lettering Lab tails study](apps/docs/labs/lettering/index.html#tails), [isolated fixture](fixtures/tails.html) and [three-scale browser proofs](tests/integration/balloon-tails.spec.ts). **Implemented compound-balloon step (2026-12-03):** Sibling `.enc-balloon` elements sharing a coordinate container, rotation and layer band can connect through `data-enc-connect="<id>"` (space-separated IDs for 2+ balloon pairs or chains). The DOM-earliest member hosts one unified decorative `<svg>` (`data-enc-compound`) behind every linked balloon's live selectable HTML text; overlapping contours fuse via planar outer-boundary union (`unionPolygons`) and separated contours join via concave quadratic/cubic bridges (`--enc-balloon-bridge-width`, default `24px`, reset locally on `.enc-balloon`), with any member's `data-enc-tail` targets spliced into the same continuous `<path>` (zero interior seam under translucent fills and dashed whisper outlines). Invalid, cross-panel, rotated-mismatch or completely swallowed connections emit deduplicated `enc:composition-warning` (`invalid-balloon-connection`) and retain readable individual outlines; without JS, ordinary HTML balloons and borders remain in reading order. Proven in [unit tests](packages/enceinte/tests/balloon-compound.test.ts), the [Lettering Lab compound study](apps/docs/labs/lettering/index.html#compound), [isolated fixture](fixtures/compound.html) and [three-scale browser proofs](tests/integration/balloon-compound.spec.ts). Together with the six shapes, single/multi-tail geometry, Comical-JS evaluation and Pretext `measureLineStats()` measurement adapter, the **core M2 Lettering gate is passed**; optical/contour-sensitive line wrapping and shared appearance APIs remain optional follow-up gates.

**Directional stems and paragraph groups.** The [Lettering Lab study](apps/docs/labs/lettering/index.html#groups) uses eight physical directions in balloon-local space. A ray from the member centre finds its last intersection with the sampled, joined outline. The stem continues from there for 32 design pixels by default. The existing length token sets this distance for directions and caps the distance for coordinate targets. Both forms share stroke clearance, voice styling, collision handling and warnings.

The reader temporarily applies `enc-balloon` to direct paragraphs of `enc-balloon-group`. A column of measured paragraphs supplies the offsets for the same compound renderer used by `data-enc-connect`. The first paragraph hosts one decorative SVG. Top directions on the group originate in the first paragraph, the rest in the last. A direction on an individual member originates in that member. The wrapper owns position and supplies inherited tail and bridge settings. Each paragraph keeps local size and shape controls. Authors supply every paragraph break and reserve room for the composition.

**Current lettering model (0.1.0).** The reader bundles Pretext for automatic layout. The optional `enceinte/lettering` entry adds read-only measurement and width estimates. Both use [the same typography reader](packages/enceinte/src/lettering/typography.ts) for styled runs, case conversion, explicit line breaks and unsupported font settings. Unsupported settings leave widths to CSS and retain DOM diagnostics. A language tag rejected by Intl uses English casing for measurement while the source HTML keeps its original language. Balloon and caption maximum widths resolve percentages against the unscaled containing block's padding box before applying the remaining space constraint. [Browser coverage](tests/integration/lettering-typography.spec.ts) includes a nested block at reduced scale, calculated lengths, language fallback and teardown.

**Text and geometry.** A batched native `min-content` pass measures each block balloon with contour floats disabled. Automatic widths respect that floor within the available space and authored limits. Pretext scores candidate line breaks, the browser wraps the original text, and the resulting dimensions determine the outline, connections and tails. Read-only diagnostics compare live text ranges against the balloon box independently of generated decoration. They retain the conservative safe-area check for an explicitly constrained text body. These checks do not claim pixel-perfect glyph containment inside irregular silhouettes.

**Original measurement prototype (2026-12-02, superseded by the current model above):** `enceinte/lettering` is a separate optional ESM/type entry bundling Pretext 1.0.0. A connected explicit shape and direct `enc-balloon-text` body provide unscaled geometry and native text bounds. Current uniform-text height predictions must agree with real HTML within one design pixel before read-only width estimates are enabled. The search holds height and type size fixed, reuses prepared metrics and respects author width limits. Mixed metrics, unsupported settings, native text-box overhang, scrolling bodies and disagreements retain DOM diagnostics and no suggestion. A browser-reported overhang may still lie within the larger safe region; it is distinguished from a wrapping mismatch. No source duplication, font shrinking, line rewriting or implicit layout mutation occurs. Font waits are abortable, stale/removed source is rejected and optional code loads only on the [fit workbench](apps/docs/labs/lettering/index.html#fitting). The [independent fixture](fixtures/measurement.html), [browser matrix](tests/integration/lettering-fitting.spec.ts) and packed-artifact checks prove the bounded contract. Full notices and provenance ship with the optional module and deployed app. Candidate widths remain estimates until applied and remeasured; optical balancing, rich-inline prediction, variable-width contour wrapping and tails remain further work.

#### 7.3 Preset-first creative authoring

Enceinte should feel like a creative toolkit rather than a low-level geometry API. Authors must be able to compose an attractive comic with a small number of classes. Presets are namespaced, parameterized and composable; they expose ordinary CSS tokens for fine control and never require an internal renderer API. The default result should look intentionally comic-like, not like unstyled document text.

Four coordinated preset families are part of the public offering: themes, composition layouts, lettering and effects. Use Sass registries to generate predictable classes and documentation; component-level CSS variables support per-book, page, band and element overrides.

##### Themes and color roles

Noir is the flagship and proposed default authored theme; use dark charcoal page/gutter surfaces, near-black ink, warm off-white dialogue and parchment narration, with restrained dramatic accents. Provide a separate dark reader chrome by default. The host/reader's light/dark UI toggle must never recolor the author's artwork, canvas, lettering or page theme. An explicitly selected authored theme is a deliberate document decision.

| Preset class | Palette: canvas, surface/ink, paper/text, accents | Suggested type pair |
|---|---|---|
| enc-theme-noir | #121318, #262A32, #E8E3D8, #A83F45, #D9AC6E | Oswald / Comic Neue |
| enc-theme-pulp | #F1E4C7, #26221E, #BA3834, #DFAE44, #527D91 | Bangers / Kalam |
| enc-theme--neon | #10111F, #24213A, #56E1E8, #F64E9F, #EDEAF6 | Rajdhani / Orbitron |
| enc-theme-manga | #FFFFFF, #E1E1E1, #A4A4A4, #373737, #101010 | Noto Sans / Comic Neue |
| enc-theme--gothic | #151416, #28222B, #77464C, #A59A83, #DDD4C5 | Cinzel / Crimson Pro |
| enc-theme--ligne-claire | #F5F1E5, #28363B, #A8C6CE, #DCAD82, #C5D0AE | Comic Neue / Noto Sans |

These are initial creative palette proposals, not a requirement that all listed colors are used as foreground/background pairs. Theme fixtures must verify suitable text contrast and borders. Deliver Noir, Manga and Pulp first; additional themes follow through the same registry, not through special-case code.

Use storytelling-oriented semantic tokens rather than generic application status colors. An illustrative Noir token set:

~~~css
.enc-theme-noir {
    --enc-page-background: #121318;
    --enc-gutter-color: #1c1d24;
    --enc-ink: #09090b;
    --enc-paper: #e8e3d8;
    --enc-dialogue-bg: #f5f1e8;
    --enc-dialogue-color: #121318;
    --enc-thought-bg: #cbd2dc;
    --enc-caption-bg: #d9ac6e;
    --enc-caption-color: #121318;
    --enc-impact: #ba4645;
    --enc-atmosphere: #536c83;
    --enc-font-dialogue: "Comic Neue", sans-serif;
    --enc-font-narration: "Crimson Pro", Georgia, serif;
    --enc-font-title: "Oswald", sans-serif;
    --enc-font-sfx: "Bangers", sans-serif;
    --enc-font-electronic: "Rajdhani", sans-serif;
    --enc-font-handwritten: "Kalam", cursive;
}
~~~

Theme variables also establish border, padding, typography weights, line height, spacing and lettering defaults. Sizes are authored design lengths and scale uniformly with the book. Do not use theme switches based on screen width. A theme change may change typesetting, so it is author-controlled and tested as part of the composition.

##### Typography and lettering presets

Start with roles for chapter/title, dialogue, narration, thought, handwritten notes, electronic speech, and SFX, with meaningful fallback fonts and weights. Candidate font families in the table/token example are suggestions; verify licenses and glyph coverage before any distribution. A compact redistributable font collection is preferred; no forced external font requests. Preserve selectable HTML text, font-swap handling and explicit breaks. Ship type presets, not just font names.

| Lettering preset | Default intent |
|---|---|
| enc-balloon (speech) | Rounded outline, tapered tail, contrasting readable text |
| enc-balloon--whisper | Dashed or restrained outline, softer italics |
| enc-balloon--thought | Cloud outline and dotted tail |
| enc-balloon--burst | Angular burst for shouting/impact |
| enc-balloon--electronic | Angular/electric outline and appropriate lettering |
| enc-balloon--telepathy | Distinct outline/color and optional tail-less presentation |
| enc-caption--narration | Rectangular caption with coordinated paper/ink |
| enc-caption--internal | Distinguishable internal narration style |
| enc-sfx--impact | Bold display face, outlines and dramatic emphasis |

Table status in 0.1.0: shipped rows are `.enc-balloon` (default oval speech), `.enc-balloon--whisper`, `.enc-balloon--thought`, `.enc-balloon--electronic` and `.enc-caption--narration`. Shouting uses `.enc-balloon--shout` (bold, default `burst` shape; explicit shape modifiers are `.enc-balloon--shape-<name>` for `oval`, `rounded-rectangle`, `capsule`, `cloud`, `burst`, `angular`), and sound effects use `.enc-sfx` (`--enc-sfx-*` tokens). `enc-balloon--burst` (as a voice row name), `enc-balloon--telepathy`, `enc-caption--internal` and `enc-sfx--impact` are unimplemented proposal names.

Visual presets are modifiers; in 0.1.0 `data-enc-type` is stage page-type metadata, not a lettering voice attribute. Use explicit classes and tokens for voice; do not infer narrative semantics solely from color, outline or animation. Themes supply the component variables; individual authors can change shape, fill, border, padding, type and tail.

##### Layout recipes in the labs

Continue to support structural grid/splash/freeform presets from section 5.3. Add story-oriented recipes as optional aliases or additions: establishing (wide lead plus detail panels), reaction (wide shot and reaction strip), conversation (balanced dialogue), montage (asymmetric sequence), cinematic (wide rows), spotlight (large feature plus small details), duel (opposing frames), fragment (overlap/inset). Each recipe declares its track proportions/shape expectations and required definite height or flow tracks; it must work on a bounded band as well as a page. No recipe may resize/reorder panels based on viewport.

The curated initial library should include 6–8 thoroughly tested compositions, a few complete themes, the core lettering variants, and a foundation of media/effect presets. Expand through fixtures rather than generating hundreds of combinations.

Complete composed examples belong inside the six labs, with artwork, typography, source markup, theme/layout variations and motion media beside the working result; a separate preset gallery is no longer a product deliverable. Every reference scene doubles as an automated visual/semantic regression fixture. Use deterministic static states for snapshots and opt-in motion comparisons.

### 8. Reader is a first-class digital publishing module

The reader consumes the document's authored stages. It controls how much of the composition is visible and how the reader moves through the story. It does not dictate the layout. Static documents without reader JavaScript retain a continuous, readable sequence of stages.

| Mode / preset | Behavior |
|---|---|
| Continuous (default) | Normal vertical scrolling, complete authored stages, fit width by default; optional maximum reading width |
| Endless | Continuous mode with zero gaps via enc-reader--endless; preserves ordinary and long stages |
| Page | Previous/next authored page; fit the page, except elongated stages which retain their scrollable height |
| Spread | Pair compatible ordinary pages, obey cover/placement rules and reading direction; keep true authored spreads intact |
| Guided | Optional walk through authored panel order, camera frames existing geometry and owned overlays |
| Detail | Optional individual balloon/region focus within guided mode |
| Overview | Chapter/page thumbnails and jump-to-page |

The 0.1.0 reader supports `continuous`, `continuous-spread`, `page`, `spread` and `panel`. Panel mode frames the rotated corners of each panel and its owned breakouts in source order. Unowned stage or band lettering and semantic headings or paragraphs join the nearest panel by distance from their center to its bounds. The first panel wins ties. Zoomed page turns start at the leading edge of the book. Window-scrolled hosts can supply their sticky toolbar height with the reader’s `scroll-margin-top`.

Browser printing temporarily lays out all stages in continuous order for enhancement. Print styles release scrollports, turn off reveals and parallax, and scale pages and true spreads with container-relative zoom. Screen layout resumes with the same reading stop. This covers ordinary browser printing only.

Endless removes the gap in continuous presentation. The broader guided navigation proposal below includes capabilities beyond panel mode, such as individual balloon focus.

**Implemented mixed reading sequence.** Each standalone prose section is a reflowing reading stop in source order. In page and spread mode, inactive prose is hidden until its turn. Print and teardown restore the complete reading sequence. Stage indices remain stable across prose insertions. While reading prose the position carries a zero-based `proseIndex`, a `stageIndex` of −1 and the section ID in `pageId`. The [package reference](packages/enceinte/README.md#reading-order-zoom-and-saved-positions) describes target resolution and progress.

Synthetic pairs use non-shrinking slots. The rendered gap comes out of the available width before fitting. Physical order follows reading direction independently of text direction, and oversized rows align to the scroll container’s starting edge.

**0.1 reader implementation.** The reader controller coordinates `mount.ts`, `navigation.ts`, `layout.ts`, `position.ts` and `history.ts`. Layout batches stage geometry reads before applying transforms. Both spread modes step by row. Scroll tracking uses a 35% reading line to select the active stop, gives the final short stop priority at the bottom, and reports the viewport-top fraction for restoring bookmarks. Hash writes encode IDs and retain host history state. Back to a hashless entry restores the configured initial target or first stop.

#### 8.1 Mobile policy: composition first

A narrow viewport is not permission to alter the artwork or story order. Both desktop and mobile default to continuous intact compositions, with fit-width sizing and an optional max width on larger screens. Keep all panels, irregular masks, overlapping art and cross-panel balloons in their authored relationship.

- Never automatically enter guided mode just because the device is mobile.
- Never use responsive CSS breakpoints to stack, remove, crop or reorder panels within a fixed composition.
- A pure `setZoom()` update reuses the existing authored layout, changes stage transforms and slot footprints, and restores the viewport anchor. Pending refreshes, changed design widths and host resizes still trigger full layout. Font completion and explicit refresh update lettering.
- Retain native scroll, native browser zoom and optional reader zoom/pan. Offer fit-width (common book scale), actual size (1 design px = 1 CSS px before browser zoom) and explicit fit-composition (whole stage scale). Wide spreads and dense lettering may require deliberate zooming, but should not be silently fragmented.
- A long or auto-height authored stage retains its scrollable length, even in paginated reading.
- The default mode resolution is explicit saved reader/user preference (if enabled), then author-configured initial mode, then continuous. Breakpoints can resize the viewport or adjust reader chrome, not silently change the selected reading mode. Offer single-page or guided mode as a choice if appropriate.
- Do not use mandatory scroll snapping or lock screen orientation. Normal browser scrolling is the primary mobile interaction. Keep controls keyboard accessible and let browser gestures continue to work.
- A text-only transcript is complementary to the original composition, not a mandatory mobile substitute for it.

#### 8.2 Continuous layout and performance

Use native document scrolling or a deliberately scoped native scroll container. Avoid simulated wheel motion, forced scroll virtualization, or JavaScript-driven repositioning per scroll tick.

- Reserve fixed panel/band dimensions or stable intrinsic image proportions before loading images; derive auto-height flow at design width and reserve scaled scroll footprints. Current fit-width scale is min(1, available reader width / widest authored stage width); ordinary pages and true spreads share that scale. A true spread is twice the book design width, so its presence also reduces ordinary-page display size. The reader’s own width may be capped by the host. `fit-composition` (subject to its 2.2 height/width ratio cutoff) and reader zoom (`setZoom`, numeric factors clamped to 0.1–4, `actual`) are implemented in 0.1.0; retaining ordinary-page scale with horizontally scrollable spreads instead of common-scale fitting remains a future presentation option.
- Long, flow and fixed stages use the same authored CSS geometry and book-wide typography scale. The unscaled design stage must be invariant across resize; only its outer display transform and scroll footprint change.
- Load art lazily and preload likely upcoming content; do not initially fetch an entire long archive of high-resolution images. Use browser image loading and responsive sources where appropriate; a host may provide asset variants.
- Keep document order and anchors intact; optional later virtualization must preserve dimensions, active focus, readable text and restoring a location. Never dismount the active unit.
- No mandatory snap. Optional soft snapping belongs to page mode or explicit reader preferences, not endless.
- Use viewport observation for the active unit and render-time effects. Determine the active unit by a stable viewport reading anchor (e.g. center or a documented focus line), not by percentage of the stage visible: a very tall canvas may never meet a whole-stage intersection threshold.
- Optional chapter loading appends to the declared finite sequence; loading failures must not trap navigation or erase already readable content.

#### 8.3 Guided composition integrity

Scope in 0.1.0: shipped `panel` mode frames each panel and its owned breakouts in source order. Multi-owner shared focus regions, explicit author focus rectangles and individual `Detail` balloon focus described below are unimplemented proposals.

Guided mode is a camera over the existing composition, not a second layout engine. Fit the union of the transformed panel bounds and its visible owned lettering/art, clamped to the authored stage. Shared elements belong to several focus regions without duplicating their semantic content. Include nested/external breakout balloons when framing; never cut off a relevant tail or dialogue simply because its text extends beyond the nominal panel.

An author may declare an explicit focus rectangle for exceptionally complex compositions; if a viewport cannot legibly frame the relevant region, use an explicit warning or a full-composition view instead of rearranging it. Cross-panel dependencies and multi-owner elements are reasons to preserve context. Guided mode must remain an opt-in reading choice, not the default accessibility fallback.

#### 8.4 State and lifecycle

0.1.0 public type summary (exact readonly interfaces live in `packages/enceinte/src/reader/create-reader.ts`):

~~~ts
type ReaderMode = 'continuous' | 'continuous-spread' | 'page' | 'spread' | 'panel';

type ReaderPosition = {
  readonly pageId: string | null;
  readonly stageIndex: number; // -1 while on standalone prose
  readonly proseIndex?: number;
  readonly stopIndex: number;
  readonly stopCount: number;
  readonly visibleIds: readonly (string | null)[];
  readonly canPrevious: boolean;
  readonly canNext: boolean;
  readonly offsetY: number; // 0–1 fraction of displayed stop height at viewport top
  readonly panelIndex?: number;
  readonly panelCount?: number;
};
~~~

Shipped API (named exports from `'enceinte'`): `createReader(root, options)` returning `Reader` with `next()`, `previous()`, `goTo(target)`, `setMode(mode)`, `setZoom(zoom)`, `setMotion(motion)`, `triggerEffect(element)`, `refresh()` and `destroy()`. Shipped namespaced DOM events on the reader root are `enc:reader-ready`, `enc:page-enter`, `enc:page-exit`, `enc:position-change`, `enc:effect-enter` and `enc:composition-warning` carrying typed `detail` objects. (`enc:panel-enter`, `enc:panel-exit`, `enc:reveal`, `enc:advance` and `enc:scroll-progress` were proposal names and are not dispatched.)

- A single navigation state drives history, keyboard input, view transitions and effects. In continuous mode it derives from the scroll anchor; next/previous may navigate to authored anchors but never disable free scrolling.
- Use the stable ID of the active stage plus a normalized vertical offset for restoring long-canvas reading progress. The offset identifies the document-local point aligned with the viewport reading anchor, subject to scroll bounds.
- Deep links may use HTML IDs and an optional encoded normalized point/step. URL serialization and local progress storage are opt-in; browser back/forward should restore position predictably. Do not write history for every scroll event or remotely track users.
- Navigate in authored sequence. data-enc-direction (ltr or rtl) describes horizontal navigation and spread pairing direction, independent of HTML dir for text bidi; vertical continuous flow preserves source order.
- Mode changes preserve location as closely as possible, including a long stage's offset or active panel, rather than jump to the beginning. Exiting guided/motion mode exposes all lettering.
- Scope keyboard and touch controls. Leave native browser scrolling and zoom intact; use reader camera transforms only for explicit zoom/pan or guided transitions.
- Reader destroy removes listeners, observers, animations and generated wrappers.

### 9. Motion, media, effects and narrative progression

Three kinds of effect, one lifecycle:

| Kind | Examples | Implementation |
|---|---|---|
| Visual | Grain, halftone, ink, vignette, speed lines, tint | CSS, SVG and authored layers |
| Motion | Shake, pulse, flicker, pan, parallax, fade | CSS keyframes or Web Animations API |
| Narrative | Step reveal, panel entrance, camera transition | Reader state and declarative triggers |

Effects are parameterized presets, not executable code embedded in attributes. Native animated imagery, looping video, layered parallax, scroll-driven effects, animated lettering and visible-only playback are core features. Ambient effects and cinematic motion are standard extensible capabilities. Start with a curated subset, then add more only with real fixtures.

Properties include preset name, trigger, delay, duration, easing and intensity. Style-only effects use CSS modifiers/tokens; reader-dependent effects use data-enc-* metadata. An extensible registry validates names and maps each preset to typed behavior. Multiple effects can compose through separate render wrappers or explicitly supported composition; do not fight over a single CSS transform.

**Reveal rules (unimplemented sequential step-reveal proposal — not 0.1.0):** Shipped 0.1.0 reveals are `data-enc-effect` presets with `data-enc-trigger` (`enter`, `stage`, `manual`) and `data-enc-effect-replay`, never hidden in authored HTML. In the proposal below, sequential presentation enables `data-enc-reveal="step"` elements assigned to a progression anchor. Elements are visible by default without runtime. Ordinary continuous/endless and other non-sequenced modes show the final composition. Do not hide a balloon pending clicks merely because a scrolling reader passes a reveal step; explicit motion/sequenced presentation may optionally animate upon viewport entry without withholding the story. Advance reveals the next item, then moves to the next panel; previous reverses this deterministically. Seeking directly reconstructs visibility from the new position, without replaying every animation. Do not implement narrative timing as a chain of setTimeout callbacks.

Trigger lifecycle: shipped events are `enc:reader-ready`, `enc:page-enter`, `enc:page-exit`, `enc:position-change`, `enc:effect-enter` and `enc:composition-warning` (`enc:panel-enter/exit`, `enc:reveal`, `enc:advance` and `enc:scroll-progress` below are unimplemented proposal names). In continuous mode, use stable viewport entry/exit thresholds with hysteresis; a long stage need not be fully visible to enter, and rapid scroll must not retrigger effects repeatedly unless requested. The controller cancels stale effects on seek/change/destroy. Reduced-motion settings make transitions instant or replace motion with safe static equivalents; no story information depends solely on animation or timed exposure. Avoid flashing/strobing effects.

#### 9.1 Preset catalog and shared execution model

| Category | Presets |
|---|---|
| Atmosphere | rain, snow, fog, dust, embers |
| Lighting | vignette, glow, flicker (non-strobing), light rays |
| Depth | parallax, depth-of-field, focus shift |
| Motion | shake, pulse, drift, hover, bounce |
| Reveal | fade, dissolve, wipe, typewriter, sequential word reveal |
| Comic texture | halftone, grain, speed lines, ink |
| Cinematic | pan, crossfade, zoom, mask reveal |
| Color grading | sepia, noir, dream, flashback, monochrome |

These are intended catalog entries, not all mandatory in the first milestone. Prioritize parallax, fade, shake, vignette, halftone, speed lines, simple rain/fog, typewriter, and scroll progression. Effects apply to art, balloons, SFX, panels or stages; decorative ambient overlays use enc-effect and inherit geometry/layering/clipping rules. Decorative effects must not consume pointer events or accessibility focus. Combinations have separate composition channels or tested stacking order.

| Trigger (data-enc-trigger) | Meaning |
|---|---|
| enter | On relevant element/stage viewport entry |
| exit | On leaving |
| visible | Active only while visible |
| scroll | Progress driven by viewport interaction |
| advance | On explicit reader progression |
| click | On accessible explicit user action |
| hover | Supplemental pointer interaction, not the only access route |
| idle | Ambient activity subject to visibility and motion preference |

The common configuration includes duration, delay, easing, repetition, intensity and direction; document default units. CSS tokens provide parameterized visual values; metadata selects registered behavior. Use one trigger/progress model for media, lettering and visual effects, not independent timers per feature. The reader owns scheduling and cancellation; effects remain local to a composition unless an explicit camera action is requested.

Implemented `data-enc-trigger` values are `enter`, `stage` and `manual`; the `scroll`, `advance`, `click`, `hover` and `idle` rows above are unimplemented trigger proposals. Snippet below uses current 0.1.0 names:

~~~html
<div class="enc-panel">
  <img class="enc-art" src="alley.webp" alt="A dark alley.">
  <div class="enc-effect enc-effect--rain" aria-hidden="true"
       style="--enc-atmosphere-opacity: 0.7"></div>
  <div class="enc-effect enc-effect--vignette" aria-hidden="true"></div>
  <div class="enc-balloon enc-balloon--shout"
       data-enc-effect="shake"
       data-enc-trigger="enter">WHAT?!</div>
</div>
~~~

#### 9.2 Layered parallax (core)

Parallax is an optional transform channel on independent art layers. A layer may have a depth factor, direction and bounded displacement in authored design px. Default driver: scroll; pointer, explicitly requested orientation, reader camera and ambient time are further drivers. Do not require permission for ordinary scrolling or automatically request device orientation.

~~~html
<div class="enc-panel">
  <img class="enc-art enc-art--background" src="mountains.webp"
       alt="Mountains." data-enc-parallax="0.2">
  <img class="enc-art" src="forest.png" alt=""
       data-enc-parallax="0.5">
  <img class="enc-art" src="character.png" alt="A traveler approaches."
       data-enc-parallax="1">
  <img class="enc-art enc-art--foreground" src="branches.png" alt=""
       data-enc-parallax="1.5">
</div>
~~~

Proposed contract: factor is a signed relative multiplier (zero disables movement); the shared scroll progress maps from 0 at viewport entry to 1 at exit, with a neutral midpoint at 0.5. Multiply centered progress by configured design-unit displacement and factor; default scroll axis is vertical. Define movement relative to the declared reference stage rather than arbitrary viewport pixels, so design geometry remains consistent. Evaluate a precise default displacement and entry/exit geometry in the spike, including very tall stages and guided mode. Separate authored transform, parallax displacement, animation and reader camera. Never accumulate transforms each frame.

Use the panel's art mask after motion; warn when movement exposes unintended blank pixels (authors may use overscan). Breakout layers use their declared composition rules. Pause updates when offscreen, when document visibility is lost, or when motion is disabled. Preserve the static composition at zero motion.

#### 9.3 Native animated artwork and video (core)

enc-art applies to native img, video and picture elements through the same position, fit, mask, transform, layer, opacity and blend contract. For picture, the wrapper is the art geometry carrier and the inner img fills it with the configured fit and focal point. Support static and animated image formats supported by the consumer browser; native video with source alternatives can provide full animated panels, character movement, weather backgrounds and isolated overlays. Do not build a codec/transcoding engine.

~~~html
<div class="enc-panel">
  <video class="enc-art enc-art--background"
         src="rainy-street.webm" poster="rainy-street.webp"
         muted loop playsinline preload="metadata"
         data-enc-play="visible">
  </video>
  <picture class="enc-art">
    <source media="(prefers-reduced-motion: reduce)" srcset="character.webp">
    <img src="character.gif" alt="A character shivering in the rain.">
  </picture>
  <div class="enc-balloon">It's been raining all night.</div>
</div>
~~~

For animated panels, recommend `muted loop playsinline data-enc-play="visible"` with a poster. Native `loop` controls repetition; the reader preserves ongoing playback across layout updates, pauses offscreen, tab-hidden or reduced-motion video, and resumes when eligible. The optional `enter` policy uses the same visibility lifecycle but does not restart a video after native completion during that binding; native looping remains honored. `manual` leaves playback to the user or host. These are the three implemented policies; advance-triggered playback remains unimplemented. Respect browser playback decisions; if automated muted playback is blocked, retain poster and accessible manual play. No automatic audible playback. Preserve authored dimensions while loading, and avoid preloading all high-resolution video. Source, poster and alt/accessibility descriptions must not be hidden essential information. Meaningful spoken content requires captions/transcript and accessible controls.

Animated GIF/WebP/APNG may lack runtime pause/seek controls comparable to video: authors must provide a static equivalent where motion is optional (e.g. picture source with reduced-motion media query, or documented static fallback metadata). Prefer controllable video for precise timing. With JS disabled, video remains at its poster/manual playback state and all essential dialogue remains visible; animated images need a static alternative and may still animate if the browser has no reduced-motion preference. The enhanced reader provides a motion-pause control that switches animated imagery to its still, where provided. No mandatory motion to understand the story.

#### 9.4 Scroll-linked effects and animated lettering

Unimplemented post-M4 sketch (not current syntax): `fade-in`, `scroll` triggers and `data-enc-range` are proposals. Shipped reveals use `data-enc-effect="fade"` with `data-enc-trigger="enter"` (plus `data-enc-effect-replay` for re-entry), and shipped parallax uses `data-enc-parallax` with `--enc-parallax-range`.

~~~html
<img class="enc-art" src="monster.png" alt="A creature emerges."
     data-enc-effect="fade-in" data-enc-trigger="scroll"
     data-enc-range="20,60">
~~~

For scroll-linked presets, a normalized range selects the segment of the owning target's documented viewport-entry-to-exit progress; clamp outside the range, reverse predictably when scrolling backward. Use an explicit progress source, not multiple competing scroll listeners. For tall compositions use viewport interactions rather than percentage of entire stage visible. CSS scroll-linked animation or a coalesced reader scheduler may implement the contract; browser feasibility must be tested.

Lettering effects include shake, drift, dissolve, expansion, typewriter, word-by-word reveal and impact SFX. Layout text from its final complete content before animation so geometry remains stable; animate appearance, not line wrapping or balloon size by default. Do not split accessible text into per-letter dialogue nodes or withhold essential dialogue in ordinary static/continuous mode. Animation must have a final state and reduced-motion/skip behavior.

Camera pan/zoom/focus inside authored art is distinct from steering the reader viewport. Reader camera animation only applies during an explicit guided or cinematic interaction; ordinary scrolling remains user-controlled. No surprise view jumps.

#### 9.5 Interaction and graceful fallback

Optional standard HTML links, buttons, accessible hotspots, annotations, translations, character details and reveal controls can augment artwork. Do not introduce a proprietary scripting language or game engine. Branching narrative graphs are deferred; conventional chapter links already work.

**Invariant:** Every composition has a valid static state. The reader may pause motion, suppress parallax and animated media, or use a text transcript. No story information depends exclusively on timed animation, color, pointer or sound. Honor reduced motion, avoid flashing, and make print use stills and final text. The richer layers never alter the fixed design-stage geometry or consume narrative reading order.

### 10. Rendering, runtime and packaging

**CSS baseline:** scoped styles, fixed design width, auto-height vertical flow, optional bands, native continuous stage layout, configurable gaps and endless preset, authored dimensions/ratios, local artwork clipping, default frames, page overlays, static lettering, image transformations, themes and print. All narrative text visible; unknown enhancement options degrade safely. Without JS, retain a readable design-size scrolling layout if universal CSS-only uniform scaling cannot be proven; do not substitute responsive panel reflow. Fit-width enhancement must reserve scaled scroll dimensions (prototype CSS vs runtime). Basic nested art transforms remain CSS-only; cross-context breakouts have a documented fallback until enhanced rendering is initialized. Dynamic SVG tails cannot be promised without JS or precompiled output; provide a fixed/default tail or omit one in static fallback.

**TypeScript runtime:** small controllers for geometry, lettering, document indexing/validation, reader, effects and media. Feature initialization is explicit and scoped to a root. A later optional CLI can pre-render SVG decoration and perform lint/validation for JS-free static publishing. The compiler is an optimization, not a mandatory format converter.

**SVG:** decorative paths, irregular frames and clip geometry. Native HTML remains text and accessibility source; do not rasterize the comic. Generated SVG is decorative/hidden from assistive technology unless it carries intentional semantic art. Avoid external SVG IDs collisions across pages and multiple reader roots.

**Delivery:** one npm package initially (proposed name enceinte; availability pending), with independently importable enceinte.css and ESM entry points. Sass source and variables are optional customization inputs. No peer requirement for Bootstrap, Vue, React or a runtime framework.

The optional Node-only `enceinte/vite` entry exports `fontNotices()` for Vite configuration. It emits bundled font licenses and provenance to `licenses/fonts/` in the consumer's build without adding browser code or duplicating font binaries. The docs app, six comic apps and isolated packed consumer each use this integration. The packed check compares every emitted notice with its packaged source. Other build tools retain their own asset-copy mechanism. Until hosting is configured, the package README explicitly links to the six lab sources and gives repository startup instructions; a confirmed public lab URL remains a first-publication requirement.

**Implemented workspace boundaries (0.1.0)**

The library publishes from `packages/enceinte`. Each private app imports `enceinte` and `enceinte/style.css` and builds from its own HTML entry points. The docs app alone imports the optional lettering measurement module. Its examples must work independently of the comics. The isolated packed build includes the six main HTML and CSS examples, and a separate browser fixture compares their rendered styles with the live studies.

The [docs Vite configuration](apps/docs/vite.config.ts) builds the standalone specimen book and six labs with relative asset paths (`base: './'`) and preserved font and Pretext notices (`fontNotices()`, `letteringNotices()`), deployed as a static site via the [GitHub Pages workflow](.github/workflows/deploy-docs.yml). External comic workspaces live in their own separate repository. See the [hosting instructions](README.md#release-and-hosting).

The following original layout sketch illustrates module responsibilities. Actual file paths follow the [workspace map](README.md#products-and-boundaries).

~~~text
src/
  scss/
    _tokens.scss
    _book.scss
    _page.scss
    _panel.scss
    _art.scss
    _lettering.scss
    _typography.scss
    _media.scss
    _effects.scss
    layouts/
    themes/
    enceinte.scss
    print.scss
  ts/
    document/
    geometry/
    lettering/
    reader/
    effects/
    media/
    index.ts
  types/
examples/
  fixtures/
tests/
  unit/
  browser/
  visual/
docs/
~~~

Use Vite library mode (or equivalent), TypeScript, Dart Sass, Stylelint, and browser/visual tests with Playwright. Publish CSS, ESM and declarations plus optional SCSS source. Keep third-party dependencies behind adapters and audit license, bundle size and lifecycle behavior. Public markup and CSS tokens are versioned alongside JS APIs.

### 11. Explicit DO NOT list

| Do not | Instead |
|---|---|
| Build a browser editor or a general-purpose graphics application | Build documented authoring conventions and deterministic rendering |
| Fork Bootstrap or depend on its global grid/reset | Borrow its component API, Sass presets and CSS variables |
| Invent a markup DSL or mirror source in a second mandatory JSON format | Author ordinary HTML |
| Ship two incompatible authoring syntaxes | Canonical classes/data attributes; wrappers only if they compile to the same contract |
| Require React, Vue, Lit or a heavy graphics runtime | Standards-based CSS/DOM/SVG; optional adapters |
| Rasterize text, speech balloons or entire pages as the default | Keep text selectable, searchable and accessible |
| Treat every panel as overflow:hidden | Clip artwork separately and support nested/external breakout |
| Equate image bounds to panel bounds | Independent framing, focal point, transform and mask |
| Require pre-cropped, stretched or rotated source images | Apply non-destructive artwork transforms |
| Confuse artwork, panel, page and reader transforms | Separate coordinate spaces and animation channels |
| Maintain unrelated frame and mask definitions | Derive both from one shape geometry |
| Force all lettering inside a panel or force all breakout outside it | Support local, nested breakout and external markup |
| Infer ownership from physical position | Use ancestor or explicit owner references |
| Hardcode one page ratio, require printed numbers or require panels | Format presets, page variants, stable IDs and configurable geometry |
| Treat safe area as a clipping boundary | Preserve author-controlled overlap and bleed |
| Confuse synthetic and authored spreads | Model shared stages explicitly |
| Assume higher z-index crosses stacking contexts | Explicit composition bands and page siblings |
| Require all panels to be rectangular grid cells | Allow freeform placement and reusable geometry |
| Equate layout with reading order | Logical DOM sequence, stable IDs and explicit ownership |
| Infer mobile layouts by collapsing fixed page columns | Fit-width continuous mode; explicitly author alternative layouts |
| Force narrow-screen users into guided mode | Offer guided mode as an explicit user choice |
| Make physical page dimensions or viewport height universal | Support fixed or auto-height stages at the book design width |
| Equate endless scrolling with moving panels into a responsive column | Stack complete authored stages, optionally with zero gap |
| Let endless scrolling silently merge coordinate systems | Author genuinely cross-seam content within one shared long stage |
| Require snapping, scroll hijacking or a server to read a continuous comic | Native scroll, optional gap controls and finite static documents |
| Hide dialogue in continuous mode waiting for advance/reveal interactions | Show final composition unless the reader explicitly enables sequenced presentation |
| Lose reading location on a long canvas or mode change | Stable IDs and normalized anchor offset |
| Assign raw viewport pixels to authored coordinates | Use fixed logical design CSS pixels, optionally resolved percentages, and uniform scaling |
| Require every page to have a height or aspect ratio | Allow auto-height flow of authored panel and band geometry |
| Resolve percent heights against indefinite flow boxes | Require definite bounds or use design lengths |
| Let absolute overlays accidentally expand or collapse narrative spacing | Reserve explicit layout space for desired overlap/negative space |
| Scale text, borders or panels independently on resize | Scale the entire design stage uniformly |
| Scale via transform without correcting scroll footprint | Reserve displayed size in the outer native scroll layout |
| Scale fonts down automatically until text fits | Report overflow and preserve author's control |
| Auto-place balloons or infer speaker positions by default | Author bounds and targets; optional algorithms later |
| Make authors draw every balloon tail by hand | Standard geometry and safe presets |
| Require a font vendor or distribute unlicensed fonts | Theme tokens, fallbacks, verified licensing |
| Trigger critical story content only with animation or gestures | Visible static fallback and keyboard/touch-independent navigation |
| Use separate timers as narrative state | Explicit reader progression state and cancellable effects |
| Clone text for guided reading or take over global events | Camera views and scoped controllers |
| Hide narrative information from assistive technology using visual-only order | Preserve semantic DOM and meaningful image descriptions |
| Import arbitrary executable content through attributes or inject unsanitized markup/SVG | Enumerated declarative options, normal DOM APIs, trusted assets and sanitization when content is untrusted |
| Mandate a compiler, server, database or network service | Static files and opt-in build conveniences |
| Treat presets as mandatory styles or bake them into source assets | Provide component defaults and public CSS tokens with intentional overrides |
| Couple reader chrome theme to authored comic colors | Keep presentation UI and authored themes independent |
| Require an author to define every balloon, font or effect from scratch | Ship curated coherent presets and a source-visible creative gallery |
| Bundle fonts before verifying redistribution licenses and coverage | License audit; compact font set with fallbacks and optional self-hosting |
| Overwrite artwork transforms with parallax, animation or camera motion | Independent bounded transform channels |
| Run looping media, particles or parallax offscreen indefinitely | Visibility-gated lifecycle and cancellation |
| Autoplay audible media or automatically request sensor permissions | Explicit reader opt-in and mute/volume/motion controls |
| Animate essential text by changing layout or making readers wait | Final authored geometry with optional appearance animation and static fallback |
| Include every hypothetical feature in the initial release | Prove complex representative pages, then extend |

### 12. Implementation order and acceptance gates

Prioritize a vertical slice rather than months of framework scaffolding.

#### Current progress and next steps (2026-12-02)

Milestones are acceptance gates, not a claim that every feature in a later row is already available. Source and fixtures establish current support; an empty module or illustrative API does not.

| Milestone | Current evidence | Remaining gate |
|---|---|---|
| M0 · Architectural spike | Passed, bounded polygon/rotated-panel and trailing-suffix breakout contract; three-scale fixture and visual proofs | Extensions outside that contract need their own proofs |
| M1 · Static kernel | **Passed (2026-12-02, extended 2026-12-05):** Public grids/fractions/freeform layout, planar shared-gutter cuts (`enc-layout--cuts*`), per-axis `--enc-gutter-inline/block`, spine-mirrored `--enc-page-margin-inner/outer`, `.enc-panel--bleed*` edge bleed, polygon and curved panel shapes (`circle()`, `ellipse()`, `inset(... round ...)`, `.enc-panel--shape-circle/ellipse/rounded`), seven optional page ratios, trim/safe-area/bleed contract (`--enc-page-margin`, `--enc-page-bleed`, digital `overflow: clip`), full layered artwork 2D transforms (`rotation`, `scale`, `scale-x/y`, `skew-x/y`, `origin`), page-type conventions (`data-enc-type`/`data-enc-placement`/`data-enc-number`, `reader.stages` and stage diagnostics), flow/bands, true spreads, continuous/endless presentation, Ink/Noir and static lettering, with zero global reset | Physical print profiles and compound multi-panel merged frames stay outside the baseline and need their own gates |
| M2 · Lettering | **Passed (core gate 2026-12-03, contour & appearance extended 2026-12-05):** Six independent balloon shapes, automatic CSS float-rail contour wrapping on multi-line `oval`/`cloud`/`burst` (`--enc-balloon-fit`, `data-enc-contoured`), public appearance tokens (`--enc-balloon-shadow`, `--enc-balloon-fill-opacity`, `--enc-balloon-align`, `--enc-balloon-vertical-align`, `--enc-balloon-height`), independent `--enc-balloon-padding-block/inline` tokens, seamless single/multi-tail SVG geometry (`data-enc-tail` curved/straight/thought trails, `--enc-balloon-tail-length`, 360° lateral chord-width bases, cross-panel & rotated breakout targeting; Comical-JS evaluated & native SVG chosen), compound merged/bridged balloons (`data-enc-connect`, `--enc-balloon-bridge-width`) and optical centering for auto-sized balloons and optional Pretext rich-inline and contour-aware width estimates | Glyph-level clearance against irregular silhouettes remains unverified |
| M3 · Reader | **Passed (2026-12-03), extended in 0.1.0.** Continuous/endless, continuous-spread, page, spread and panel modes over one HTML source; cover/standalone/left/right/center spread pairing (`buildSpreads`); LTR/RTL spread ordering and keyboard navigation; `fit-width`, `fit-composition` (protecting elongated stages), `actual` and numeric zoom (`computeScale`); `next()`/`previous()`/`goTo()`/`setMode()`/`setZoom()`; scroll-anchor active stage tracking with `enc:page-enter`/`enc:page-exit`/`enc:position-change`; opt-in URL hash deep linking with Back/Forward restoration; independent roots and exact teardown | Persistent user preferences stay host-owned |
| M4 · Motion/media | **Passed (core gate, 2026-12-03):** Stock declarative viewport/stage/manual reveal & impact effects (`data-enc-effect` = `fade`, `rise`, `pop`, `flash`, `shake`, `wipe`, `data-enc-trigger`, `data-enc-effect-target="stage"`, `data-enc-effect-replay`, `enc:effect-enter`, `reader.triggerEffect()`), panel-clipped atmospheric overlays (`.enc-effect` + `--rain`, `--snow`, `--motes`, `--sunbeams`, `--mist`, `--vignette`, `--halftone`, `--lightning`, auto-paused offscreen), scroll-linked layered parallax (`data-enc-parallax`, `--enc-parallax-range`, separate `translate` channel composing cleanly with `.enc-art--layer` `transform`), visible-only muted `<video data-enc-play="visible | enter | manual">`, live `prefers-reduced-motion` + `reader.setMotion('auto' | 'reduced')`, and exact teardown | Scroll-scrubbed keyframe ranges (`data-enc-range`) and per-word animated lettering remain optional post-M4 enhancements |
| M5 · Release | Build/lint/type/unit/browser checks, independently packed consumer and bundled-font provenance; Firefox behavioral coverage (2026-12-04): all integration tests pass on Chromium and Firefox, with pixel baselines Chromium-owned and WebKit outside that original check; API review (2026-12-04): public vocabulary audited, atmosphere keyframes renamed `enc-atmosphere-*`, `style.css` established as the single canonical stylesheet export, and authoring/dual/runtime attribute categories documented in the package README | Further theme examples and release metadata; print validation descoped by maintainer decision (2026-12-04); no publication scheduled |

**Release-readiness status:** M0, M1, M2 (Lettering), M3 (Reader) and M4 (Motion & media) are signed off, and the M5 technical release checks run on the `0.1.0` preview candidate. First npm publication (maintainer-approved) and confirmation of hosted metadata/URLs remain unscheduled. Firefox behavioral validation and the public API review passed 2026-12-04; focused WebKit behavioral coverage now runs in CI; production print validation remains outside scope. Compound multi-panel merged frames, physical print profiles and scroll-scrubbed keyframe ranges remain separate optional gates.

The original milestone proof/gate matrix follows; it records target scope rather than implemented support.

| Milestone | Proof | Gate |
|---|---|---|
| 0. Architectural spike | Transformed artwork, polygon/rotated panel, nested breakout art and balloon, plus external multi-owner balloon | Correct clipping, layers and tail geometry at three scales; preserved narrative order, selectable text, no duplicated text |
| 1. Static kernel | Layout presets, custom grid, absolute inset, polygon, artwork transforms, page formats/trim/bleed, true spread markup, fixed-width flow pages, bands, continuous/endless CSS, core theme/type presets and static lettering | Readable CSS-only pages; uniform design-stage geometry, correct auto-height flow and zero-gap/spaced continuous flows; no global reset |
| 2. Lettering engine | SVG tails, oval/burst/thought/whisper, compound proof, font timing and overflow checks | Compare Comical-JS adapter against limited native implementation; decide reuse |
| 3. Reader | Continuous/endless by default, page, synthetic/true spread and opt-in guided modes, zoom, stable navigation/deep links | Same source yields all modes; long-canvas position restored, no forced mobile guided view; correct RTL, keyboard/touch, focus and back navigation |
| 4. Motion and media | Parallax, native animated images, visible-looping video, scroll-linked effects, animated lettering and curated ambient presets | Composable transforms; forward/back/seek deterministic; offscreen media pauses; reduced motion/static posters and JS-off remain readable |
| 5. Release | Preset gallery with source markup, coordinated Noir/Manga/Pulp examples, modular builds, font license audit and print validation | Cross-browser visual and semantic checks; API stable enough for first external project |

**Milestone 0 passed 2026-12-01, with the bounded rendering contract above.** The original sign-off was hardened after review found percentage-size drift, band-origin errors and lifecycle/order gaps. The gate now compares source and enhanced balloon/art boxes at 1000/600/400px, including bordered offset bands, inherited roles and repeated refresh. Tests also prove retained focus/selection during resize and teardown, a trailing multi-element suffix, stage-scoped references, a deduplicated diagnostic with authored owners when later local narrative prevents relocation, one live text instance, matched polygon frames, static reading and exact teardown. “Tail geometry” is reference-point mapping via `data-enc-ref`; tail outlines remain milestone 2. Universal nested breakout is not implied.

#### Planned lettering and appearance investigations

The docs opening comic exposed the following follow-up questions. These are roadmap studies, not implemented capabilities or settled defaults; develop them in the Lettering Lab with the opening artwork before promoting public controls.

- **Text and shape shadows (M1–M2):** Investigate text shadows independently from shadows following balloon and panel silhouettes. Keep shadows opt-in and Ink flat by default. Prove clipping, layering, uniform scaling and appearance preservation when breakout content is relocated.
- **Text sizes and bubbles (M1–M2):** Review consistent size, width, padding and line-height controls across speech, whisper, thought and shout variants. Compare short and long dialogue; add overflow diagnostics in M2 rather than silently shrinking text to fit. Shape-sensitive fitting remains a separate opt-in experiment.
- **Text justification and centering defaults (M1–M2):** Establish explicit defaults for dialogue, captions and prose. Compare start, center and justified text; distinguish horizontal alignment, vertical placement and optical centering within irregular balloon outlines. Defaults remain undecided pending the study.
- **Transparency effects (M1–M2, animation in M4):** Compare translucent fills with opaque lettering against whole-element opacity, including outlines and artwork blending. Prove contrast, stacking contexts and breakout appearance before exposing shared controls. Animated fades and compositing lifecycle remain M4 work.

**Initial appearance study (2026-12-02):** The [Lettering Lab workbench](apps/docs/labs/lettering/index.html#appearance) now exposes all four questions through docs-only controls and presets. [Browser proofs](tests/integration/appearance.spec.ts) compare size/spacing across outline roles, glyph/box/contour shadows, horizontal alignment versus fixed-box placement, fill alpha versus group opacity, explicit overflow and static fallback at three scales. These studies do not settle new defaults or graduate an appearance API. Optical centering/fitting, generic overflow diagnostics, blend-mode presets, clipped-panel shadows and animated effects remain open. A renderer correction proven in [the breakout fixture tests](tests/integration/breakout.spec.ts) preserves inherited text shadows and keeps children inside faded/filtered/blended panel groups with `enc:composition-warning`, rather than silently changing their compositing when hoisting.

#### Test fixture matrix

- Conventional six-panel page; asymmetric page; full-bleed splash with floating inset.
- Grid plus absolute inset; irregular panel with matched stroke/clip, ellipse and custom curved path.
- Artwork pan, zoom, stretch, mirror, skew, rotate and off-center transform origin within a fixed mask; animation leaves authored transforms intact.
- Panel rotation/skew with local lettering and page-relative tail targeting; no incorrect bounding-box approximation.
- Cover, blank, divider, ordinary/splash page and credits; mixed page ratios; trim vs safe area vs bleed; synthetic pairing and true panoramic spread.
- Transparent character art crosses gutter and sits above next panel's frame.
- Nested breakout balloon crossing a neighboring panel frame; test both transformed and untransformed panel roots.
- External page-level balloon with multiple owners and multiple tail references. Membership, focus bounds, reveal anchor and accessible logical sequence are correct.
- Long dialogue, short dialogue, hard line breaks, bold emphasis, missing font and non-Latin/RTL text.
- Compound and multi-tail balloon; overlapping art and SFX.
- Two different readers on the same host page; teardown/reinitialization.
- JS disabled and JavaScript initialized after document load; no hidden story text.
- Narrow mobile, desktop, zoomed view, print, slow asset load and font change.
- Mix 2:3 fixed pages, 1:5 long fixed stages, and an auto-height page with fixed design-width panels and bands; include cover, true spread, cross-band balloons and overlaps.
- Compare a 1000px design-width page rendered at 100%, 60% and 40%; panel bounds, font line breaks, gutters, stroke widths, tail targets and aspect ratios must remain identical in unscaled coordinates; verify scaled scroll footprints.
- Flow layout reserves authored blank space and correctly places the next band; absolute overflow does not implicitly change height. Reject indefinite vertical percentages and fully absolute pages without bounds.
- Compare spaced continuous and zero-gap endless presentation; intended seamless joins, retained independent coordinate spaces and no compulsory snap.
- Fit-width mobile default, optional zoom/pan and explicit switch to guided; mode switch/return restores page, panel and long-canvas scroll anchor.
- Large finite book with lazy art loading and reserved dimensions; stable reading anchor on resize and late asset/font load.
- Step sequence forward/back/seek, reduced motion, rapid navigation mid-animation.
- Same composition under the Noir, Manga and Pulp authored themes; reader chrome changes do not alter artistic colors. Test font roles, contrast, fallback and source markup.
- Preset layouts on both fixed pages and bounded bands, CSS overrides of theme/effect/lettering variables.
- Multi-layer scroll parallax, authored artwork transforms, irregular clipping and breakout art at multiple reader scales; no transform drift or exposure without diagnostics.
- Video loop and poster, offscreen pause, browser playback denial, manual control and static animated-image alternative; no essential content lost.
- Scroll-linked reveal and reverse seek, typewriter/impact appearance without text geometry reflow, rapid viewport crossing, hidden tab/reader destroy, motion disabled and print still state.

Unit-test coordinate conversion, preset parsing, geometry, ownership and navigation/reveal state. Browser-test focus, actual font measurements, stacking, clipping, URL history and print. Use visual comparisons at fixed viewport/font settings, plus DOM/accessibility assertions. Avoid brittle exact-pixel tests for dynamic browser text metrics without controlled fonts.

A realistic planning envelope is a few weeks for a constrained vertical slice; a polished initial framework could take several months. Lettering geometry, accessibility, cross-browser print and the reader are the main uncertainty rather than Sass development. Estimates should be revisited after milestones 0 and 2.

### 13. Decisions to lock in now versus experiments

**Lock in:** HTML source, namespaced CSS/data API, fixed book design width, optional page height, design-pixel and bounded percentage geometry, vertical flow and optional bands, uniform reader scale, independent artwork/reader/panel transforms, unconventional panel shape/frame/mask contract, nested and external breakout intent, explicit ownership, page types and authored spread model, fixed composition, continuous fit-width default and zero-gap endless preset, long authored stages, optional guided mode on every viewport, readable fallback, first-class reader, preset-first creative authoring, coordinated theme/type/color/lettering/layout conventions, native animated media, layered parallax, visibility lifecycle, declarative scroll/motion effects, no visual editor.

**Prototype before locking:** CSS vs minimal enhanced nested-breakout rendering, transformed panel point mapping, custom path serialization and frame/mask rendering, Comical-JS versus custom shape engine, exact font-fitting approach, compound balloons, reader animation engine, scroll-effect geometry, parallax displacement defaults, media lifecycle and reduced-motion fallback, final theme/font choices and contrast/redistribution audit.

**Defer:** advanced true-spread print splitting and production export, EPUB/CBZ packaging, more flexible alternate layouts, richer author-defined focus, page curl, automatic text balancing, virtualization for very large books, dynamic chapter-loading adapters, branching narratives, richer cinematic timelines/particle engines, custom elements facade. True-spread markup and a single-landscape fallback are part of the initial contract.

No experimental implementation detail should become part of the versioned document vocabulary until a fixture proves it. The first milestone should deliberately stress the hardest real composition rather than show an easy 2x2 grid.

### 14. References and precedents

- Bootstrap component/base-modifier approach: https://getbootstrap.com/docs/5.3/customize/components/
- Bootstrap Sass customization and utility generation: https://getbootstrap.com/docs/5.3/customize/sass/ and https://getbootstrap.com/docs/5.3/utilities/api/
- Bootstrap CSS variables: https://getbootstrap.com/docs/5.3/customize/css-variables/
- CSS stacking contexts and clipping: https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Positioned_layout/Stacking_context and https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/clip-path
- CSS Masking specification: https://www.w3.org/TR/css-masking-1/
- Comical-JS geometry precedent: https://github.com/BloomBooks/comical-js
- EPUB fixed-layout accessibility considerations (informative, not a claim of EPUB compliance): https://www.w3.org/TR/epub-fxl-a11y/
- Paged.js optional future print adapter: https://pagedjs.org/
- StPageFlip optional future page-turn adapter: https://github.com/Nodlik/StPageFlip

The explicitly recorded implementation decisions and bounded M0 evidence above describe current contracts. Other sections retain proposals and future capabilities; they are not implementation claims. Each further capability must prove its authored API, geometry and layering in fixtures before becoming a stable public contract.
