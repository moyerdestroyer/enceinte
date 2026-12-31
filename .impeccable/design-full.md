---
name: Enceinte — Ink authored system
description: One visual vocabulary for comic, novel and editorial storytelling.
colors:
  obsidian: "#111110"
  charcoal: "#1D1C1A"
  graphite: "#2C2A27"
  stone: "#494640"
  ash: "#A8A49C"
  ivory: "#EAE5DB"
  paper: "#F5F0E6"
  parchment: "#E6D7B5"
  ink: "#181715"
  antique-gold: "#C5A36C"
typography:
  display:
    fontFamily: "DeevadHand, cursive"
    fontSize: "112px"
    fontWeight: 700
    lineHeight: 1
  sfx:
    fontFamily: "DeevadHand, cursive"
    fontSize: "96px"
    fontWeight: 700
    lineHeight: 1
  dialogue:
    fontFamily: "DeevadHand, cursive"
    fontSize: "19px"
    fontWeight: 400
    lineHeight: 1.12
  whisper:
    fontFamily: "DeevadHand, cursive"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.15
  shout:
    fontFamily: "DeevadHand, cursive"
    fontSize: "24px"
    fontWeight: 700
    lineHeight: 1.05
  caption:
    fontFamily: "DeevadHand, cursive"
    fontSize: "17px"
    lineHeight: 1.2
  annotation:
    fontFamily: "DeevadHand, cursive"
    fontSize: "15px"
    lineHeight: 1.25
  prose:
    fontFamily: "Alegreya, Georgia, serif"
    fontSize: "19px"
    lineHeight: 1.65
  composition-prose:
    fontFamily: "Alegreya, Georgia, serif"
    fontSize: "38px"
    lineHeight: 1.65
  chapter:
    fontFamily: "Alegreya, Georgia, serif"
    fontSize: "2.5263em"
    lineHeight: 1.15
  section:
    fontFamily: "Alegreya, Georgia, serif"
    fontSize: "1.4737em"
    lineHeight: 1.15
  footnote:
    fontFamily: "Alegreya, Georgia, serif"
    fontSize: "0.7368em"
    lineHeight: 1.5
  handwritten:
    fontFamily: "Kalam, cursive"
    fontSize: "1.15em"
    lineHeight: 1.6
  technical:
    fontFamily: "IBM Plex Mono, monospace"
    fontSize: "1em"
  sans:
    fontFamily: "IBM Plex Sans, sans-serif"
    fontSize: "22px"
rounded:
  panel: "0px"
  balloon: "48% 52% 49% 51% / 47% 48% 52% 53%"
spacing:
  gutter: "12px"
  page-gap: "24px"
  prose-padding: "24px"
  composition-prose-padding: "48px"
  novel-indent: "1.5em"
  editorial-paragraph-gap: "1em"
components:
  prose-novel:
    typography: "{typography.prose}"
    padding: "{spacing.prose-padding}"
  prose-editorial:
    typography: "{typography.prose}"
    padding: "{spacing.prose-padding}"
  balloon:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    typography: "{typography.dialogue}"
    rounded: "{rounded.balloon}"
    padding: "15px 20px"
  balloon-whisper:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    typography: "{typography.whisper}"
    rounded: "{rounded.balloon}"
    padding: "15px 20px"
  balloon-shout:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    typography: "{typography.shout}"
    padding: "18px 28px"
  caption:
    backgroundColor: "{colors.parchment}"
    textColor: "{colors.ink}"
    typography: "{typography.caption}"
    padding: "8px 14px"
  annotation:
    textColor: "{colors.ivory}"
    typography: "{typography.annotation}"
    padding: "0"
  document:
    typography: "{typography.handwritten}"
    padding: "1.5em"
  transmission:
    typography: "{typography.technical}"
  display:
    textColor: "{colors.ivory}"
    typography: "{typography.display}"
---

# Design System: Enceinte

## Overview

**Creative North Star: "An illustrated novel that can become a comic at any moment"**

Ink is the confirmed default authored vocabulary: contemporary, print-inspired, warm and restrained. Traditional comic lettering, literary typography and personal documents can share a publication without an obligatory visual transition. The guiding product language is “one visual vocabulary but multiple storytelling formats.”

The frontmatter describes authored Ink defaults, not the developer documentation interface or Squad of Four's final identity. Artistic theme (Ink/Noir), authored surface (Night/Paper/Parchment) and storytelling format (comic/Novel/Editorial) are independent. Reader environment and controls have their own system-font presentation. Surrounding app styling stays outside the package.

**Key Characteristics:**

- Warm dark reading surfaces and light paper documents, without default texture, gradients, artificial aging or grunge.
- Six authored typography roles supplied by five locally bundled families.
- Reflowing prose alongside uniformly scaled fixed compositions, with live selectable HTML text.
- Story-neutral primitives; no prescribed story accent, artwork or Squad of Four identity.

[PRODUCT.md](PRODUCT.md) owns product scope; [AGENTS.md](AGENTS.md) owns contributor requirements. Detailed composition and prototype contracts remain in [tech-design.md](tech-design.md), Sass conventions in [SCSS-ARCHITECTURE.md](SCSS-ARCHITECTURE.md), and study promotion in [SPECIMEN-BOOK.md](SPECIMEN-BOOK.md).

## Colors

The palette uses warm neutrals for authored content, with optional Antique Gold for emphasis. Frontmatter values are normative for Ink; sidecar tonal ramps are preview metadata, not additional authoring tokens.

### Primary

- **Ink:** lettering and outlines on Paper and Parchment.
- **Ivory:** primary text on the Night canvas.
- **Antique Gold:** available accent and default authored focus/selection color; it does not establish a story's accent hue.

### Neutral

- **Obsidian:** reader environment, independently customizable from the authored surface.
- **Charcoal:** Night canvas.
- **Graphite:** default panel fill.
- **Stone:** quiet structural color and muted text on light surfaces.
- **Ash:** secondary text on Night.
- **Paper:** light surface and default balloon fill.
- **Parchment:** warm document surface and default caption fill.

Ink and Noir are the implemented artistic themes. Noir overrides the canvas, graphite, stone, text and muted roles with a monochrome palette; it retains the shared typography. A selected surface can override a theme's surface roles intentionally. See [Ink theme tokens](packages/enceinte/src/scss/themes/_ink.scss), [Noir theme tokens](packages/enceinte/src/scss/themes/_noir.scss) and [surface source](packages/enceinte/src/scss/_surfaces.scss). Other named artistic directions remain proposals.

**The Independent Axes Rule.** A theme supplies artistic roles, a surface supplies its local background/text relationship, and a format supplies storytelling conventions. None silently selects the others.

### Documentation interface and Squad of Four

The Read-mode documentation keeps its existing light slate background (#f8fafc), blue-gray ink (#243345), blue links/focus (#235cc3) and system fonts. Code uses the browser monospace family. These app values are separate from the Ink token set. Native controls, source disclosures and lab navigation extend this interface; gallery and specimen colors describe authored studies. Sources: [docs.scss](apps/docs/styles/docs.scss), [labs.scss](apps/docs/styles/labs.scss).

Squad of Four's title is confirmed; its creator-supplied story, artwork and future artistic identity remain open. Its independently scoped host uses cool dark surfaces, cyan navigation and system interface typography, while the composition study retains authored Ink styling. This current app treatment does not establish framework defaults, comic art direction or production hosting. See the [Squad of Four host design system](apps/squad-of-four/DESIGN.md) and [comic theme](apps/squad-of-four/styles/_theme.scss).

## Typography

Five locally bundled families serve six authored roles: **DeevadHand** for comic lettering, **Alegreya** for literary text, **DeevadHand bold** provisionally for display, **Kalam** for personal handwriting, **IBM Plex Mono** for technical text, and **IBM Plex Sans** for clean in-story digital UI (`.enc-messages`, `.enc-email`, `.enc-post`). DeevadHand includes real regular, bold and italic files; Alegreya includes variable roman and italic files; IBM Plex Sans includes regular and bold files; Kalam and IBM Plex Mono are regular. Komika is not bundled pending authoritative redistribution review and rendered comparison. Font provenance, hashes, OFL notices and family notices live with [the font assets](packages/enceinte/fonts/README.md).

The frontmatter's comic sizes are design pixels on the default authored stage. Whisper is italic with a dashed outline; shout is bold. Lettering defaults to uppercase; literary captions preserve normal case and use Alegreya. The display role is provisional, not a claim that the final comic's display type is settled.

Standalone literary prose uses the prose role with a maximum text measure of 65ch. Chapter, section and footnote sizes are em-derived, yielding approximately 48px, 28px and 14px at the default prose size. Prose inside a fixed page or spread uses the composition-prose role and scales with that stage. Optional drop caps use `initial-letter: 3`; they are never forced.

Novel paragraphs use the recorded indent without paragraph gaps. The first paragraph and paragraphs after headings or scene breaks have no indent. Editorial paragraphs have no indent and use the recorded paragraph gap. Personal documents use Kalam; transmissions and timestamps use IBM Plex Mono without forced uppercase. Source: [prose](packages/enceinte/src/scss/_prose.scss), [lettering](packages/enceinte/src/scss/_lettering.scss).

**The Two Text Scales Rule.** Standalone prose reflows at viewport width; fixed-page prose and comic lettering retain their authored proportions under one page scale.

The documentation interface independently uses 16px body text, 24px section headings, page titles from 32px to 48px, 70ch prose and browser monospace code. Keep this hierarchy legible; specimen typography retains its own roles.

## Layout

A book declares its design width; the default stage is 1000px. `enc-page` / `enc-spread` are canvas coordinate stages at that width, with optional explicit height or aspect ratio, otherwise natural vertical flow. A true spread is twice the book width. Bands and panels nest further local coordinate spaces. Rows are one layout pattern. Configurable grids and independent row/column fraction presets extend the existing grid-2x2, hero-top and split-vertical recipes. Panels use the gutter and square-corner tokens above; authors may override them.

The continuous reader uniformly fits complete fixed pages/spreads and reserves each scaled scroll footprint in a generated wrapper. Text, panels, gutters and borders keep their original proportions; panels do not rearrange into responsive cards. Without enhancement, fixed content retains authored width with native scrolling. Standalone prose receives neither a transformed stage nor a reader wrapper. A book may mix these formats or consist entirely of prose. Source: [composition](packages/enceinte/src/scss/_composition.scss), [reader styling](packages/enceinte/src/scss/_reader.scss).

Book-wide artistic color and type roles intentionally inherit. Element-local positions, dimensions and transforms have intentional local defaults on their owning primitives (`--enc-panel-*`, `--enc-band-*`, `--enc-art-*`, lettering). Prefer `%` of the owning container for placement and proportional sizes; keep gutters, borders and lettering size in design `px`. Changing design width adapts relative geometry; fixed `px` stays fixed; lettering does not auto-scale when only a panel changes size. Bare `.enc-art` fills a definite panel and contributes intrinsic height when the panel is unsized; layered art and absolute lettering need definite containing bounds. Polygon and curved panel clipping (`--enc-panel-shape`, `.enc-panel--shape-circle`, `.enc-panel--shape-ellipse` and `.enc-panel--shape-rounded`), planar diagonal cuts (`.enc-layout--cuts*`), breakout layer bands, compound balloons (`data-enc-connect`) and automatic CSS float-rail contour wrapping (`--enc-balloon-fit`) are implemented; the [measurement study](../SPECIMEN-BOOK.md#lettering-measurement-study) explains contour-aware width estimates. Compound multi-panel merged frames remain prototype work.

The docs interface caps content at 1040px, uses 40px total outer space on wider screens and 32px below its 600px breakpoint, and wraps navigation and native lab controls. The header links Specimen book, Labs, Squad of Four and Second Cup. Anatomy is orientation inside Reader Lab (`#anatomy`), linked from the specimen book homepage rather than a seventh sandbox; the six labs remain the development front door, with real HTML/Sass studies and visible initial source. Their surrounding page layout adapts independently of fixed specimens.

## Elevation & Depth

Ink is flat by default: tonal separation, panel borders, balloon outlines and type establish depth. There is no default shadow, texture, gradient or aged-paper treatment. Artwork can establish its own depth without making those effects framework defaults.

## Shapes

Panels are square by default with a 3px border; `.enc-panel--shaped` and `.enc-panel--shape-circle`, `.enc-panel--shape-ellipse` and `.enc-panel--shape-rounded` support polygon, circular, elliptical and rounded-inset silhouettes with matched SVG `.enc-panel-frame` strokes. The reader draws oval dialogue and whisper balloons and angular electronic balloons by default. Six explicit `enc-balloon--shape-*` silhouettes (`oval`, `rounded-rectangle`, `capsule`, `cloud`, `burst`, `angular`), the legacy thought/shout/electronic voice outlines, `data-enc-tail` single/multi-tail splicing and `data-enc-connect` compound merged/bridged silhouettes share one design-space SVG pipeline around live HTML text. The generated SVG is decorative and contains no copied narrative text. A static CSS border remains without JavaScript, and reader teardown restores the source DOM exactly.

Arbitrary custom SVG path masks and compound multi-panel merged frames remain outside implemented scope and must pass their isolated prototype gates. Polygon/curved panel shapes, planar cuts and breakout lettering/art already ship. Source: [lettering styles](packages/enceinte/src/scss/_lettering.scss), [Ink browser proof](tests/integration/ink.spec.ts).

## Components

### Prose and documents

Novel and Editorial are paragraph conventions, not themes. Prose remains bounded, selectable and reflowing unless deliberately placed inside a fixed composition. Scene breaks reset the next paragraph's indent. Footnotes and optional drop caps belong to the literary hierarchy. Handwritten documents can use any authored surface; technical transmissions preserve whitespace and wrap long content.

### Lettering and display

Balloons, captions and sound effects retain one semantic source text in reading order. Dialogue uses Paper with Ink lettering; whisper changes style and border; shout adds bold type and its enhanced jagged outline. Captions use Parchment; floating annotations remove the box and inherit surface text color. Literary captions change their type/case only. Sound effects and display share the provisional bold display family. Shape, lettering, position, artwork and effects remain separate responsibilities.

### Reader and specimen controls

Keep reader controls and host navigation independent of authored colors and type. The package ships no global reset. Focus indicators, selection and links must remain visible in the palette of their own scope. Preserve semantic HTML, language metadata, headings, meaningful link names, selectable narrative text and native keyboard operation. The docs supply a skip link; the comic's short header precedes its main content.

Essential content never depends on JavaScript, motion, autoplay, pointer interaction or sound. The Motion Lab demonstrates public stock effects, atmosphere, parallax and media alongside a local paused CSS baseline. New motion needs a complete static state and a reduced-motion equivalent. New controls need keyboard access, focus, active/disabled states and recovery behavior alongside their appearance.

Animated video panels should normally loop: use native `muted loop playsinline` with `data-enc-play="visible"` and a poster. The reader preserves playback through layout updates, pauses when the panel or tab is hidden or motion is reduced, and resumes when eligible. Native `loop` owns repetition; the optional `enter` policy is available for deliberate bounded playback, with no restart after native completion during that binding. Atmospheric overlays resume when the tab returns, while parallax layer promotion is limited to eligible visible hosts. [Motion lifecycle browser proofs](tests/integration/effects.spec.ts) cover looping video, visibility return, reduced motion, completion and teardown.

### Documentation origin comic

The docs homepage opens with a fictional, mythic origin fable with a little wit, using ten creator-supplied assets (nine WebP stills and one cinemagraph GIF). It is independent of Squad of Four and does not claim to recount the project's factual history. The established slate documentation header, system fonts and blue links remain; a native link before the comic jumps to the specimen book.

Six authored `.enc-page` stages at 1000px design width—from the square `cover` storm stage (`#origin-storm`) through `#origin-crossing`, `#origin-summit`, `#origin-valley`, `#origin-discovery` and `#origin-finale`—interleave with three reflowing 19px `.enc-prose` passages inside one `.enc-book`. Ink typography, warm captions, explicit SVG balloon shapes (`--shape-oval`, `--shape-burst`, `--shape-rounded-rectangle`) paired with whisper/shout voices, automatic balloon width sizing, anchored curved and dashed whisper tails (`data-enc-tail`), a compound bridged oval-to-burst balloon (`data-enc-connect`), selectable SFX, rotated and zoomed layered artwork inside fixed `.enc-art-frame` masks, polygon frames, a rotated colophon panel with a trailing breakout, panel-clipped atmospheric overlays (`.enc-effect--rain`, `--lightning`, `--sunbeams`, `--mist`, `--motes`), scroll parallax (`data-enc-parallax`) and viewport reveal/impact effects (`data-enc-effect="shake"`, `data-enc-effect="rise"`, `data-enc-effect-target="stage"`) exercise the public M0–M4 exports together. Scene geometry and crops live in [origin.scss](apps/docs/styles/origin.scss); they remain app-owned, with no new framework API or viewport-dependent panel rearrangement. Source is visible in a native disclosure. Original artwork and conversion rights are recorded in [the asset provenance](apps/docs/assets/origin/README.md).

The closing butterfly panel trials a creator-supplied cinemagraph: the animated GIF ships as the default art while a `<picture>` media source swaps to the matching WebP still under `prefers-reduced-motion`, so the loop is never forced on motion-sensitive readers. This is an app-level trial of animated panel art, not a framework media API.

Desktop and mobile review checks loaded imagery, clear faces, smiles, hands, handholds and flowers, caption contrast, reflowing prose alongside fixed comic geometry, readable narrative order and the direct docs shortcut. [Origin browser tests](tests/integration/origin.spec.ts) cover three fit scales, matching scroll footprints, unwrapped 19px prose, rotated artwork transforms, explicit balloon outlines, bounded lettering, image loading, selectability, breakout width, teardown, source disclosure and the mobile JavaScript-free scrolling fallback. Browser zoom and native horizontal scrolling remain available; narrow fixed compositions retain their authored typography proportions.

The origin reader also trials the experimental viewport edge fade from the [Motion Lab study](apps/docs/labs/motion/index.html#edge-fade): fixed eased gradients scoped to the reader column (the surrounding docs page is light, so the fade dissolves into the dark reader background rather than spanning the viewport), each edge appearing only while more comic lies beyond it. Like the [Squad of Four trial](apps/squad-of-four/DESIGN.md), it is decorative, JavaScript-optional, print-hidden and transition-free under reduced motion; a backdrop-blur variant was tried and rejected, and the treatment remains a trial, not a settled pattern.

### Lettering appearance study

The [Lettering Lab treatment workbench](apps/docs/labs/lettering/index.html#appearance) reuses the supplied storm artwork and existing Ink primitives. Its interface inherits the docs palette, type and native controls. On wide screens the scaled scene stays beside the controls as they scroll; on narrow screens the host interface stacks with native links between scene and controls. Authored stage geometry remains 1000×760 at every viewport. No new visual identity is established; graduated public appearance and contour-wrap tokens (`--enc-balloon-shadow`, `--enc-balloon-fill-opacity`, `--enc-balloon-align`, `--enc-balloon-vertical-align`, `--enc-balloon-height`, `--enc-balloon-fit`) are demonstrated right above it in [#contour-tokens](apps/docs/labs/lettering/index.html#contour-tokens).

Local experiments distinguish text shadows from CSS-box and drawn-outline shadows, bubble dimensions/padding from type size/leading, horizontal alignment from text-block placement, and fill transparency from group opacity. Presets and reset support controlled comparisons. Natural height disables vertical placement; it does not solve optical centering. Oversized copy retains its authored font size in an explicitly reported keyboard-scrollable text region. Fit feedback does not certify containment within an irregular silhouette or artwork contrast. Flat, opaque Ink remains the default.

[Appearance browser tests](tests/integration/appearance.spec.ts) exercise all five outline roles, independent shadow and alpha controls, alignment, overflow, reset, source disclosure, mobile fallback and three reader scales. The accompanying [breakout proofs](tests/integration/breakout.spec.ts) preserve inherited text shadows through refresh and refuse relocation out of a panel with group opacity, filtering or blending. Those groups retain their authored appearance and emit the existing diagnostic. Shared controls, optical fitting, clipped-panel shadows and animated compositing remain further work.

### Validated specimens and limits

The [Ink browser tests](tests/integration/ink.spec.ts) prove font loading, independent theme/surface/convention controls, paragraph rhythm, mobile 19px prose beside fixed comic geometry, three decorative outlines, pure-prose books, exact teardown and no-JavaScript reading. [Specimen tests](tests/integration/specimens.spec.ts), [reader tests](tests/integration/reader.spec.ts), [lifecycle tests](tests/integration/lifecycle.spec.ts) and [visual fixtures](tests/visual/layouts.spec.ts) cover the wider composition baseline. The isolated [fixtures](fixtures) and live [Theme](apps/docs/labs/theme/index.html), [Editorial](apps/docs/labs/editorial/index.html) and [Lettering](apps/docs/labs/lettering/index.html) studies are implementation evidence.

The [breakout gate tests](tests/integration/breakout.spec.ts) compare authored and enhanced balloon/art geometry at three scales, including a bordered offset band and inherited typography/surface roles. Refresh, resize and teardown retain focus and source-text selection. Rotated-panel normalization is limited to an absolute trailing breakout suffix; later local narrative and unsupported geometry retain source placement with an authoring diagnostic. Direct stage overlays cover those arrangements. The [package contract](tech-design.md#bounded-breakout-enhancement) records exact limits; M0 does not promise universal nested breakout.

The [document, comic and reader anatomy study](apps/docs/labs/reader/index.html#anatomy) extends Reader Lab with app-owned labels and responsibility highlights. Its specimen tests verify that highlights preserve stage transforms, standalone prose stays 19px beside a uniformly scaled comic, teardown restores the static stage, and labels/content remain available without JavaScript. Desktop and mobile visual review confirmed that the unscaled ownership key explains annotations that scale with the comic. The naming and module map lives in [SCSS-ARCHITECTURE.md](SCSS-ARCHITECTURE.md#document-comic-and-reader-responsibilities); this study introduces no new authored visual tokens.

The [common panel rows study](apps/docs/labs/layout/index.html#rows) tests four image-row arrangements at three height shares. The creator confirmed that proportions divide usable page space after padding and gutters. [Row browser tests](tests/integration/rows.spec.ts) verify all twelve combinations at desktop and mobile widths, unchanged boxes under Cover/Contain, gutter budgeting, static fallback and reader teardown. Its reviewed row/column names are now public package presets; remaining app classes style the interface and authored sample dimensions. The neutral SVG crop chart has [MIT provenance](apps/docs/assets/layout/README.md).

The [layout strategies comparison](apps/docs/labs/layout/index.html#composition) places that same chart in rows, a grid with row/column spans, and a five-panel diagonal composition. Tracks and areas belong to the container; panel width, ratio and alignment are independent of shape, artwork and lettering. The creator accepted the names on these annotated specimens before the row study migrated. The authored diagonal derives parallel edges from one Sass line with a 24px normal gutter; safe captions stay inside the clipped regions (runtime planar cuts and curved panel shapes are covered in [#cuts](apps/docs/labs/layout/index.html#cuts) and [#curved-bleed](apps/docs/labs/layout/index.html#curved-bleed)).

The [independent composition fixture](fixtures/composition.html) and [browser tests](tests/integration/composition.spec.ts) verify authored geometry at 1000/600/400px, gap distances, border-box frame matching above artwork, safe/selectable captions, nested input resets, static fallback and exact teardown. [Chapter integration tests](apps/squad-of-four/tests/site-boundaries.spec.ts) preserve the measured panel boxes and image focal positions while replacing Squad of Four's short/right app treatments with public width/ratio/alignment controls. The page remains at its existing chapter URL. Polygon frames remain enhancement-only; polygon clipping does not automatically reflow panel captions.

| Lab | Proven behavior | Still open |
| --- | --- | --- |
| Layout | Fixed stage, row/column presets, spanning grids, planar shared-gutter cuts (`enc-layout--cuts*`), per-axis `--enc-gutter-inline` and `--enc-gutter-block`, spine-mirrored `--enc-page-margin-inner` and `--enc-page-margin-outer`, `.enc-panel--bleed*` edge bleed, curved/circular/rounded shaped panels (`circle()`, `ellipse()`, `inset(... round ...)`, `.enc-panel--shape-*`), inset/zoom callouts (`.enc-panel--inset`, `data-enc-callout`), seven page-format ratios, trim/bleed contract, layered artwork 2D transforms, page-type conventions (`reader.stages`) and polygon/curved breakout proofs | Compound multi-panel merged frames |
| Lettering | Live HTML text, size/copy/padding controls, six independent shapes, automatic width sizing (`--enc-balloon-aspect`, `--enc-balloon-max-width`), automatic CSS float-rail contour wrapping on multi-line `oval`/`cloud`/`burst` (`--enc-balloon-fit`), public `--enc-balloon-shadow` / `--enc-balloon-fill-opacity` / `--enc-balloon-align` / `--enc-balloon-vertical-align` / `--enc-balloon-height`, seamless single/multi-tail SVG geometry (`data-enc-tail`), compound merged/bridged balloons (`data-enc-connect`), caption voices/edge placement (`.enc-caption--narration`, `--inverted`, `--top-start`..`--flush`), optical centering of auto-sized balloons and optional contour-aware Pretext estimates | Glyph-level clearance against irregular silhouettes |
| Editorial | Standalone reflow, illustrated columns, Novel/Editorial rhythm, fixed-page prose distinction and in-story correspondence (`.enc-document`, `.enc-messages`, `.enc-note`, `.enc-email`, `.enc-post`) | Richer mixed-media prose ergonomics |
| Motion | Stock viewport/stage/manual reveals & impacts (`data-enc-effect`), panel-clipped atmospheric overlays (`.enc-effect--*`, including `--speed-lines` and `--focus-lines`), scroll-linked multi-plane parallax (`data-enc-parallax` separate `translate` channel), visible-only looping `<video data-enc-play>` lifecycle, `reader.setMotion()` + reduced-motion parity and paused CSS baseline | Scroll-scrubbed keyframe ranges (`data-enc-range`) and per-word animated lettering |
| Theme | Ink/Noir, independent surfaces and formats, bundled font roles | Further artistic presets and display-font comparison |
| Reader | Continuous/endless, continuous spreads, page, spread and panel modes, `fit-width`/`fit-composition`/`actual`/numeric zoom, LTR/RTL pairing and scoped keyboard navigation, `enc:page-enter`/`exit`/`position-change` events, opt-in hash deep links, independent roots and exact teardown | Host-level preference persistence |

All six labs use `createReader()` for presentation and enhanced geometry. Their authored source remains available in HTML. Print has a basic unscaled fallback. Production export, compound multi-panel merged frames and scroll-scrubbed keyframe ranges remain open.

## Do's and Don'ts

### Do:

- **Do** combine prose, comic pages and documents within one vocabulary when the story calls for it.
- **Do** keep theme, surface, format and reader presentation independent.
- **Do** preserve fixed composition geometry and genuinely reflow standalone prose.
- **Do** use selectable semantic HTML text and reversible reader enhancements (`destroy()`).
- **Do** record a decision's scope and link its source or fixture when updating this document.

### Don't:

- **Don't** treat Literary as an artistic theme or require a visual transition between formats.
- **Don't** recolor the docs interface or canonize Squad of Four's provisional identity through Ink tokens.
- **Don't** add default textures, gradients, grunge or a compulsory story accent.
- **Don't** advertise custom arbitrary SVG path masks, compound multi-panel merged frames or production print export unless their prototype gates pass.
- **Don't** bundle unreviewed fonts or assets, invent comic narrative, or promote display-font placeholders into final comic art direction.

### Independent balloon shape study

The [six-shape comparison](apps/docs/labs/lettering/index.html#shapes) extends the existing Read-mode Lettering Lab. Oval, rounded rectangle, capsule, cloud, burst and angular shapes share the same selectable copy, size and design bounds. Voice is a separate control. Six independent 500×310 specimens sit in a responsive documentation grid; each authored stage scales uniformly and never rearranges its own content. Native controls retain the docs palette/type, and captions describe the geometry without inventing narrative.

Explicit `enc-balloon--shape-*` presets choose the SVG silhouette. The local workbench supplies placement, dimensions and centered text. The [contour study](../apps/docs/labs/lettering/index.html#contour-tokens) demonstrates automatic float rails and public shadow and opacity tokens. The [Reader Lab inspector](../apps/docs/labs/reader/index.html#inspector) highlights the existing oval and tail using stroke and dash tokens. The fit workbench below shows the conservative interior rectangle for its constrained text block.

[Shape browser proofs](tests/integration/balloon-shapes.spec.ts) cover fractional border-box alignment at three scales, independent voice/shape changes, selection/focus, source edits, local defaults, unknown-shape fallback, reader isolation, cancellation and exact teardown. The [independent fixture](fixtures/lettering.html) imports only public package exports. Squad of Four currently has narration rather than authored balloon dialogue; its scene styling remains untouched pending a suitable creator-supplied scene.

### Verified lettering measurement study

The [lettering fit workbench](apps/docs/labs/lettering/index.html#fitting) extends the existing Read-mode labs with one fixed 1000×640 preview, native author controls and a conservative-region guide. Wide screens keep the preview beside controls; narrow screens stack the host UI while the authored stage still scales uniformly. The source is a single `.enc-balloon-text` block with real emphasis and hard breaks. Short, long, hard-break and emphasis samples make the acceptance limits inspectable. The guide is decorative and can be disabled.

The optional public adapter compares current wrapped height with native HTML, then proposes width at the chosen type size and fixed height. Applying width is an explicit author action followed by measurement again. Unsupported font settings, native overhang and disagreement retain DOM diagnostics with no width estimate. Extreme copy remains keyboard-scrollable in the live study instead of painting its first words above the reader's scroll origin. Text is never silently shrunk, clipped without access, split into generated line nodes or copied into hidden narrative DOM. For ordinary block balloons, Pretext supports rich-inline and contour-aware width estimates. Eligible auto-sized balloons also receive optical vertical padding.

[Measurement browser proofs](../tests/integration/lettering-fitting.spec.ts) cover three reader scales, bundled faces/weights/italics/spacing, source markup, hard breaks, font completion/cancellation, stale source, native overflow/mismatch fallback, explicit width application, static/mobile reading and optional module loading. The [independent fixture](../fixtures/measurement.html) imports only package exports. The reader and optional measurement entry share Pretext and its bundled notices.

### Optional page format comparison

The [page-format study](apps/docs/labs/layout/index.html#formats) extends Layout Lab's existing Read-mode interface. Seven Ink stages share the same contained MIT crop chart at a 1000px design width. Labels remain in the system-font documentation outside each stage. Only the gallery changes columns; each page retains its ratio and uniformly scales. Source disclosures are native and available without JavaScript. Explicit-height, natural-flow and true-spread specimens explain the distinct geometry contracts below the comparison.

Format modifiers own only the preferred page ratio. They may inherit from book/chapter, while local ratio and explicit height stay author-controlled. Format selects neither theme, surface, type, clipping nor physical print dimensions; a landscape page remains one book width, while a true spread spans two. [Three-scale browser proofs](tests/integration/formats.spec.ts) and the [independent fixture](fixtures/formats.html) cover inheritance, flow/absolute overlays, spread scale, static reading, refresh and exact teardown. Ownership-policy and packed-consumer checks cover the public CSS/Sass exports.

### Trim, safe area and bleed study

The [trim, safe area and bleed study](apps/docs/labs/layout/index.html#trim) extends Layout Lab with a 1000×1200 workbench and a second inheritance/spread specimen. Native controls vary `--enc-page-margin` (uniform, asymmetric and zero), `--enc-page-bleed`, app-owned zone guides and a clearly labeled local bleed inspection toggle. Changing safe-area margins resizes the inner grid while keeping a trim-origin caption fixed at `(16, 16)` and letting a rotated panel's breakout balloon cross the safe-area line unclipped. Direct stage artwork extends outward by `--enc-page-bleed` and clips cleanly at the trim box (`overflow: clip`) during digital reading without expanding reader scroll width.

[Three-scale browser proofs](tests/integration/trim.spec.ts) and the [isolated trim fixture](fixtures/trim.html) verify uniform and asymmetric margins, flow height, freeform stage trim clipping, book/chapter inheritance, local zero-margin opt-out, true-spread safe areas, rotated-panel breakout and `data-enc-ref` accuracy, dynamic refresh, exact teardown and JS-disabled reading. Squad of Four's Chapter One composition now uses `--enc-page-margin` directly while preserving its measured `40px` stage geometry. Physical print dimensions and crop marks stay open outside the digital baseline.

### Artwork transforms study

The [artwork transforms study](apps/docs/labs/layout/index.html#artwork) extends Layout Lab with an interactive 1000×700 workbench and a four-panel comparison reusing the same MIT calibration chart. Native controls vary fit mode, focal position, `--enc-art-rotation`, `--enc-art-scale`, `--enc-art-scale-x` and `--enc-art-scale-y` (including mirroring via negative values), `--enc-art-skew-x/y` and `--enc-art-origin`, with an app-owned origin marker inside `.enc-art-frame`. Scale applies first (uniform × per-axis), followed by skew, then rotation around the declared origin. Panel dimensions, borders and sibling lettering remain completely unaffected.

[Three-scale browser proofs](tests/integration/artwork.spec.ts) and the [isolated artwork fixture](fixtures/artwork.html) check exact computed 2D affine matrices, off-center pivot geometry, `<picture>` support, fixed `.enc-art-frame` and `.enc-panel--shaped` masks, local transform-token resets, dynamic updates, teardown and CSS-only rendering without JavaScript. Squad of Four's existing Chapter One scenes remain untouched pending creator-authored scenes that call for rotated, mirrored or skewed artwork. Separate M4 parallax/reveal `translate` channels compose independently without overwriting `.enc-art--layer` `transform`.

### Page types study

The [page types study](apps/docs/labs/layout/index.html#pages) extends Layout Lab with a six-stage publication sequence in one Graphic Novel (3:4) book: `cover`, `credits` (Paper surface), `blank`, `divider` (Parchment surface), `ordinary` (default) and a two-width `enc-spread`. Page type uses `data-enc-type`, independent of format, surface, theme, layout and safe-area margins; `splash` stays a layout rather than a page type. Optional `data-enc-placement` (`auto`, `standalone`, `left`, `right`, `center`) defaults to `standalone` on covers and spreads, and `data-enc-number` carries presentation labels without altering reading order. Stage `.enc-prose` uses `position: relative` so cover titles and credits paint cleanly above direct stage `enc-art--layer` art.

[Unit tests](packages/enceinte/tests/stages.test.ts), the [isolated page-types fixture](fixtures/pages.html) and [three-scale browser proofs](tests/integration/pages.spec.ts) verify `reader.stages` metadata indexing, hit-tested cover prose stacking, panel-less blank bounds, deduplicated `enc:composition-warning` diagnostics (`invalid-page-type`, `invalid-placement`, `unbounded-stage`) with recovery on `refresh()`, exact teardown and JS-disabled reading. M3 synthetic spread pairing and paginated navigation consume `reader.stages` directly.

### Balloon tails study

The [balloon tails study](apps/docs/labs/lettering/index.html#tails) extends Lettering Lab with an interactive 1000×560 360° workbench and a second 1000×560 composition combining a thought trail, a shared two-panel multi-tail balloon (`data-enc-owner="tail-left tail-right" data-enc-tail="tail-left:68,78 tail-right:26,78"`) and a hoisted breakout balloon inside a rotated −4° panel. Native controls vary shape, voice, `--enc-balloon-tail-style` (`auto`, `curved`, `straight`, `thought`), target coordinates across 360°, `--enc-balloon-tail-width`, `--enc-balloon-tail-curve`, `--enc-balloon-padding`, translucent fill inspection and CSS fallback. Curved and straight tails splice directly into the closed clockwise contour so fill and stroke share one continuous SVG `<path>` with zero doubled interior seam—preserving translucent fills and whisper dash patterns; thought balloons render detached decreasing circles in the same `<path>`.

[Unit tests](packages/enceinte/tests/balloon-tails.test.ts), the [isolated tails fixture](fixtures/tails.html) and [three-scale browser proofs](tests/integration/balloon-tails.spec.ts) verify exact tip alignment against `data-enc-ref` anchors at 1000/600/400px across local, multi-tail, rotated-panel, hoisted-breakout and cross-panel targets, plus `invalid-tail-target` diagnostics, recovery, CSS fallback and exact teardown. After evaluating `comicaljs@0.4.2` + `paper@0.12.8` (~7.75 MB unpacked, canvas editor model), Enceinte uses this focused native SVG contour splicer.

### Compound balloons study

The [compound balloons study](apps/docs/labs/lettering/index.html#compound) closes the core M2 Lettering gate with an interactive 1000×520 workbench (sliding smoothly between overlapping fused silhouettes and concave comic bridges) and a second 1000×540 composition combining a 3-balloon merged+bridged chain and a rotated −4° translucent dashed whisper bridge. Connected siblings use `data-enc-connect="<id>"` and `--enc-balloon-bridge-width` (`24px` default); the DOM-earliest member hosts one shared `<svg>` (`data-enc-compound`) behind every linked balloon's selectable HTML text, with tails spliced into the same continuous `<path>`. [Unit tests](packages/enceinte/tests/balloon-compound.test.ts), the [isolated compound fixture](fixtures/compound.html) and [three-scale browser proofs](tests/integration/balloon-compound.spec.ts) verify fusion, bridging, chains, rotated panels, `invalid-balloon-connection` diagnostics, dynamic disconnection, CSS fallback and exact teardown.

### Reader modes, spreads and zoom study

The [reader modes study](../apps/docs/labs/reader/index.html#modes) uses seven comic stages and one reflowing prose stop. It supports `continuous`, `continuous-spread`, `page`, `spread` and `panel`. The first four modes offer zoom presets and numeric zoom. Panel mode automatically frames each panel and any owned breakouts in authored order. The [mode checks](../tests/integration/reader-modes.spec.ts), [panel navigation checks](../tests/integration/reader-transitions.spec.ts) and [lab checks](../tests/integration/reader-inspector.spec.ts) cover direction, history, panel navigation, saved positions and teardown.

### Planar cuts and shared diagonal gutters study

The [planar cuts study](apps/docs/labs/layout/index.html#cuts) extends Layout Lab with an interactive workbench comparing a `meet` T-junction (including a hoisted breakout balloon and cross-panel tail crossing the diagonal seam), a spanning bent seam, parallel manga slashes, 2-panel `--cuts-row` / `--cuts-column` presets with signed `--enc-cut-tilt`, and a corner inset cut. Plain `.enc-panel` elements receive tight face bounding boxes, true perpendicular `--enc-gutter` offsets and matched `.enc-panel-frame` strokes, reverting to CSS Grid flow when unenhanced. [Unit tests](packages/enceinte/tests/cuts.test.ts), the [isolated cuts fixture](fixtures/cuts.html) and [three-scale browser proofs](tests/integration/cuts.spec.ts) verify normal clearances, `ltr`/`rtl` slash ordering, `--enc-page-margin` safe areas, `--enc-panel-region` sparse overrides, `invalid-cuts` diagnostics and exact teardown.

### Lab-led learning

The six labs are the public learning surface. Layout includes complete three-panel and grid compositions; Lettering begins with plain and explicit short-stem balloons; Motion includes a real native looping video and static poster. Reader anatomy demonstrates prose beside a fixed composition. Initial source and the minimum necessary explanation stay beside each example. The existing slate documentation palette, system typography, native disclosures and uniformly fitted comic stages are preserved. Legacy guide/gallery URLs redirect to Layout Lab.

Keep plain balloons stemless. An optional short stem may point toward the panel center through an explicit `data-enc-tail="50,50"` and local `--enc-balloon-tail-length`; never silently infer a speaker from panel geometry. The new examples use established public API and add no package options. [Lab integration tests](tests/integration/specimens.spec.ts), [navigation and geometry proofs](tests/integration/reader.spec.ts) and the unchanged grid visual baselines cover the learning path and composition preservation.
