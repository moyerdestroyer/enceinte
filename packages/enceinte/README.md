# Enceinte

HTML-native composition and reading primitives for digital comics. Author semantic HTML, style it with namespaced CSS classes and custom properties, and initialize a reader to fit whole compositions without rearranging their panels or duplicating their text.

## Make your first comic

Install the public preview in a project with Node 20.19 or later. For an unpublished build, substitute the path to the verified tarball for `enceinte` in the install command.

```sh
npm install enceinte
npx enceinte-start my-comic
```

Serve the new directory over HTTP with your usual static server, for example `python3 -m http.server 8000 --directory my-comic`. Open the server URL to see a sunrise with selectable dialogue. Turn the page to read the prose interlude. Use the arrow keys while the reader has focus. Edit `index.html` and reload. The generator refuses to replace existing directories and copies the runtime, fonts and notices with the project.

### Use an existing project

For a bundler that handles CSS imports, put this markup in your HTML and the module below in your entry script. The example needs no images.

```html
<main class="enc-reader" tabindex="0" aria-label="First light">
  <article class="enc-book" lang="en">
    <section class="enc-page" aria-label="Sunrise">
      <div class="enc-panel" style="--enc-panel-height: 600px;
          background: radial-gradient(circle at 72% 56%, #fff0bf 0 12%, transparent 12.2%),
                      linear-gradient(#283754, #ed8657)">
        <div class="enc-balloon" style="--enc-balloon-x: 8%;
             --enc-balloon-y: 12%">We made it.</div>
      </div>
    </section>
  </article>
</main>
```

```js
import { createReader } from 'enceinte';
import 'enceinte/style.css';

const reader = createReader(document.querySelector('.enc-reader'));
// Call reader.destroy() before removing or replacing the book.
```

Ink defaults to a 1000px design width, automatic page height, 12px gutters and zero page margins. The reader starts in continuous mode at fit-width, with left-to-right reading order. HTML `dir` controls text direction independently. A plain balloon has no stem; tails are opt-in. Animated panels normally use native `muted loop playsinline` with `data-enc-play="visible"` and a poster. JavaScript (`createReader()`) is required for reader scaling, modes and enhanced geometry; standalone `.enc-prose` reflows independently of fixed comic pages.

By default a balloon sizes itself around its dialogue. Use `--enc-balloon-max-width` to limit automatic sizing, or set `--enc-balloon-width` and `--enc-balloon-height` to author the box. A plain `.enc-balloon` sits at `--enc-balloon-x: 0%` and `--enc-balloon-y: 0%` of its containing block. A fixed height can leave too little room for text. Use `measureLettering()` from `enceinte/lettering` to check for overflow.

`--enc-balloon-fit` controls multi-line wrapping against curved outlines: `auto` (default) adds CSS `shape-outside` float rails for `oval`, `cloud` and `burst`; `contour` opts another shape such as `capsule` into rails; `box` uses rectangular box wrapping. Rails greatly reduce text crossing curved edges (in lettering checks they cut sampled glyph-corner excursions outside the SVG path to near zero on 320px `oval`/`capsule`/`cloud` boxes), but they are an estimate, not a glyph-clearance guarantee: concave `burst` valleys and irregular shapes can still catch line-end glyphs while `measureLettering()` reports `status: 'fits'` (box overflow is clean). Use the Reader inspector's lettering guide to inspect the traced SVG silhouette visually, and prefer `--enc-balloon-fit: box` when you want predictable rectangular line breaks.

### Short stems and connected balloons

Use a direction when you want a short stem that follows the balloon as the text changes. Inside a panel, either of these can stand alone.

```html
<div class="enc-balloon" data-enc-tail="bottom-right">Over here.</div>

<div class="enc-balloon-group" data-enc-tail="bottom-right">
  <p>I counted every light along the pier.</p>
  <p>Then one more blinked on, far out at sea.</p>
</div>
```

- Choose `top`, `top-right`, `right`, `bottom-right`, `bottom`, `bottom-left`, `left`, `top-left`, or any CSS compass angle such as `155deg` (`0deg` = top, `90deg` = right, clockwise). Directions and angles follow the balloon’s local axes, including when it rotates. The default `--enc-balloon-tail-style: auto` draws a crisp straight stem (`thought` trailing bubbles on `.enc-balloon--thought`); set `--enc-balloon-tail-style: curved` on `.enc-book` or a balloon for a curved swoosh. The default `--enc-balloon-tail-length: auto` gives a 32 design-pixel stem from the outline (longer only when border clearance requires it). Set `--enc-balloon-tail-length: 48px` to change it.
- For a precise speaker position, use percentages such as `data-enc-tail="72,85"` in the owning panel (either the enclosing `.enc-panel` or the panel named by `data-enc-owner`), or `data-enc-tail="porch:72,85"` to point into a different named panel. An uncapped coordinate stem reaches that point (provided it is outside the balloon by the minimum clearance); `--enc-balloon-tail-length` caps its length. Separate multiple directions, angles or coordinates with spaces.
- In a group, each direct `<p>` becomes one balloon. Choose the breaks yourself. Paragraphs stack in source order with a small alternating indent and one continuous outline. Top directions start on the first paragraph, other directions on the last. Leave off `data-enc-tail` for stemless narration.
- Place the group with `--enc-balloon-x` and `--enc-balloon-y` (both default to 40px). Tail settings and `--enc-balloon-bridge-width` inherit from the group. Set size limits such as `--enc-balloon-max-width` on individual paragraphs. Leave room in the panel for the entire stack and any stems.
- Place balloons in negative space on the speaker's side of the panel, ordered top-to-bottom and in reading order (when the right-side character opens in LTR, stagger the left-side reply noticeably lower). Prefer short stems (`24–40px`) aimed via coordinate targets (`panel-id:x,y`) toward the space in front of the speaker's mouth rather than touching lips or faces.
- For independent positions, give one `.enc-balloon` an ID and reference it from another with `data-enc-connect="first-balloon"`. Connected balloons must be inside the same stage and share a positioning container, rotation and layer band; unknown, cross-stage or mismatched-container targets report `enc:composition-warning` (`reason: 'invalid-balloon-connection'`) instead of merging. Connected pairs draw a merged or bridged outline; `--enc-balloon-bridge-width` (default 24px) controls bridge width.
- Use outer CSS box shadows for `--enc-balloon-shadow`. The enhanced SVG accepts multiple shadows and preformatted `drop-shadow()` filters. Spread and inset have no SVG filter equivalent and are omitted. Hover replaces the resting shadow.
- On pointer-hover desktops (when reduced motion is not active), hovering a `.enc-balloon` or `.enc-balloon-group` subtly enlarges it from its stem tip (`--enc-balloon-hover-scale: 1.05`, `--enc-balloon-hover-shadow: drop-shadow(0 8px 16px rgb(0 0 0 / 38%))`, `--enc-balloon-hover-duration: 280ms`, `--enc-balloon-hover-origin: initial`). Override any of these inheritable tokens on `.enc-book`, a stage, or a balloon (for example `--enc-balloon-hover-scale: 1; --enc-balloon-hover-shadow: none;` to disable).

## Learn in the labs

The [specimen book](https://moyerdestroyer.github.io/enceinte/) includes working examples and their initial HTML/CSS. To run the interactive labs locally, use `npm ci` and `npm run dev` at the repository root. Open Reader Lab to inspect sample lettering and save a position. Search examples on the specimen book homepage.

- [Layout](https://moyerdestroyer.github.io/enceinte/labs/layout/): complete pages, panel arrangement, planar diagonal cuts, curved shapes, per-axis gutters, edge bleed, artwork and clipping.
- [Lettering](https://moyerdestroyer.github.io/enceinte/labs/lettering/): plain balloons, directional stems, paragraph groups, voices, automatic contour-wrapped shapes, shadows/fill-alpha and optional fitting.
- [Editorial](https://moyerdestroyer.github.io/enceinte/labs/editorial/): reflowing prose and in-story documents.
- [Motion](https://moyerdestroyer.github.io/enceinte/labs/motion/): looping video, reveals, atmosphere and parallax.
- [Theme](https://moyerdestroyer.github.io/enceinte/labs/theme/): authored colors, fonts and independent surfaces.
- [Reader](https://moyerdestroyer.github.io/enceinte/labs/reader/): mixed prose/comics, reading modes and zoom.

The labs are the public learning surface. Controls used for experiments do not imply additional public options. For ordinary authoring, edit HTML/CSS and reload the page. The controller supports `refresh()` for existing dimensions, lettering, effects, parallax and video policies; structural changes require teardown and initialization.

## Reading order, zoom and saved positions

A book can mix ordinary pages, authored spreads and standalone prose in source order. Keep those stops separate. A page or spread inside standalone prose is rejected before enhancement. Each outermost standalone `.enc-prose` section gets a turn of its own in page and spread modes. Prose within a comic stays on its stage. Use unique IDs for jumps and bookmarks.

```html
<div class="enc-reader" tabindex="0">
  <article class="enc-book">
    <section class="enc-page" id="arrival">
      <div class="enc-panel" style="--enc-panel-height: 480px">
        <p class="enc-caption">The last ferry arrived.</p>
      </div>
    </section>
    <section class="enc-prose" id="logbook"><p>Entry for Thursday…</p></section>
    <section class="enc-page" id="departure">
      <div class="enc-panel" style="--enc-panel-height: 480px">
        <p class="enc-caption">By dawn the harbor was empty.</p>
      </div>
    </section>
  </article>
</div>
```

Attach composition warning listeners to the reader root before calling `createReader`. Options take precedence over the corresponding initial attributes.

| Option | Default | Behavior |
| --- | --- | --- |
| `mode` | `continuous` | `continuous-spread` pairs compatible pages while scrolling; `page` shows one stop; `spread` pairs adjacent compatible pages; `panel` steps panel-by-panel with guided zoom/pan framing (including owned breakouts). Change with `setMode()`. |
| `zoom` | `fit-width` | Fit never enlarges. `actual` uses scale 1. Numeric factors clamp to 0.1–4. `fit-composition` also fits height unless height exceeds 2.2 times width. Change with `setZoom()`. |
| `initialStage` | First reading stop | Accepts a stage or prose ID or a zero-based comic stage index. |
| `hash` | `false` | A matching `#id` or `#id@50` overrides the initial target. Unknown hashes fall back to it. |
| `keyboard` | `true` | Non-continuous navigation while focus is in this reader (`PageUp`/`PageDown` scroll tall stops before turning and `ArrowLeft`/`ArrowRight` pan horizontally when zoomed before turning; in `panel` mode these keys step panels). `Home`/`End` jump to the first/last pair in non-continuous modes. Chords with `Ctrl`, `Meta`, `Alt` or `Shift` and events from inputs, textareas, selects, contenteditable or nested scrollable descendants keep native behavior. Continuous and continuous-spread modes keep native scrolling. |
| `motion` | `auto` | Follow the system preference or force `reduced`. Change with `setMotion()`. |

- Use `data-enc-direction` on the book or reader for reading order. The book wins. HTML `dir` still governs text. Set `--enc-spread-gap` on the reader in CSS pixels (default 0px). Paired pages reserve that gap at every zoom. If the gap consumes the whole available width, the reader drops it until the container is wider. A host can style a pair with `.enc-reader:has(.enc-page[data-enc-spread-side])`.
- Reader zoom scales the entire stage together, preserving line breaks and balloon shapes. If you change authored typography, call `reader.refresh()` to recalculate lettering.
- Continuous and single-page modes fit each stage—including a double-width authored spread—to the available width independently. Spread and continuous-spread modes share one two-page scale across paired rows, covers and wide spreads. Standalone prose keeps its own 19px default and 65ch measure.
- `next()` and `previous()` include prose. `reader.stages`, `reader.spreads` and numeric jumps count comic stages only. In prose, `position.stageIndex` is −1, `position.proseIndex` is its zero-based prose ordinal and `position.pageId` is the section ID or null. `position.stopIndex`, `position.stopCount`, `position.visibleIds`, `position.canPrevious` and `position.canNext` track navigation state across all reading stops (stages and prose) in document order. A prose-only book has zero comic stages.
- Use `reader.goTo('logbook')` or `reader.goTo({ pageId: 'departure', offsetY: 0.5 })`. An object target must supply exactly one of `pageId` or `stageIndex`. The offset requests a fraction of the displayed height from the top in all modes, subject to available scroll travel. Continuous scrolling selects a stop at 35% of the viewport height and preserves the active stop across viewport-width resizes.
- Both spread modes turn by row and expose both IDs for a pair. An explicit jump to the second page retains that selection when the reading line intersects both pages.
- For a sticky toolbar over a window-scrolled book, set `scroll-margin-top` on the reader root to the occupied height. The reader uses it for navigation, bookmarks and fitting. Zoomed page and spread turns start at the book’s leading edge regardless of the host text direction.
- Panel mode includes rotated bounds and assigns unowned captions, headings, paragraphs and sound effects to the nearest panel. Use `data-enc-owner` on lettering to specify a different panel.
- Browser printing lays out all stages, disables reveal and parallax motion, and fits each fixed stage to the printable width. Long pages can still span sheets. Print profiles and split-spread export remain outside the package.
- To save progress, read `const { pageId, offsetY } = reader.position` on demand or on browser `pagehide`. Only persist bookmarks with a non-null ID. Validate stored values and restore with `if (pageId !== null) reader.goTo({ pageId, offsetY })`. For comic turns, `enc:page-exit` carries the stop being left in `event.detail.previous`. Standalone prose has no comic exit event. Give every stop a unique ID. The offset measures the viewport top within the stop, clamped to 0–1. Scroll-only changes within a stop update the snapshot without dispatching a new event. Storage belongs to your application.
- Listen for `enc:position-change` to update controls when changing stops, mode or zoom. Page enter and exit events refer to the active comic stage. Repeated initialization returns the same reader. Call `destroy()` before changing the book structure.

## Styling recipes

Choose `.enc-theme-ink` (default) or `.enc-theme-noir` on the book or a section. Both have dark defaults. Add `.enc-surface-paper`, `.enc-surface-parchment` or `.enc-surface-night` for a particular reading surface. The host's OS preference does not change the story palette automatically. The Theme Lab shows how to opt in with a media query. Theme switches retain the book's design width, gutters, frame thickness and radius.

Load your host reset first and use classes for your own chrome. Enceinte scopes its styles to the book and reader. Higher-specificity host selectors and inline styles still participate in the cascade. Give a flex or grid parent room to shrink with `min-width: 0`. Put toolbar controls outside the book and give the reader `tabindex="0"` for direct Tab focus (if omitted, the reader temporarily sets `tabindex="-1"` when a turn hides a focused control and restores it on teardown).

Apply inherited type roles to the book or a themed section. Apply local spacing where the component resets it. For example, a panel resets its leading gap to zero, and a message group sets the padding inherited by its messages.

```css
.enc-book {
  --enc-dialogue-leading: 1.18;
  --enc-shout-leading: 1.05;
  --enc-caption-size: 19px;
  --enc-sfx-font: var(--enc-font-mono);
  --enc-sfx-size: 72px;
}
.enc-balloon {
  --enc-balloon-border: 3px;
  --enc-balloon-outline: #101925;
}
.enc-caption {
  --enc-caption-background: #101925;
  --enc-caption-ink: #ffcf64;
}
.enc-panel.scene-break { --enc-panel-gap-before: 20px; }
.enc-panel--inset {
  --enc-panel-inset-halo: 6px;
  --enc-panel-inset-halo-color: ivory;
}
.enc-prose { --enc-prose-padding: 36px; }
.enc-prose--columns {
  --enc-prose-columns: 2;
  --enc-prose-column-width: 28ch;
  --enc-prose-column-gap: 48px;
}
.enc-page.night-scene { --enc-stage-bg: #102e34; }
.enc-messages {
  --enc-messages-size: 18px;
  --enc-message-padding-block: 8px;
  --enc-message-padding-inline: 14px;
}
```

Use `--enc-sfx-color` and `--enc-sfx-arc` (curved SVG sound-effect arcs) for sound effects, `--enc-caption-ink` for caption text and `--enc-stage-bg` for per-stage mat backgrounds (mirrored onto `.enc-stage-slot` and matching `.enc-spread-row` containers automatically). Standalone `.enc-prose` provides responsive defaults for `<figure>`, `<img>` and `<figcaption>`, and `.enc-prose--columns` enables multi-column prose that collapses cleanly on narrow screens. Flow pages can grow with in-flow panels. A single panel that is the only child of a sized band fills its height by default. Set `--enc-panel-height` to override this. An absolutely positioned panel needs a sized parent, and layers inside the panel need a sized panel. For example, give a freeform page `--enc-page-height: 640px` and its absolute panel `--enc-panel-height: 592px`.

## Vite builds

Add the package's build-only helpers to retain bundled font and Pretext text-engine licenses and provenance in your deployed output:

```js
// vite.config.js
import { fontNotices, letteringNotices } from 'enceinte/vite';

export default { plugins: [fontNotices(), letteringNotices()] };
```

`fontNotices()` emits `licenses/fonts/` without duplicating font binaries; `letteringNotices()` emits `licenses/pretext/` for the bundled Pretext engine. Neither adds browser runtime code or requires copied repository scripts. Other build tools must preserve the same notices using their own asset-copy mechanism.

## Other entry points

The package ships ESM, declarations, compiled CSS and configurable Sass. Use either the compiled stylesheet or customized Sass output:

```scss
@use "enceinte/scss/enceinte" with ($gutter: 28px);
```

Three Sass variables accept configuration with `!default` declarations: `$gutter` (`12px`, the `--enc-gutter` book default), `$page-background` (`#1d1c1a`, the `--enc-canvas-bg` default) and `$ink` (`#181715`, the `--enc-ink` default).

Resolve Sass through a node_modules load path, or `pkg:enceinte` / `pkg:enceinte/scss/enceinte` with Dart Sass's NodePackageImporter. Load `enceinte/fonts.css` with customized Sass output; the default compiled stylesheet already includes font faces. Optional read-only lettering measurements are exported separately from `enceinte/lettering`.

For a site without a bundler, copy the entire `dist` directory, preserve CSS-relative paths, load `enceinte.css`, import `createReader` from `enceinte.js`, and initialize the reader as above.

## Classes and modifiers

Local geometry tokens (`--enc-panel-x`, `--enc-panel-width`, `--enc-panel-rotation`, `--enc-band-x`, `--enc-band-width`, `--enc-art-x`, `--enc-art-scale`, `--enc-art-crop`, `--enc-balloon-x`, `--enc-caption-x` and friends) reset on their owning component rather than inheriting from an ancestor panel or band. Book-level defaults (`--enc-design-width`, `--enc-gutter`, `--enc-page-margin`, `--enc-panel-border`, `--enc-panel-radius`, `--enc-balloon-padding`, `--enc-balloon-padding-block`, `--enc-balloon-padding-inline`, `--enc-balloon-radius`, `--enc-balloon-tail-style`, `--enc-balloon-tail-width`, `--enc-balloon-tail-curve`, `--enc-balloon-tail-length`, `--enc-balloon-bridge-width`, `--enc-balloon-hover-scale`, `--enc-balloon-hover-shadow`, `--enc-balloon-hover-duration`, `--enc-balloon-hover-origin`, theme colors, fonts and type sizes) inherit from `.enc-book` or any enclosing stage/group. Per-axis gutters `--enc-gutter-inline` and `--enc-gutter-block` fall back to `--enc-gutter` on grid, layout and cut containers.

Stage, prose and layout classes:

| Class | Responsibility and defaults |
| --- | --- |
| `.enc-reader` | Reader scroll container (`--enc-reader-bg`, `--enc-page-gap: 24px`, `--enc-spread-gap: 0px`). |
| `.enc-reader--endless` | Modifier that sets `--enc-page-gap: 0px` for gapless continuous reading. |
| `.enc-book` | Inherits Ink defaults by default, sets `box-sizing: border-box` for descendants and `--enc-page-margin: 0px`, `--enc-page-bleed: 0px`. |
| `.enc-page` | Fixed design stage: `width: var(--enc-design-width)` (1000px), `height: var(--enc-page-height, auto)`, `aspect-ratio: var(--enc-page-ratio, auto)`, `padding: var(--enc-page-margin, 0px)`, `background: var(--enc-stage-bg, var(--enc-canvas-bg))`, `overflow: clip`. |
| `.enc-spread` | Stage twice the design width (`calc(var(--enc-design-width) * 2)`); same height, margin and trim tokens as `.enc-page`. |
| `.enc-band` | Optional flow/grid child with `--enc-band-x/y` (`0px`), `--enc-band-width`, `--enc-band-height`, `--enc-band-ratio`, `--enc-band-gap-before` (`0px`), `--enc-band-area` (`auto`). |
| `.enc-band--safe` | As a direct child of a definite-size page or spread, this absolute band fills the area inside the resolved page margins, including mirrored spine padding. Place absolute panels or bands inside it with coordinates starting at zero. |
| `.enc-band--absolute` | `position: absolute` band at `--enc-band-x` / `--enc-band-y` with optional `--enc-band-z` (`auto` default). Useful for placing cut or grid bands on a fixed-height stage. |
| `.enc-panel` | Panel box with `--enc-panel-width`, `--enc-panel-height`, `--enc-panel-ratio`, `--enc-panel-gap-before` (0px), `--enc-panel-area`, `--enc-panel-rotation` (applied via CSS `rotate`), `--enc-panel-background`, `--enc-panel-border` (3px inherited from book), `--enc-panel-border-color`, `--enc-panel-radius`. Default `--enc-panel-x/y` are `0px`. |
| `.enc-layout--freeform` | `position: relative` local coordinate context for absolute children; author a definite height or ratio when all children are absolute. |
| `.enc-layout--grid` | Grid container driven by `--enc-grid-columns`, `--enc-grid-rows`, `--enc-grid-areas` (resets inherited track inputs on nested grids). |
| `.enc-layout--grid-2x2` | Fixed four-area grid (`a b / c d`), equal rows. |
| `.enc-layout--hero-top` | Top full-width area `a` over `b` and `c` (`2fr` / `1fr` rows). |
| `.enc-layout--split-vertical` | Two equal side-by-side areas `a` and `b` in one row. |
| `.enc-layout--columns-full` | Single-column grid (`minmax(0, 1fr)`); still accepts `--enc-grid-rows`. |
| `.enc-layout--columns-50-50` | Two equal columns. |
| `.enc-layout--columns-25-75` | Quarter / three-quarter columns. |
| `.enc-layout--columns-75-25` | Three-quarter / quarter columns. |
| `.enc-layout--rows-25-75` | Quarter-height top row and three-quarter bottom row. |
| `.enc-layout--rows-50-50` | Two equal rows. |
| `.enc-layout--rows-75-25` | Three-quarter top row and quarter bottom row. |
| `.enc-layout--cuts` | Grid fallback with equal implicit rows, sliced from custom `--enc-cuts` polygon cut lines and `--enc-cut-tilt` (8% default). |
| `.enc-layout--cuts-row` | Two-region horizontal cut preset sliced by `--enc-cut-tilt`. |
| `.enc-layout--cuts-column` | Two-region vertical cut preset sliced by `--enc-cut-tilt`. |
| `.enc-format--comic` | Sets `--enc-page-ratio: 2 / 3` (inheritable from a book or section; explicit `--enc-page-height` still wins). |
| `.enc-format--graphic-novel` | Sets `--enc-page-ratio: 3 / 4`. |
| `.enc-format--manga` | Sets `--enc-page-ratio: 5 / 8`. |
| `.enc-format--a4` | Sets `--enc-page-ratio: 210 / 297`. |
| `.enc-format--square` | Sets `--enc-page-ratio: 1`. |
| `.enc-format--landscape` | Sets `--enc-page-ratio: 3 / 2`. |
| `.enc-format--webtoon` | Sets `--enc-page-ratio: 1 / 3` (tall vertical scroll; explicit `--enc-page-height` overrides it). |

Panel placement, bleed and artwork classes:

| Class | Responsibility and defaults |
| --- | --- |
| `.enc-panel--absolute` | `position: absolute` at `--enc-panel-x` / `--enc-panel-y` with optional `--enc-panel-z` (`auto` default). Needs a sized parent such as `.enc-layout--freeform`. |
| `.enc-panel--full` | `position: absolute; inset: 0; width: 100%; height: 100%` splash/full-stage panel with optional `--enc-panel-z` (`auto` default); preserves border/frame tokens so full-bleed covers can set `--enc-panel-border: 0` independently. |
| `.enc-panel--clip` | Clips all overflow at the panel padding edge. Put an `.enc-art--layer` with `--enc-art-crop` directly inside for a cropped rectangular panel. Keep `.enc-art-frame` around the art instead when lettering or sibling artwork must escape. |
| `.enc-panel--inset` | Absolute panel at `--enc-panel-x` / `--enc-panel-y` with `--enc-panel-z: 2` default and `clip-path: var(--enc-panel-shape)`. For a shaped inset the reader draws a sibling SVG halo and shadow. `--enc-panel-inset-halo` and `--enc-panel-inset-halo-color` customize it. |
| `.enc-panel--shaped` | Applies `clip-path: var(--enc-panel-shape)` (for example `polygon(...)` or `inset(...)`) and uses the same geometry for the enhanced frame stroke. |
| `.enc-panel--shape-circle` | Circle `clip-path` preset (`--enc-panel-shape` circle). |
| `.enc-panel--shape-ellipse` | Ellipse `clip-path` preset. |
| `.enc-panel--shape-rounded` | Rounded rectangle `clip-path` preset driven by `--enc-panel-radius`. |
| `.enc-panel--align-left` | Physical alignment in flow/grid-free horizontal space: `margin-left: 0; margin-right: auto` (independent of text direction and reading order). |
| `.enc-panel--align-center` | `margin-inline: auto` horizontal centering without selecting width. |
| `.enc-panel--align-right` | `margin-right: 0; margin-left: auto`. |
| `.enc-panel--bleed` | Negative top/right/bottom/left margins reaching `--enc-page-margin` + `--enc-page-bleed` outward on all four edges (side-specific stage paddings are measured by the reader). |
| `.enc-panel--bleed-inline` | Negative left and right bleed margins. |
| `.enc-panel--bleed-block` | Negative top and bottom bleed margins. |
| `.enc-panel--bleed-top` | Negative top bleed margin only. |
| `.enc-panel--bleed-right` | Negative right bleed margin only. |
| `.enc-panel--bleed-bottom` | Negative bottom bleed margin only. |
| `.enc-panel--bleed-left` | Negative left bleed margin only. |
| `.enc-art` | Artwork image with `width: 100%`, `height: 100%`, `object-fit: cover`, `object-position: var(--enc-art-position, center)`. Inside an auto-height panel percentage height resolves intrinsically. |
| `.enc-art--fill` | Explicit `width: 100%; height: 100%` placement mode (alternative to `.enc-art--flow`). |
| `.enc-art--flow` | `height: auto` placement so the image contributes intrinsic flow height to an unsized panel. |
| `.enc-art--layer` | Absolute positioned art layer using `--enc-art-x/y/width/height`, optional source-region crop `--enc-art-crop` (`left% top% right% bottom%` in source percentages, default `none`, uniformly fitted to the containing frame using the image's natural dimensions), and the single composed `transform` channel `--enc-art-scale`, `--enc-art-scale-x/y` (negative mirrors), `--enc-art-skew-x/y` and `--enc-art-rotation` around `--enc-art-origin` (`50% 50%`). |
| `.enc-art--breakout` | Additive `z-index: 2000` band that lets layer artwork cross panel bounds; combine with `.enc-art--layer` and breakout geometry. |
| `.enc-art-frame` | Authored clipping wrapper for a layer inside a panel (`--enc-art-x/y/width/height`, `overflow: hidden`) so transformed art stays inside an inner frame. |
| `.enc-fit-cover` | `object-fit: cover`. |
| `.enc-fit-contain` | `object-fit: contain`. |
| `.enc-fit-stretch` | `object-fit: fill` (stretches artwork to the box). |
| `.enc-fit-none` | `object-fit: none`. |
| `.enc-anchor` | Decorative 12px stage marker positioned by the reader for `data-enc-ref` reference points. |
| `.enc-sr-only` | Visually hidden helper (1px box, clipped) that keeps text available to assistive technology. |

Lettering classes:

| Class | Responsibility and defaults |
| --- | --- |
| `.enc-balloon` | Auto-sizing balloon at `--enc-balloon-x/y` (`0%`), `--enc-balloon-width: auto`, `--enc-balloon-max-width: none`, `--enc-balloon-height: auto`, padding `15px 20px` (`--enc-balloon-padding` shorthand overrides block/inline tokens and optical padding), `19px` dialogue size, uppercase lettering font, `--enc-balloon-background` (paper default), `--enc-balloon-ink`, `--enc-balloon-border` (2px width default), `--enc-balloon-outline`, `--enc-balloon-radius` (24px), `--enc-balloon-shadow`, `--enc-balloon-fill-opacity` (1), `--enc-balloon-align` (center) and `--enc-balloon-vertical-align` (`normal`). Default silhouette is `oval` unless a shape or voice class or `--enc-balloon-shape` selects another. |
| `.enc-balloon-group` | Absolute stack of direct `.enc-balloon` or `<p>` paragraphs at `--enc-balloon-x/y` (default `40px`), gap `16px`, alternating even-child indent up to 44px, one connected outline and shared tail settings. |
| `.enc-balloon-text` | Optional direct child text block inside `.enc-balloon` with `--enc-balloon-text-width` (default `100%`). Constraining its width opts out of automatic balloon sizing and gives measurement a conservative text region. |
| `.enc-balloon--whisper` | Italic dialogue at `--enc-whisper-size` (15px), `--enc-whisper-leading` (1.15), dashed outline (`--enc-balloon-dash: 8 6`). |
| `.enc-balloon--shout` | Bold dialogue at `--enc-shout-size` (24px), `--enc-shout-leading` (1.05), padding `18px 28px`; defaults to `burst` shape and straight stems when shape/tail style are `auto`. |
| `.enc-balloon--thought` | Padding `18px 28px`; defaults to `cloud` shape and `thought` stem style when shape/tail style are `auto`. |
| `.enc-balloon--electronic` | Monospace font (`--enc-font-mono`), padding `18px 28px`; defaults to `angular` shape and straight stems when shape/tail style are `auto`. |
| `.enc-balloon--shape-oval` | Sets `--enc-balloon-shape: oval`. |
| `.enc-balloon--shape-rounded-rectangle` | Sets `--enc-balloon-shape: rounded-rectangle` (uses `--enc-balloon-radius`). |
| `.enc-balloon--shape-capsule` | Sets `--enc-balloon-shape: capsule` (fully rounded ends). |
| `.enc-balloon--shape-cloud` | Sets `--enc-balloon-shape: cloud`. |
| `.enc-balloon--shape-burst` | Sets `--enc-balloon-shape: burst`. |
| `.enc-balloon--shape-angular` | Sets `--enc-balloon-shape: angular`. |
| `.enc-balloon--breakout` | Additive `z-index: 3000` band so a `.enc-balloon` or `.enc-balloon-group` inside a panel can escape clipped or rotated panel bounds without changing coordinates. |
| `.enc-caption` | Caption box at `--enc-caption-x/y` (`0%`), `--enc-caption-width` (auto), `--enc-caption-max-width` (none), padding `8px 14px` (`--enc-caption-padding` shorthand wins), `17px` caption size, `--enc-caption-leading` (1.2), `--enc-caption-align` (`start`), `--enc-caption-background` (parchment default), `--enc-caption-ink`, `--enc-caption-border` (2px), `--enc-caption-outline`, `--enc-caption-radius`, `--enc-caption-shadow`. |
| `.enc-caption--floating` | Unboxed caption: transparent background, no border, padding 0, `--enc-annotation-size` (15px) and `--enc-text` ink default. |
| `.enc-caption--literary` | Prose serif font (`--enc-font-prose`) and normal text case. |
| `.enc-caption--narration` | Italic caption text. |
| `.enc-caption--inverted` | Swaps caption defaults to `--enc-ink` background with `--enc-paper` ink and border. |
| `.enc-caption--top-start` | Pins caption to block-start / inline-start edge at `--enc-caption-inset` (16px default). |
| `.enc-caption--top-end` | Pins caption to block-start / inline-end edge at `--enc-caption-inset`. |
| `.enc-caption--bottom-start` | Pins caption to block-end / inline-start edge at `--enc-caption-inset`. |
| `.enc-caption--bottom-end` | Pins caption to block-end / inline-end edge at `--enc-caption-inset`. |
| `.enc-caption--top` | Stretches caption across top inline edges (`inset-inline: var(--enc-caption-inset)`). |
| `.enc-caption--bottom` | Stretches caption across bottom inline edges. |
| `.enc-caption--flush` | Sets `--enc-caption-inset: 0px` for edge-pinned captions. |
| `.enc-sfx` | Sound effect lettering at `--enc-sfx-x/y` (`0%`), `--enc-sfx-width` (auto), `rotate: var(--enc-sfx-rotation)`, bold display font (`--enc-font-display`) at `--enc-sfx-size` (96px), `--enc-sfx-color`, `--enc-sfx-shadow`, outline width/color via `--enc-sfx-outline-width` / `--enc-sfx-outline-color`. Nonzero `--enc-sfx-arc` renders curved SVG text paths. An explicit `--enc-sfx-width` scales the complete arc proportionally. |
| `.enc-display` | Large display text (`--enc-font-display`, `--enc-display-size: 112px`, weight 700, `--enc-display-leading: 1`, `--enc-display-color` default `--enc-text`) without balloon box positioning. |

Theme and surface classes:

| Class | Responsibility |
| --- | --- |
| `.enc-theme-ink` | Ink color roles and typography defaults (dark `color-scheme`, `--enc-canvas-bg: #1d1c1a`). Default book theme. |
| `.enc-theme-noir` | Noir palette (`--enc-canvas-bg: #0c0c0c`, `--enc-graphite: #1a1a1a`, `--enc-text: #fff`) with Ink type scale. |
| `.enc-surface-night` | Dark reading surface (`--enc-canvas-bg`, `--enc-text`, `--enc-muted`) without changing theme type roles. |
| `.enc-surface-paper` | Light paper surface using `--enc-paper`, `--enc-ink` and `--enc-stone`. |
| `.enc-surface-parchment` | Warm parchment surface using `--enc-parchment`, `--enc-ink` and `--enc-stone`. |

Prose and in-story document classes:

| Class | Responsibility |
| --- | --- |
| `.enc-prose` | Standalone reflowing prose section: `19px` (`--enc-prose-size`) over `65ch` measure (`--enc-prose-measure`) plus `24px` padding (`--enc-prose-padding`), leading `1.65`, paragraph indent `1.5em` and gap `0` defaults. Inside `.enc-page`/`.enc-spread` it stays on the scaled stage with 38px (`--enc-prose-composition-size`) type and 48px padding. |
| `.enc-prose--novel` | Novel paragraph convention (`--enc-paragraph-indent: 1.5em`, `--enc-paragraph-gap: 0`). |
| `.enc-prose--editorial` | Editorial paragraph convention (no indent, `--enc-paragraph-gap: 1em`). |
| `.enc-prose--columns` | Multi-column prose with `--enc-prose-column-width` (`28ch`), `--enc-prose-columns` (`2`), `--enc-prose-column-gap` (`48px`) and `--enc-prose-column-rule` (`none`); responsive column collapse follows browser column sizing. |
| `.enc-footnote` | Smaller (`0.7368em`) reference footnote block with `1.5em` top margin. |
| `.enc-scene-break` | Centered `⁂` separator rule with `1.5em` block margins. |
| `.enc-drop-cap` | `::first-letter` drop cap on a paragraph; the reader refines its size and offset from line metrics on enhanced pages. |
| `.enc-document` | Handwritten in-story document container (`--enc-font-handwritten`, `--enc-document-size: 1.15em`, `--enc-document-padding: 1.5em`, paragraph gap `0.75em`). |
| `.enc-transmission` | Monospace (`--enc-font-mono`) text with `white-space: pre-wrap` and preserved case, for line-broken transmission or terminal logs. |
| `.enc-timestamp` | Inline metadata timestamp in monospace (`--enc-font-mono`), normal case. |
| `.enc-messages` | Vertical message list (`<ul>`) with `--enc-messages-gap` (`10px`), `--enc-messages-padding` (`20px`), `--enc-messages-size` (dialogue default), `--enc-message-max-width` (`78%`) and radius tokens (`--enc-message-radius`, `--enc-message-tail-radius`). |
| `.enc-messages--overlay` | Absolute `.enc-messages` positioned by `--enc-messages-x/y/width/max-width`. |
| `.enc-messages-header` | Header row above message bubbles. |
| `.enc-message` | Individual message bubble; customize spacing with `--enc-message-padding-block` and `--enc-message-padding-inline`. |
| `.enc-message--received` | Start-aligned received bubble using `--enc-message-received-background`, `--enc-message-received-ink` and `--enc-message-received-outline`. |
| `.enc-message--sent` | End-aligned sent bubble using `--enc-message-sent-background`, `--enc-message-sent-ink` and `--enc-message-sent-outline`. |
| `.enc-message-meta` | Small sender/time metadata inside or beside a message. |
| `.enc-note` | Sticky note card with handwritten font, `--enc-note-background` (`#f6e8a6`), `--enc-note-rotation` (`-1.5deg`), `--enc-note-max-width` (`280px`), `--enc-note-size/padding/shadow/border/ink` tokens. |
| `.enc-note--overlay` | Absolute `.enc-note` positioned by `--enc-note-x/y/width/max-width` and given `z-index`. |
| `.enc-note--tape` | Decorative `::before` tape strip above a note. |
| `.enc-email` | E-mail card with sans font, `--enc-email-padding` (`20px`), `--enc-email-background`, `--enc-email-ink`, `--enc-email-border` (2px width), `--enc-email-outline`, `--enc-email-radius` (6px), `--enc-email-size/leading/font` tokens. |
| `.enc-email--overlay` | Absolute `.enc-email` positioned by `--enc-email-x/y/width/max-width`. |
| `.enc-email-header` | Header block containing subject and metadata grid. |
| `.enc-email-subject` | Subject line typography. |
| `.enc-email-meta` | Definition-list metadata grid (`<dl>` with `<dt>`/`<dd>`). |
| `.enc-email-body` | Body copy container for paragraphs. |
| `.enc-post` | Social post card with `--enc-post-background`, `--enc-post-radius` (`14px`), `--enc-post-border` (`2px` width) and `--enc-post-*` color/type/padding tokens. |
| `.enc-post--overlay` | Absolute `.enc-post` positioned by `--enc-post-x/y/width/max-width`. |
| `.enc-post-header` | Post header row with author identity and timestamp. |
| `.enc-post-author` | Display-name emphasis. |
| `.enc-post-handle` | Monospace handle text. |
| `.enc-post-meta` | Post metadata or footer engagement row. |
| `.enc-post-body` | Post body copy container for paragraphs. |

Effects and atmosphere classes:

`.enc-effect` is an authored panel-clipped overlay layer (`position: absolute; inset: 0; z-index: 1; pointer-events: none`) that pairs with `.enc-effect--<name>` atmosphere presets. It is distinct from the `data-enc-effect` attribute, which runs one-shot element reveal presets on `.enc-panel` or other elements.

| Class | Responsibility |
| --- | --- |
| `.enc-effect` | Overlay base with `--enc-atmosphere-opacity` (1), `--enc-atmosphere-speed` (1s), `--enc-atmosphere-angle` (104deg), `--enc-atmosphere-color` and `--enc-atmosphere-mask` (none). |
| `.enc-effect--rain` | Slanted multi-plane rain overlay (`--enc-atmosphere-opacity` 0.56, speed 4.4s). |
| `.enc-effect--snow` | Drifting snow overlay (opacity 0.72, speed 7s). |
| `.enc-effect--motes` | Floating light motes (opacity 0.78, speed 8.5s, uses `--enc-atmosphere-color`). |
| `.enc-effect--sunbeams` | Angled sunbeam shafts (`--enc-atmosphere-angle` 138deg, opacity 0.56, speed 9s). |
| `.enc-effect--mist` | Soft drifting mist ellipses (opacity 0.65, speed 12s, ease-in-out alternate). |
| `.enc-effect--vignette` | Radial edge vignette from `--enc-atmosphere-color` (`rgb(14 12 10 / 85%)`, opacity 0.55, no animation). |
| `.enc-effect--halftone` | Dot grid texture in `--enc-atmosphere-color` (default `--enc-ink`) at `--enc-atmosphere-size` (6px) spacing and opacity 0.16; static. |
| `.enc-effect--lightning` | Periodic screen-blend flash in `--enc-atmosphere-color` (opacity 0.28, speed 7.5s). |
| `.enc-effect--speed-lines` | Horizontal speed streaks masked clear of the center (opacity 0.45, speed 0.9s). |
| `.enc-effect--focus-lines` | Radial conic speed lines masked to the frame edges in `--enc-atmosphere-color` (opacity 0.42, speed 1.8s). |

## Vocabulary reference

The book supplies inherited Ink typography. Dialogue starts at 19px, whispers at 15px, shouts at 24px, captions at 17px and annotations at 15px. Adjust `--enc-dialogue-size` for the dialogue role. A book-wide `--enc-lettering-size` also overrides captions, whispers, shouts and SFX.

The markup contract has three kinds of `data-enc-*` attributes. Authoring attributes are yours to write. Dual attributes are read once at initialization and then reflect live reader state; change them through the `Reader` methods (`setMotion`, `setMode`, `setZoom`), not by writing the attribute. Runtime attributes are read-only output you may observe or target in CSS but never set.

Authoring attributes:

| Attribute | Purpose |
| --- | --- |
| `data-enc-type`, `data-enc-placement`, `data-enc-number` | Stage metadata: page type, spread placement, presentation numbering |
| `data-enc-effect`, `data-enc-effect-children`, `data-enc-trigger`, `data-enc-effect-target`, `data-enc-effect-replay` | Use `enter` for element intersection, `stage` for surrounding comic stage intersection, or `manual` for explicit activation. A stage trigger outside a comic stays static. Replay runs on re-entry or an explicit trigger. Put `data-enc-effect-children` on a container with `--enc-effect-stagger` (default `0s`) to stagger direct element children in source order; mark individual children `data-enc-effect="none"` to skip them |
| `data-enc-parallax`, `data-enc-parallax-axis` | Scroll-linked parallax depth and axis (with `--enc-parallax-range`) |
| `data-enc-play` | Visible-only video playback policy (`visible`, `enter`, `manual`) |
| `data-enc-tail`, `data-enc-connect` | Stem directions, speaker coordinates and manual balloon connections |
| `data-enc-ref`, `data-enc-owner`, `data-enc-coords` | Breakout anchor references, panel ownership and optional `data-enc-coords="owner"` panel-local coordinates |
| `data-enc-callout` | Inset panel zoom callout target (`x,y[,r]` or `panelId:x,y[,r]`) on `.enc-panel` |
| `data-enc-hash` | Opt-in URL hash deep linking on the reader root |
| `data-enc-direction` | Reading direction (`ltr`/`rtl`) on the reader root or book (resolved at init and reflected onto the reader root) |

Dual attributes (optional initial authoring value on `.enc-reader`, then updated through `setMotion`, `setMode`, `setZoom`): `data-enc-motion`, `data-enc-mode`, `data-enc-zoom`.

Runtime attributes: `data-enc-enhanced`, `data-enc-generated`, `data-enc-outlined`, `data-enc-contoured`, `data-enc-cuts-active`, `data-enc-spread-side`, `data-enc-shape`, `data-enc-tails`, `data-enc-compound`, `data-enc-hidden`, `data-enc-effect-state` (`armed`/`active`), `data-enc-effect-paused`, `data-enc-parallax-active`. Host elements: `data-enc-enhanced` on `.enc-reader`; `data-enc-hidden` on hidden `.enc-stage-slot` wrappers or standalone prose sections; `data-enc-cuts-active` on the cut container; `data-enc-spread-side` on paired `.enc-page` elements; `data-enc-contoured` on rail-wrapped `.enc-balloon` elements; `data-enc-outlined` on outlined balloons and panels (and compound/breakout followers); `data-enc-shape`, `data-enc-tails` (rendered tail count, omitted at zero) and `data-enc-compound` (member count) on the generated `svg.enc-balloon-shape`; `data-enc-effect-state` on `[data-enc-effect]` targets, `data-enc-effect-paused` on `.enc-effect` overlays, and `data-enc-parallax-active` on `[data-enc-parallax]` layers; `data-enc-generated` marks runtime-generated nodes.

The runtime also generates structural elements and classes that are not authoring surface: `enc-stage-slot`, `enc-spread-row`, `enc-panel-frame`, `enc-panel-halo`, `enc-zoom-callout` (`enc-zoom-cone`, `enc-zoom-line`, `enc-zoom-target`), `enc-balloon-shape`, `enc-balloon-rail` and `enc-sfx-svg`. Style authored content through the documented classes and tokens instead. `enc-art-frame` (an authored clipping wrapper for `.enc-art--layer`), `enc-anchor` (an authored reference marker for `data-enc-ref`) and `enc-sr-only` (a visually hidden text helper) are authored elements, not runtime-generated nodes.

Events dispatched from the reader root: `enc:reader-ready`, `enc:page-enter`, `enc:page-exit`, `enc:position-change`, `enc:effect-enter` and `enc:composition-warning`. Effects are one-shot or replayed in place, so `enc:effect-enter` deliberately has no exit counterpart; scroll-driven state changes arrive through `enc:position-change`.

## JavaScript and lettering exports

The `enceinte` entry exports `createReader` plus pure geometry and spread helpers and their TypeScript types. The `enceinte/lettering` entry is an optional read-only measurement adapter; importing `enceinte` alone never runs measurement.

Geometry, spread and stage helpers:

- `createReader(root, options?)` returns the `Reader` mounted on `root`. It throws `TypeError` unless `root` is an `.enc-reader` `HTMLElement`, and `Error` unless it contains exactly one `.enc-book` and a positive pixel `--enc-design-width` on the book. Calling it again on the same root returns the existing instance (keeping its first options) until `destroy()`. Options are `ReaderOptions` (table above); `mode` accepts `ReaderMode`, `zoom` accepts `ReaderZoom` (`ReaderZoomPreset` or a number clamped to 0.1–4).
- `fitScale(availableWidth, designWidth)` returns `min(1, availableWidth / designWidth)`. It throws `RangeError` if `designWidth` is not positive and finite or `availableWidth` is negative or non-finite.
- `computeScale(zoom, availableWidth, availableHeight, designWidth, designHeight)` resolves `fit-width`, `fit-composition` (2.2 height/width ratio cutoff), `actual` (1) or a clamped numeric zoom factor. A non-finite or non-positive numeric zoom throws `RangeError`; fit presets validate `availableWidth` and `designWidth` through `fitScale`, while `actual` and numeric zoom do not use them.
- `readerZoomPresets` is `['fit-width', 'fit-composition', 'actual']`; `readerModes` is `['continuous', 'continuous-spread', 'page', 'spread', 'panel']`; `readingDirections` is `['ltr', 'rtl']`.
- `buildSpreads(stages, direction?)` groups `readonly SpreadStage[]` (`{ index, kind, placement, adjacent? }`) into `readonly (readonly number[])[]` reading-order index tuples. `direction` defaults to `'ltr'` and is a `ReadingDirection` (`ltr` or `rtl`). Explicit spreads, covers and `standalone`/`center` placements never pair; synthetic pairs require DOM adjacency (`adjacent !== false`).
- `pageTypes` is `['ordinary', 'cover', 'divider', 'credits', 'blank']` (`PageType`); `pagePlacements` is `['auto', 'standalone', 'left', 'right', 'center']` (`PagePlacement`). `reader.stages` returns `readonly StageInfo[]` (`{ element, id, kind: 'page' | 'spread', type, placement, number, index }`).
- `effectPresets` (`EffectPreset`: `fade`, `rise`, `pop`, `flash`, `shake`, `wipe`), `effectTriggers` (`EffectTrigger`: `enter`, `stage`, `manual`), `atmospherePresets` (`AtmospherePreset`), `motionPreferences` (`MotionPreference`: `auto`, `reduced`) and `videoPlayPolicies` (`VideoPlayPolicy`: `visible`, `enter`, `manual`) export the exact allowed string arrays.
- `computeParallaxShift(elementCenter, viewportSpan, factor, range = 64)` returns the clamped, rounded scroll-parallax offset in pixels, or `0` for non-finite or non-positive spans, factors or ranges.

`Reader` properties and methods:

- Read-only properties: `stages`, `direction` (`ReadingDirection`), `mode` (`ReaderMode`), `zoom` (`ReaderZoom`), `scale` (current numeric display scale), `position` (`ReaderPosition`), `spreads` and `motion` (effective `MotionPreference`: `'reduced'` when forced or when `'auto'` meets an OS reduce preference, otherwise `'auto'`).
- `next()` and `previous()` advance or return one reading stop and return `true` when the position changed.
- `goTo(target)` takes an ID string, zero-based comic stage index number, or `ReaderPositionTarget` (`{ pageId, offsetY? }` or `{ stageIndex, offsetY? }`, never both). Returns `true` when it moves to a changed position, and `false` for invalid targets (leaving position and hash untouched) or a no-op same-position jump.
- Position across transitions: `setMode` keeps the active reading stop (`pageId`, `stageIndex`/`proseIndex`) and resets panel steps to the stage's first panel (`panelIndex` omitted on prose or outside panel mode). `setZoom` keeps the active stop and current `panelIndex` while preserving viewport-top offset within scroll travel. `next()`/`previous()` in `panel` mode step panels on the same stage without firing `enc:page-exit`/`enc:page-enter` (they do emit `enc:position-change`); crossing to another stage fires the comic enter/exit pair. Viewport resizes preserve the active continuous stop and top offset without dispatching `enc:position-change`. In prose-only books `stages` and `spreads` are empty, `stageIndex` is `-1`, `proseIndex` and `next()`/`previous()`/`goTo(id)` traverse prose stops, and numeric `goTo(stageIndex)` returns `false`.
- `setMode(mode)`, `setZoom(zoom)` and `setMotion(motion)` change presentation and update the dual `data-enc-mode`, `data-enc-zoom` and `data-enc-motion` attributes. After `destroy()` they are no-ops.
- `triggerEffect(element)` triggers or replays a registered `[data-enc-effect]` element owned by this reader. It returns `false` if the reader is destroyed, reduced motion is active, or `element` is not a registered effect target in this reader.
- `refresh()` re-reads authored dimensions, geometry and lettering choices, rescans effects, staggered children, parallax and video policies, and preserves unchanged active reveals. Calling it after `destroy()` is a safe no-op.
- `destroy()` is idempotent: disconnects observers and listeners and restores original stages, styles and attributes.

`ReaderPosition` fields: `pageId` (`string | null`), `stageIndex` (comic stage ordinal or −1 in standalone prose), optional `proseIndex`, `stopIndex`, `stopCount`, `visibleIds` (`readonly (string | null)[]`), `visibleNumbers` (`readonly (string | null)[]` authored `data-enc-number` labels for visible stops), `visibleStageIndices` (`readonly number[]` comic stage indices currently visible, empty on prose), `isPaged` (`true` in `page`/`spread`/`panel`, `false` in `continuous`/`continuous-spread`), `canPrevious`, `canNext`, `offsetY` (0–1 fraction of displayed stop height above the viewport top) and optional `panelIndex`/`panelCount` in panel mode.

Events bubble or dispatch from the reader root (`CustomEvent`):

| Event | `event.detail` type and fields |
| --- | --- |
| `enc:reader-ready` | `ReaderReadyEventDetail`: `{ reader }`. |
| `enc:page-enter` / `enc:page-exit` | `ReaderPageEventDetail`: `{ position, previous, stage: StageInfo }`. Fired for comic stages, not standalone prose. |
| `enc:position-change` | `ReaderPositionEventDetail`: `{ position, previous, mode, zoom }`. |
| `enc:effect-enter` | `EffectEventDetail`: `{ element, effect: EffectPreset, trigger: EffectTrigger }`. |
| `enc:composition-warning` | `CompositionWarningDetail`: `{ element, reason: CompositionWarningReason, owners, message }`. |

`CompositionWarningReason` values are `'narrative-order'`, `'unsupported-geometry'`, `'invalid-page-type'`, `'invalid-placement'`, `'unbounded-stage'`, `'invalid-tail-target'`, `'invalid-balloon-connection'`, `'balloon-clipped-by-panel'`, `'invalid-effect'` and `'invalid-cuts'`. Warnings deduplicate per element and reason until the condition clears.

Optional `enceinte/lettering` entry:

- `getLetteringBounds(balloon, style?)` returns `LetteringBounds | null` (`{ shape, width, height, stroke, radius, borderLeft, borderTop, safe: { x, y, width, height } }`) in fractional unscaled border-box pixels. Pass a precomputed `CSSStyleDeclaration` via `style` to skip a style read. It returns `null` when computed dimensions are non-positive or non-finite or when `--enc-balloon-shape` is an unknown value other than `auto` or empty. `LetteringBounds` is exported as a type.
- `measureLettering(balloon, options?)` returns a `Promise<LetteringMeasurement>`. `LetteringMeasureOptions` accepts `minWidth`, `maxWidth`, `step` and an `AbortSignal` (`signal`) for cancellation; an aborted signal rejects with `AbortError`. `LetteringMeasurement` contains `status` (`'fits' | 'overflow'`), `backend` (`'pretext' | 'dom'`), `reason` (`string | null`), `bounds`, `rendered` (`{ x, y, width, height, paintWidth, paintHeight, overflow }`), `predicted` (`{ height, lineCount, maxLineWidth } | null`), `verified` (`predicted.height` agrees with native line-box height for a plain balloon or the explicit `.enc-balloon-text` box height for constrained text bodies, within 1 design px or `leading + 1` px for contour-wrapped estimates) and `suggestion` (`{ width, height, textWidth, lineCount, maxLineWidth } | null`). It never clones or rewrites source DOM. It throws `TypeError` for a disconnected balloon and uses a conservative text rectangle when measuring an explicitly constrained direct `.enc-balloon-text` child.
- `findBalloonOverlaps(scope, minRatio = 0.15)` returns `BalloonOverlap[]` (`{ first, second, stage, ratio }`) for `.enc-balloon` elements inside `.enc-page` or `.enc-spread` stages within `scope`. It ignores balloons inside `[data-enc-hidden]` subtrees, pairs within the same `data-enc-connect` group, and intersections of 12px or less on either axis. It measures unscaled layout offsets so reader scaling does not change `ratio`, the covered fraction of the smaller balloon's area (`0`–`1`), which must exceed `minRatio`.

## Compatibility and API policy

The 0.1 line is a public preview. Patch releases preserve documented authoring contracts. A minor preview release may introduce breaking changes with migration notes in the [changelog](https://github.com/moyerdestroyer/enceinte/blob/main/CHANGELOG.md).

| Surface | Policy |
| --- | --- |
| Stable within 0.1 | Documented package entry points, reader methods, types, events, authored classes, public tokens and attributes |
| Experimental | Lab controls and the page inspector can change independently |
| Internal | Generated DOM, runtime classes, private `--_enc-*` values and files outside the export map |
| Deprecated | Replacement and removal window will be listed in the changelog. None currently. |

| Environment | Coverage |
| --- | --- |
| Chromium | Behavioral checks and visual baselines |
| Firefox | Behavioral checks |
| Playwright WebKit | Host theme, lettering typography and paragraph-group tests, and focused reader navigation, mode, bookmark, inspector, transition and audit tests. Physical Safari devices remain unverified. |
| Node | Consumer builds target Node 20.19+, subject to your build tool’s requirements. Repository development uses Node 24+ and npm 11+. |

### Host integration

For React, attach a ref to a stable wrapper that owns the complete book. In Vue, use a template ref named `root`. Keep the book structure static while enhanced. Tear down before a framework changes children.

```jsx
import { useEffect, useRef } from 'react';
import { createReader } from 'enceinte';
import 'enceinte/style.css';

export function Comic({ children }) {
  const root = useRef(null);
  useEffect(() => {
    const reader = createReader(root.current);
    return () => reader.destroy();
  }, []);
  return <div className="enc-reader" tabIndex={0} ref={root}>{children}</div>;
}
```

```vue
<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue';
import { createReader } from 'enceinte';
import 'enceinte/style.css';
const root = ref(null);
let reader;
onMounted(() => { reader = createReader(root.value); });
onBeforeUnmount(() => reader?.destroy());
</script>
<template><div ref="root" class="enc-reader" tabindex="0"><slot /></div></template>
```

Code and documentation are licensed under `MITNC-1.0` (`SPDX-License-Identifier: LicenseRef-MITNC-1.0`; see `LICENSE`). Bundled fonts retain SIL OFL 1.1 and family notices under `dist/fonts`; preserve those notices in distributions. The reader and optional measurement entry share Pretext (MIT + upstream notices); preserve its notices under `dist/licenses/pretext` when distributing the runtime. Documentation story artwork lives in the specimen book site and is excluded from this package. Print is a basic unscaled fallback; production export remains outside the current scope.
