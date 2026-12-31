# Sass and CSS enforcement

Enceinte uses a component-first CSS API: base primitives, focused modifiers, layout presets, themes and a small set of helpers. A class has a coherent responsibility; it may contain several related declarations. Linting checks mechanical conventions and explicit property-ownership contracts. Choosing a new responsibility, proving inheritance behavior and deciding whether a component remains coherent still require review.

The contributor-facing rules and required checks are summarized in [AGENTS.md](AGENTS.md). This reference explains their Sass-specific details and enforcement. [DESIGN.md](DESIGN.md) owns visual and interaction decisions, including the distinction between reusable framework themes and application styling.

## Tools and scope

Stylelint with stylelint-config-standard-scss handles the Sass source. A separate Stylelint configuration checks the final framework CSS after Sass resolves nesting and interpolation, including the local `enc/property-ownership` plugin.

- [stylelint.config.js](stylelint.config.js): source syntax and conventions across the repository, with framework-only namespace overrides.
- [stylelint.build.config.js](stylelint.build.config.js): generated package selectors and property ownership. This configuration intentionally does not ignore dist.
- [Ownership contracts](scripts/stylelint/ownership-contracts.mjs) and [custom rule](scripts/stylelint/property-ownership.mjs): modifier responsibilities, local token owners and guarded composition writes. These are repository tooling, not package exports or runtime dependencies.
- [Configuration regression tests](tests/tooling/stylelint.test.mjs): prove valid composition is accepted, invalid examples fail, and namespace rules stay scoped to the framework.

The existing ESLint setup continues to handle JavaScript and TypeScript. Adopting Biome for those files or formatting is a separate tooling decision; it is not required to enforce these CSS contracts. Avoid introducing overlapping formatters or automatic fixes without deciding which tool owns each file type.

## Source conventions

All Sass files use the standard SCSS rules plus these conventions:

- Kebab-case class names with an optional `--modifier`; Sass nesting such as `&--whisper` is checked after resolving the name. No `__element` syntax is established in this initial API.
- Kebab-case custom properties, with an optional leading underscore for private implementation values.
- At most two nesting levels beneath a root rule. Root-level at-rules such as `@media` do not consume a level; nested at-rules do. Keep selectors shallow even when this limit would permit more nesting.
- Use `@use` and `@forward`. Both Sass/CSS `@import` and selector `@extend` are disallowed in these Sass entry points. Use explicit dependencies and mixins instead.
- No routine `!important`. Every necessary exception must name the exact rule and explain the concrete constraint.
- Lint-disable comments must be scoped to named rules, include a reason, and actually suppress a violation. Unknown rule names and stale disables fail linting.
- Source lint ignores generated output, dependencies, coverage and browser reports.

Inside `packages/enceinte`, additional namespace rules apply:

| Construct | Accepted examples |
| --- | --- |
| Class | `.enc-panel`, `.enc-layout--grid-2x2`, `.enc-balloon--whisper` |
| Public custom property | `--enc-gutter`, `--enc-page-height` |
| Private custom property | `--_enc-tail-x` |
| Animation declaration | `@keyframes enc-fade` |

These are naming examples, not a list of implemented features. The docs app and external consumer projects may use their own names, such as `.study-wide` or `--study-ink`; they still follow the shared source conventions.

## Naming grammar

Names are API. Every class, token and attribute in the system follows five rules, and new names are reviewed against them:

1. **One word, one meaning.** A word names exactly one concept across the whole system. "Surface" means the Night/Paper/Parchment color axis; "stage" means the authored page/spread canvas (`enc-stage-slot`, `panelPointToStage`). Do not reuse either for the other concept.
2. **Every modifier declares its axis.** `--whisper`/`--thought`/`--shout` are semantic *types*; `--absolute` and art `--flow`/`--fill`/`--layer` are *placement*; `--breakout` is an additive *layer-band* modifier that composes with placement; `--shaped` is a *geometry variant*. A modifier must belong to a named axis, and names within an axis come from that axis's vocabulary. Sided alignment uses the edge the element sits against (`--left`/`--right`), never a directionless word like "shifted" or "indent".
3. **Runtime state is never a class.** JavaScript marks enhanced elements with `data-enc-enhanced` and `data-enc-outlined`. Authored classes stay purely authored; behavioral and semantic stage metadata (`data-enc-type`, `data-enc-placement`, `data-enc-number`, `data-enc-owner`, `data-enc-ref`) lives in `data-enc-*`.
4. **Tokens name their owner.** Geometry and transform inputs carry the owning primitive: `--enc-panel-*`, `--enc-band-*`, `--enc-art-*`, `--enc-balloon-*`, `--enc-caption-*`, `--enc-sfx-*`. Layout configuration stays on the grid namespace (`--enc-grid-*`). Do not reuse a bare `--enc-x` / `--enc-width` across nested positioning contexts.
5. **Apps namespace by their own domain.** App-level classes never mint `enc-` names. Consumer applications use public panel dimensions, art modes and alignment. Generic treatments graduate through the lab workflow; app-specific topology and story styling retain app names.

### Existing public spelling and inheritance

| Authoring choice | Current contract |
| --- | --- |
| Family or helper | `.enc-theme-ink`, `.enc-surface-night` and `.enc-fit-cover` use a single hyphen. Omit the surface class to keep the theme palette. Explicit Night has its own colors. |
| Modifier or preset | `.enc-balloon--whisper`, `.enc-prose--editorial`, `.enc-format--comic` and `.enc-layout--hero-top` use a double hyphen. |
| Ink and outlines | Balloon and caption text use `-ink`, their frame colors use `-outline` and their widths use `-border`. SFX use `--enc-sfx-color`, `--enc-sfx-outline-color` and `--enc-sfx-outline-width` for stroked glyphs. |
| Type hierarchy | Role sizes inherit from the book. `--enc-dialogue-size` affects dialogue and voices using that role. An inherited `--enc-lettering-size` overrides size choices across balloons, captions and SFX. Set it on an individual element for a local exception. |
| Geometry | Page margin, preferred ratio and gutters can inherit. A balloon resets `--enc-balloon-tail-length` to `auto`. Set it on the balloon or use a book-scoped descendant rule. |

Keep these public spellings stable. Use the existing family grammar when extending a preset list and name both the owner and quantity for new dimensional tokens. Application code may observe rendered geometry or public reader state. Private `--_enc-*` values can change without notice.

Panel transforms use the individual `rotate` property, never the `transform` shorthand: an untransformed panel must not create a stacking context, or nested breakout content cannot paint above later siblings. Layered artwork keeps its composed `transform: rotate() skew() scale()` and `transform-origin` declarations because art never hosts breakout content. Shaped panels take their mask and frame from the single `--enc-panel-shape` geometry; do not introduce a separate frame definition.

## Document, comic and reader responsibilities

The [live anatomy study](apps/docs/labs/reader/index.html#anatomy) in Reader Lab labels a real mixed-format publication and maps current public names to their Sass owners. These are responsibility boundaries within the existing `enc-` namespace, not new class prefixes or a proposed module split.

| Responsibility | Current implementation | Owns |
| --- | --- | --- |
| Authored document | `themes/_ink.scss`, `themes/_noir.scss`, `_tokens.scss` | `.enc-book` defaults, artistic theme, inherited color/type roles and book design width. |
| Surface | `_surfaces.scss` | Night/Paper/Parchment color roles, independent of format and reader presentation. |
| Comic composition | `_composition.scss`, `layouts/_presets.scss` | Page/spread stages, bands, panels, artwork sizing and composed art transform; layout presets arrange regions. |
| Geometry and frames | `_geometry.scss` | Panel placement (`--absolute`, `--inset`), individual `rotate`, masks, frames, generated `.enc-zoom-callout` connectors (`data-enc-callout`) and breakout layer placement. |
| Lettering | `_lettering.scss` | Balloon, caption and SFX roles, local positioning and focused voice/type modifiers. |
| Flowing prose and correspondence | `_prose.scss`, `documents/` | Prose typography, Novel/Editorial conventions, handwritten `.enc-document`, monospace `.enc-transmission`/`.enc-timestamp`, `.enc-messages` texting threads, `.enc-note` sticky notes (`--overlay`, `--tape`), `.enc-email` correspondence (`--overlay`) and `.enc-post` social cards (`--overlay`). Stage `.enc-prose` uses `position: relative` so cover/credits/divider prose paints above direct stage artwork without creating a stacking context. |
| Motion, atmosphere and media | `_effects.scss`, `effects/*`, `media/*` | Panel-clipped `.enc-effect` / `.enc-effect--*` atmospheric overlays (`--enc-atmosphere-*`, `@keyframes enc-atmosphere-*`), triggered `[data-enc-effect]` reveals/impacts (`--enc-effect-*`, `@keyframes enc-effect-*`), `[data-enc-parallax]` scroll-linked `translate` channel (`--enc-parallax-range`, locally reset `--_enc-parallax-x/y`), visible-only `<video data-enc-play>` lifecycle and reduced-motion states. |
| Reader presentation | `_reader.scss`, `reader/create-reader.ts` | Viewport overflow, stage/spread gaps, runtime stage scaling, paginated/spread presentation and generated scroll-footprint wrappers. |

Sass paths above are relative to `packages/enceinte/src/scss/`; the runtime path is relative to `packages/enceinte/src/`. Consumers import the public CSS or Sass entry point, not these implementation files.

“Document” in architecture prose means the authored HTML publication; its root is `.enc-book`. The existing `.enc-document` class means an in-story letter or note, not the publication root. “Comic” describes fixed composition, not a required `.enc-comic` wrapper. “Stage” means a page/spread canvas; “surface” stays the independent color axis. The anatomy study records these current meanings so naming changes can be discussed against working markup.

Publication context does not prescribe routing. A multi-chapter comic may keep a distinct URL per chapter, each with its own reader/book context and continuous sequence of loaded stages. An HTML route is separate from an authored `.enc-page`; the book root does not require every chapter to be loaded together.

Custom properties inherit unless reset. Book-wide artistic color and type roles (as well as `--enc-lettering-font`, `--enc-lettering-case` and `--enc-lettering-size` across balloons, voices, captions and SFX) intentionally inherit; local geometry requires defaults at the owning primitive. Because `--enc-lettering-size` overrides every lettering role uniformly (useful for lab sliders and per-element tweaks), books adjusting body dialogue scale should override `--enc-dialogue-size` (and role tokens like `--enc-whisper-size`, `--enc-shout-size`, `--enc-caption-size`) rather than setting `--enc-lettering-size` on `.enc-book`. Stages (`.enc-page`, `.enc-spread`) do not nest and read `height: var(--enc-page-height, auto)` directly so single-class stage rules declared before the package stylesheet keep their authored height. Panels reset `--enc-panel-x/y/width/height`, ratio, region, shape and rotation. Bands reset `--enc-band-width/height`, ratio, area and flow spacing. Layered artwork resets `--enc-art-x/y/width/height`, uniform/per-axis scale, skew, rotation and origin. Balloons, captions and SFX each reset their own x/y/width (plus `--enc-sfx-rotation: none` on `.enc-sfx`, and local balloon silhouette, fit, tail, bridge, padding and box-alignment tokens). `--enc-sfx-font` and `--enc-sfx-shadow` may be set per SFX or inherited from a stage/book. `[data-enc-parallax]` resets `--enc-parallax-range` and private `--_enc-parallax-x/y` so nested parallax layers never double-translate. Keep any further reset changes tied to a concrete composition fixture.

Runtime composition indexing captures authored stage/panel/owner relationships before paint normalization. Anchor mapping and breakouts share design-space geometry helpers, including border offsets and rotation origins. Bounded breakout relocation stays in the existing band/group, preserves measured dimensions and inheritance, and refuses to cross later authored narrative content. See the [bounded breakout contract](tech-design.md#bounded-breakout-enhancement) for support and diagnostics.

The reader's `.enc-stage-slot` is generated implementation structure, not author markup. Runtime state lives in `data-enc-*`; public authored modifiers continue to describe author choices. The anatomy study's `anatomy-*` labels, focus control and width control belong to the docs app. Highlighting changes outlines and label colors without composing transforms or changing the story's DOM order.

## Composition contract

A composition is a hierarchy of local coordinate spaces. `enc-page` / `enc-spread` are canvas coordinate stages; bands and panels nest further origins. Positioning method (flow, grid, absolute), coordinate ownership (nearest composition container in markup) and measurement units (`%`, `px`, ratio) stay independent. Overflow and breakout do not change ownership. Layout strategy is independent of the HTML document hierarchy:

| Concern | Owner | Contract |
| --- | --- | --- |
| Stage | `.enc-page`, `.enc-spread` | Canvas coordinate stage: authored design width, optional definite height and semantic reading order. Reader scaling never changes its internal layout. |
| Group | Optional `.enc-band` | Local coordinate space for grouped panels and shared overlays. A row is one use of a band; bands are not required around every panel. |
| Layout | Container grid/preset/freeform or ordinary flow | Tracks, areas and gutters arrange children, or freeform establishes a local absolute positioning context. Panels that span rows share a common grid container. |
| Bounds | `.enc-panel` | Grid placement via `--enc-panel-area` or explicit `--enc-panel-x/y/width/height`. Prefer `%` of the owning band/stage for freeform placement; `px` for fine tweaks. Explicit coordinates are an alternative to grid layout, not a second document format. |
| Shape | Panel's `--enc-panel-shape` | A silhouette within its local rectangular bounds. The same geometry drives clipping and the enhanced frame. |
| Frame/mask | Geometry implementation | Frame position and stroke match the authored silhouette. Shape must not silently choose artwork fit, rotation or lettering. |
| Artwork | `.enc-art` with optional modes/fit | Default fill+cover (intrinsic when the panel is unsized); `--flow`, `--fill`, `--layer` and additive `--breakout`; fit utilities `.enc-fit-*`; focal `--enc-art-position`. Panel-local `%` for layered geometry. |
| Lettering | Balloon/caption/SFX | Selectable source text, authored in safe regions and in semantic DOM order. Default x/y/width in `%` of the owning panel. Lettering size stays design `px` and does not auto-scale when a panel alone changes size. Polygon clipping does not automatically reflow text into its interior. |

**Unit guidance:** `%` for relative placement and proportional sizes inside a definite owner; ratio for panel aspect; `px` for gutters, borders, lettering size and fine adjustments. Vertical `%` needs a resolved container height. Changing `--enc-design-width` adapts relative geometry; fixed `px` remains fixed. Uniform reader scaling still scales the whole authored canvas.

The [Layout Lab comparison](apps/docs/labs/layout/index.html#composition) applies this contract to rows, spanning grids and shared diagonal panels using the same sample artwork. The creator reviewed and accepted the names together on the annotated specimens before the row study migrated. In `#composition`, Sass derives fixed diagonal polygon coordinates and CSS places them; `.enc-layout--cuts` complements that CSS-only baseline when authors want runtime planar-cut slicing from `--enc-cuts`. Polygon clipping never shrinks or auto-reflows panel text, while curved multi-line balloons wrap copy via CSS float rails (`--enc-balloon-fit`) and `enceinte/lettering` stays opt-in and read-only.

## Public grid and panel vocabulary

The [common panel rows study](apps/docs/labs/layout/index.html#rows) now consumes public presets. `.enc-layout--columns-full`, `--columns-50-50`, `--columns-25-75` and `--columns-75-25` arrange horizontal tracks. `.enc-layout--rows-25-75`, `--rows-50-50` and `--rows-75-25` divide a definite vertical space. Row and column presets may compose on the same container. None chooses panel shape, lettering or artwork fitting.

`.enc-layout--grid` accepts arbitrary CSS tracks and named areas through `--enc-grid-columns`, `--enc-grid-rows` and `--enc-grid-areas`. Child panels use `--enc-panel-area`; child bands use `--enc-band-area`. These inputs reset locally on **each** new grid/preset container: columns default to one flexible track, rows and areas to `none`. Nested column bands therefore do not inherit a page's row tracks or named topology. Tracks, areas and gaps remain ordinary CSS, not a parallel JSON layout format. The existing grid-2x2, hero-top and split-vertical presets remain supported.

`.enc-layout--freeform` is the same kind of layout capability for absolute placement. Apply it to a band or page to establish the local positioning context. Absolute children use `enc-panel--absolute` with `--enc-panel-x/y/width/height` and optional `--enc-panel-z`. Prefer band-relative `%` for those tokens so a design-width change redistributes the composition; keep `px` for gutters and small authored offsets. Overlap and overflow beyond the container are allowed; DOM order remains the reading order; the reader scales the whole stage. When every child is absolute, give the container a definite `--enc-band-height` / `--enc-page-height` or aspect ratio (`--enc-band-ratio` / `--enc-page-ratio`). Positioning is CSS-only.

`.enc-layout--cuts`, `.enc-layout--cuts-row` and `.enc-layout--cuts-column` slice a definite-height band or stage into gutter-separated polygon faces via `enhanceCuts()`. `--enc-cuts` (default `none`) and signed `--enc-cut-tilt` (default `8%`) reset locally on each cut container so nested bands never inherit a parent's cut list. `--enc-cuts` accepts slash-separated point lists (`x y, x y[, x y ...] / ...` over `%`, `px`, `0` and `calc(...)`), snapping shared endpoints within `1px` and supporting `meet` on start/end points to stop at the first prior cut. Every shared interior seam insets adjacent faces inward by `var(--enc-gutter) / 2` along its Euclidean normal while keeping outer container edges flush. Plain `.enc-panel` children auto-assign in reading order (`ltr`/`rtl`), with optional 1-based `--enc-panel-region` (reset to `auto` on `.enc-panel`) for custom ordering or intentionally empty regions; each panel receives its face's tight bounding box, local `polygon(...)` clip and matched `.enc-panel-frame`. Trailing `.enc-balloon--breakout` and `.enc-art--breakout` suffixes hoist cleanly out of both rotated and unrotated polygon-clipped panels.

Percentages divide **usable space after padding and gutters**, a creator-confirmed choice. CSS Grid fractional tracks implement that budget without adding raw percentage widths to a gap. The fixed 1000×1200 design-pixel page has 32px padding: a 24px row gutter leaves 1112px of track height; 25/75 yields 278px and 834px. A split row has 936px before its gutter, so 25/75 of the remaining 912px yields 228px and 684px. Borders are inside each panel box. This study does not establish percentage sizing for auto-height pages.

An absolute `.enc-band--safe` owns position and inset from the four resolved stage padding values. Its children use ordinary band coordinates. An only-child panel defaults to 100% height inside a band, resolving to intrinsic height in unsized flow. Cut containers use equal implicit grid rows as a fallback, with two explicit tracks along the row or column preset axis. Insets consume the same shape token as shaped panels. The separate `.enc-panel--clip` modifier clips every child, including any overflow lettering.

Panels accept `--enc-panel-width/height` in ordinary flow as well as explicit placement; bands accept `--enc-band-width/height`. Local defaults are `auto` except for the only-child height above. Panels additionally accept `--enc-panel-ratio`, reset to `auto`. A definite width/height takes precedence over preferred aspect ratio. `.enc-panel--align-left`, `--align-center` and `--align-right` use physical horizontal margins and do not set dimensions. Within a grid, its grid area is the containing region. Within flow, the parent content box is the reference. The existing absolute modifier owns position only; the base primitive owns width.

Artwork defaults to fill with cover fitting and stays in normal flow so an unsized panel still receives intrinsic height. `.enc-art--flow` forces intrinsic proportions; `.enc-art--layer` owns absolute `--enc-art-*` geometry; `.enc-art--breakout` only changes layer band. Fit utilities `.enc-fit-cover`, `--contain`, `--stretch` and `--none` set `object-fit`; focal position uses `--enc-art-position`.

## Shared diagonal proof and frame ownership

The diagonal study retains its five-panel topology as authored Sass. One line with run 468px, rise 200px and starting height 180px supplies both adjacent polygon edges. A 24px normal gutter requires a vertical offset of `24 * sqrt(1 + (200 / 468)^2)`, rather than a 24px vertical shift. Polygon coordinates remain local to each panel's rectangular bounds; those bounds may overlap while the visible silhouettes remain disjoint. This proves one shared straight boundary, not a general polygon-offset or curved-gutter engine.

The enhanced SVG frame uses the same border-box coordinates as CSS `clip-path`. Absolute SVG children otherwise resolve against the padding box, so the frame expands by the declared panel border width on each side. Its local z-index is 1, above ordinary artwork and below lettering at 2. The stroke remains doubled because the panel clip discards its outer half. The static fallback retains clipping, artwork and safe source text; diagonal frame strokes remain enhancement-only. Authored polygons in this proof use resolved px or percentage coordinates; general computed-path geometry remains outside this gate.

The independent [composition fixture](fixtures/composition.html) consumes package exports and its own authored styles. [Composition browser tests](tests/integration/composition.spec.ts) derive expected tracks, normal distances and frame extents independently, test safe/selectable captions, default isolation, independent readers and exact teardown.

## Compiled framework contract

Sass can generate selectors that cannot be reliably judged from source alone. The built CSS must satisfy:

- Every class, custom-property declaration and keyframe name retains the framework namespace.
- Zero ID selectors. IDs remain available in HTML for reading anchors and ownership references.
- At most two combinators per selector, to limit dependency on ancestor structure.
- Maximum specificity `0,2,0`: zero IDs, up to two class/attribute/pseudo-class units, and no extra type specificity when that ceiling is reached. Simpler selectors are preferred.

Use `:where()` when structural matching should contribute no specificity. It does not exempt selector contents from the namespace or ID checks. The compiled pass ignores lint-disable comments so generated output cannot bypass the contract.

## Property-ownership enforcement

`enc/property-ownership` runs only on generated framework CSS, through `npm run lint:styles`. It does not restrict app-owned experiments, consumer styles, inline HTML or runtime style writes. Source-only lint does not run this rule: Sass interpolation, loops and nesting must resolve first.

The contract is deliberately focused on implemented boundaries, rather than an exhaustive declaration inventory for every base primitive:

| Boundary | Enforced responsibility |
| --- | --- |
| Modifiers, attributes and fit helpers | Every styled target class containing `--`, every `enc-fit-*` target, and pure `[data-enc-*]` behavioral selectors (`[data-enc-effect]`, `[data-enc-parallax]`) need a registered contract. Breakout owns layer band; panel alignment owns horizontal margins; panel edge-bleed modifiers own only their corresponding edge margin(s); absolute panel placement owns position and z-index; panel shape owns its mask input; artwork modes own their declared sizing/placement; layouts own tracks, gaps and sizing minima. Voice presets retain their current related type, padding and border declarations. |
| Local token declarations | Public and private panel, band, art, balloon, caption, SFX, grid, cut, stage (`--_enc-stage-pad-*`), messages/message, note, email, post, zoom and page inputs belong to the actual target primitive or registered modifier. `.enc-book` additionally owns the inheritable `--enc-page-margin*` and `--enc-page-bleed` defaults without exposing them to themes, surfaces or format modifiers. A panel ancestor cannot authorize a balloon to write panel dimensions. `--enc-page-gap` and `--enc-spread-gap` belong to the reader. Token references remain free to inherit and compose. |
| Themes and surfaces | Themes own the enumerated color, typography and appearance roles. Only the book installs the design width, gutters and frame border/radius defaults. Surfaces own color roles. Neither owns local position or dimensions; surfaces do not own type roles. |
| Authored transforms | `.enc-panel` owns `rotate: var(--enc-panel-rotation)`. `.enc-sfx` owns `rotate: var(--enc-sfx-rotation)` and `.enc-note` owns `rotate: var(--enc-note-rotation)` so angled sound effects and sticky notes compose cleanly with `data-enc-effect` (`translate`). `.enc-art--layer` owns the single `transform-origin: var(--enc-art-origin)` and `rotate(var(--enc-art-rotation)) skew(var(--enc-art-skew-x), var(--enc-art-skew-y)) scale(calc(var(--enc-art-scale) * var(--enc-art-scale-x)), calc(var(--enc-art-scale) * var(--enc-art-scale-y)))` composition. New transform channels must explicitly extend the contract instead of replacing that composition. |
| Masks, stacking, motion and compositing | Shaped panels consume `clip-path: var(--enc-panel-shape)`, retaining one source for mask and frame. `z-index` writes are guarded so `.enc-panel` and `.enc-band` cannot establish accidental stacking contexts that trap breakouts. Overflow writes are limited to the opt-in `.enc-panel--clip` padding-edge clip, the current reader, stage trim clip (`overflow: clip` on `.enc-page` / `.enc-spread`), art frame, `.enc-effect` overlay (`overflow: hidden`), decorative balloon shape, `.enc-zoom-callout` (`overflow: visible`) and screen-reader helper owners. `.enc-layout--freeform` owns `position` only so freeform stages retain trim clipping while bands stay `overflow: visible` by default. M4 effects compose through separate non-colliding channels: `.enc-effect` and its registered atmospheric modifiers (`--rain`, `--snow`, `--motes`, `--sunbeams`, `--mist`, `--vignette`, `--halftone`, `--lightning`, `--speed-lines`, `--focus-lines`) own overlay opacity/blending/masks/animation; `[data-enc-effect]` owns reveal/impact opacity, `translate`, `scale`, `filter`, `mask-*`, `transition` and `animation`; `[data-enc-parallax]` owns `translate: var(--_enc-parallax-x, 0) var(--_enc-parallax-y, 0)` and `will-change: translate`; and `@keyframes enc-effect-*`/`enc-atmosphere-*` stops may animate only those non-colliding channels (never `transform` or `rotate`). Unregistered classes (such as `.enc-panel` or `.enc-art--layer`) remain blocked from unowned `z-index`, opacity, filter, mask, motion or transform writes. |
| Reader print fallback | Only the enhanced stage selector inside `@media print` may reset its reader-written transform to `none`. Print releases the root scrollport and uses container-relative zoom for one- and two-width stages. Screen rules and mixed print/screen queries do not receive that exception. |

For example, this fails even though its namespace and specificity are valid:

```css
.enc-art--breakout {
  width: 50%; /* Sizing belongs to the art primitive/mode, not its layer band. */
}
```

Put authored sizing on the appropriate primitive input instead. Do not move the declaration into another selector merely to evade the contract; choose the responsibility first. A genuinely new framework modifier requires a contract entry, positive and negative policy fixtures, and an updated design decision alongside the normal specimen acceptance workflow. A contract permits properties, not an arbitrary number of declarations.

The rule parses selectors, checks each comma-separated and positive `:is()` / `:where()` alternative, and finds the actual target after combinators. Classes inside `:not()` / `:has()`, ancestor classes and pseudo-element carriers cannot lend a transform owner to the target. Compound targets must satisfy every participating modifier. Vendor-prefixed guarded properties are checked under their standard name; shorthands such as `all` cannot bypass the composition guard. Keyframe writes receive the same guarded-property checks. Generated lint-disable comments cannot suppress failures.

Parallax's `will-change: translate` is gated by the runtime `data-enc-parallax-active` attribute. The controller toggles it with host intersection, stage visibility, tab visibility and motion preference, and removes it during teardown. Reduced-motion CSS also resets `will-change` to `auto`. This state supplies a rendering hint without replacing authored transforms.

This is a static architectural boundary, not a complete cascade or browser model. Untyped base declarations, conditional styling through ancestor selectors, token values and inheritance resets still need review. It does not establish that a new effect is safe, inspect TypeScript's style mutations or prove runtime stacking, geometry and teardown. Existing unit/browser fixtures retain those responsibilities. No public effect API is implied by an ownership entry.

Bootstrap is a structural precedent rather than an ownership validator: its [component guidance](https://getbootstrap.com/docs/5.3/customize/components/) uses bases, modifiers and local variables, while its [Stylelint configuration](https://github.com/twbs/bootstrap/blob/main/.stylelintrc.json) and [shared configuration](https://github.com/twbs/stylelint-config-twbs-bootstrap/blob/main/index.js) apply coding conventions and selector limits. Those published configurations do not define a component-to-property ownership table. Our custom rule adds the explicit boundaries needed by authored geometry and reader composition.

The [host fixture](fixtures/host.html) exercises browser light/dark preferences, hostile element defaults, grid and flex shells and nested themes. `_host.scss` clears prose background fills before theme and surface paint. Other protective defaults live on the component that consumes them. Class-based host overrides remain possible. The [ownership tests](tests/tooling/stylelint.test.mjs) reject theme declarations of inherited geometry. Rise and shake use additive animation composition. Pop and flash use finite animations so hover retains its transition timing. Hovered speech uses layer 3001 above the resting lettering band and replaces the resting SVG shadow.

## Page format ownership

The seven `.enc-format--comic/graphic-novel/manga/a4/square/landscape/webtoon` presets own only `--enc-page-ratio`. Their Sass map preserves explicit CSS ratios (2:3, 3:4, 5:8, 210:297, 1:1, 3:2 and 1:3). They do not set height, width, overflow, typography, surfaces or page types. Ownership-policy fixtures reject those unrelated writes for every format, and the independent packed consumer checks all seven selectors in compiled CSS and both Sass import paths.

Unlike local panel/grid inputs, a preferred page ratio intentionally inherits from a book or chapter. A stage's own format or inline `--enc-page-ratio` overrides it; `auto` opts out. `--enc-page-height` remains an optional authored dimension and wins over the preferred ratio. Without either constraint, a page sizes from flow. Format does not change one-width pages into two-width spreads. The [format fixture](fixtures/formats.html) proves those combinations at three reader scales.

## Trim, safe area and bleed ownership

`.enc-book` defaults `--enc-page-margin: 0px` and `--enc-page-bleed: 0px`, outside `themeTokens` so themes, surfaces and format modifiers cannot silently rewrite stage margins or bleed. `.enc-page` and `.enc-spread` consume `padding: var(--enc-page-margin, 0)` and `overflow: clip`. Grid tracks and flow children stay inside the safe area, while stage-relative absolute positioning (`enc-panel--absolute`, `enc-art--layer`, direct stage lettering, `data-enc-ref` anchors and hoisted breakouts) keeps the padding-box trim origin `(0, 0)` and crosses the safe-area boundary unclipped. Painting past the trim edge into `--enc-page-bleed` is clipped in digital views without creating a scroll container or leaking reader scroll width. `.enc-layout--freeform` owns `position: relative` only, so freeform stages preserve trim clipping while freeform bands remain `overflow: visible`. Ownership tests reject `overflow: hidden`/`visible`/`auto` on stages, `overflow: clip` on panels, and margin/bleed writes on themes, surfaces or formats. The [trim fixture](fixtures/trim.html) proves these contracts across uniform/asymmetric margins, flow, freeform stages, chapter overrides and true spreads; physical print profiles remain separate.

Optional `--enc-page-margin-inner` and `--enc-page-margin-outer` mirror spine versus fore-edge horizontal margins when paired in `spread` mode (`data-enc-spread-side="left" | "right"`, respecting `ltr` and `rtl` book direction) and apply `--enc-page-margin-outer` on both outer edges of a true 2× `.enc-spread`, reverting to `--enc-page-margin` in single-column `continuous` and `page` modes. Per-axis inner gutters (`--enc-gutter-inline` and `--enc-gutter-block`, defaulting to `var(--enc-gutter)`) space both CSS Grid tracks and anisotropic planar `--enc-cuts` normals. Selective panel edge-bleed modifiers (`.enc-panel--bleed`, `--bleed-inline`, `--bleed-block`, `--bleed-top/right/bottom/left`) extend outer panel edges across the stage margin/bleed to the trim edge while preserving inner `--enc-gutter` spacing (single-length `--enc-page-margin` works statically; multi-value `--enc-page-margin` shorthands resolve per edge through reader-computed `--_enc-stage-pad-*`). Curved shaped panels support `circle()`, `ellipse()` and `inset(... round ...)` alongside `polygon()` on `.enc-panel--shaped`, plus `.enc-panel--shape-circle`, `--shape-ellipse` and `--shape-rounded` (`--enc-panel-radius`, locally defaulted to `24px`) with matched SVG `.enc-panel-frame` arcs and breakout hoisting.

## Balloon shape, contour and appearance ownership

Balloon shape modifiers (`enc-balloon--shape-oval`, `--shape-rounded-rectangle`, `--shape-capsule`, `--shape-cloud`, `--shape-burst`, `--shape-angular`) own only `--enc-balloon-shape`. They do not own type, padding, dimensions, position or layer band. Voice and explicit shape compose through separate rules. `--enc-balloon-shape` (`auto`), `--enc-balloon-fit` (`auto`), `--enc-balloon-radius` (24px), `--enc-balloon-dash` (`none`), `--enc-balloon-width` (`auto`), `--enc-balloon-max-width` (`none`), `--enc-balloon-height` (`auto`), `--enc-balloon-aspect` (`auto`) and `--enc-balloon-vertical-align` (`normal`) reset on each balloon; `--enc-balloon-shadow` (`none`), `--enc-balloon-fill-opacity` (`1`) and `--enc-balloon-align` (`center`) may inherit from `.enc-book` or themes. Multi-line `oval`, `cloud` and `burst` balloons automatically shape live HTML text along their contours using Pretext-bounded `enc-balloon-rail` float polygons (`data-enc-contoured`; set `--enc-balloon-fit: box` to opt out, or `contour` to opt in). `--enc-balloon-shadow` casts SVG `filter: drop-shadow(...)` on `.enc-balloon-shape` (or CSS `box-shadow` when opted out via `--enc-balloon-shape: none`); `--enc-balloon-fill-opacity` drives SVG `fill-opacity` without fading strokes or text. See [the shape and contour studies](apps/docs/labs/lettering/index.html#shapes).

## Exceptions

The current print fallback needs three declaration-level `!important` exceptions in `_reader.scss`: width, height and transform must override dimensions and scaling written inline by the reader. Each declaration has a `stylelint-disable-next-line declaration-no-important` comment with its own reason. Screen styling receives no exception.

Prefer a next-line exception over disabling a block. Any wider exception requires a concrete explanation in review. Do not loosen the global configuration to make one unsupported selector pass.

## Commands and CI

```sh
npm run lint:styles          # source rules, fresh package build, generated CSS rules
npm run lint:styles:source   # fast source-only feedback
npm run lint:styles:fix      # supported source autofixes; semantic violations still need edits
npm run lint:styles:built    # check the existing generated CSS; does not rebuild
npm run test:styles          # positive and negative configuration regression checks
npm run lint                # JavaScript/TypeScript plus the complete style checks
npm run check               # existing CI checks, including lint and configuration tests
```

CI already runs npm run check, so both passes and the configuration regression tests are required there. Stylelint commands fail on warnings as well as errors. Source lint includes CSS font-face declarations as well as Sass. Library CSS remains unminified so the public namespace is not polluted by minifier-generated color-scheme variables; consuming apps may minify their own output. The configuration does not enforce arbitrary component declaration counts, automatic CSS size budgets, story-specific styling, or subjective judgments about whether a class does too much.

## Optional measurement text body

`.enc-balloon > .enc-balloon-text` owns a semantic, natural-height text block: inherited type, ordinary wrapping, zero margin and a locally reset `--enc-balloon-text-width` (100%). Its two-class specificity protects it from host paragraph defaults while remaining inside the compiled ceiling. Shape modifiers cannot write this text-width token or take over text layout. Applications may explicitly set the text width from the public geometry result; measurement itself writes no CSS or DOM.

The optional `enceinte/lettering` entry shares the same fractional box/shape helper as SVG decoration. Measurements stay in authored design coordinates at every reader scale. A constrained text body uses the conservative interior rectangle and native scroll extents. Ordinary balloon diagnostics check live text ranges against the box and can estimate widths along the contour. Scrolling text and unsupported typography retain native diagnostics. The reader statically bundles Pretext for automatic sizing. The optional measurement API is a separate `enceinte/lettering` entry that can be dynamically imported on demand (sharing the bundled Pretext chunk rather than loading a second copy), and the docs fitting-study stylesheet loads on demand.
