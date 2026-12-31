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

<!-- impeccable:design-map -->
Name: Enceinte — Ink authored system
Colors: primary: ivory #EAE5DB; neutral: obsidian #111110; primary: ink #181715; primary: antique-gold #C5A36C; neutral: charcoal #1D1C1A; neutral: graphite #2C2A27; neutral: stone #494640 (+3 more in the sidecar)
Fonts: DeevadHand (display, sfx, dialogue, whisper, shout, caption, annotation); Alegreya (prose, composition-prose, chapter, section, footnote); Kalam (handwritten); IBM Plex Mono (technical); IBM Plex Sans (sans)
Spacing: gutter 12px, page-gap 24px, prose-padding 24px, composition-prose-padding 48px, novel-indent 1.5em, editorial-paragraph-gap 1em
Radius: panel 0px, balloon 48% 52% 49% 51% / 47% 48% 52% 53%
North Star: "An illustrated novel that can become a comic at any moment"
Rules:
- The Independent Axes Rule. A theme supplies artistic roles, a surface supplies its local background/text relationship, and a format supplies storytelling conventions.
- The Two Text Scales Rule. Standalone prose reflows at viewport width; fixed-page prose and comic lettering retain their authored proportions under one page scale.
Don't:
- Don't treat Literary as an artistic theme or require a visual transition between formats.
- Don't recolor the docs interface or bake story-specific palettes into Ink tokens.
- Don't add default textures, gradients, grunge or a compulsory story accent.
- Don't advertise custom arbitrary SVG path masks, compound multi-panel merged frames or production print export unless their prototype gates pass.
- Don't bundle unreviewed fonts or assets, invent comic narrative, or promote display-font placeholders into final comic art direction.
Do:
- Do combine prose, comic pages and documents within one vocabulary when the story calls for it.
- Do keep theme, surface, format and reader presentation independent.
- Do preserve fixed composition geometry and genuinely reflow standalone prose.
- Do use selectable semantic HTML text and reversible reader enhancements (`destroy()`).
- (+1 more)
Map: PRODUCT.md
Map: AGENTS.md
Map: tech-design.md
Map: SCSS-ARCHITECTURE.md
Map: SPECIMEN-BOOK.md
Map: packages/enceinte/src/scss/themes/_ink.scss
Map: packages/enceinte/src/scss/themes/_noir.scss
Map: packages/enceinte/src/scss/_surfaces.scss
Full: .impeccable/design-full.md (read a section when you need its detail)

## Speech balloon placement

Authored lettering should read effortlessly without fighting the artwork:

- **Prefer short stems.** Default `--enc-balloon-tail-length` is `32px`; keep most stems between `24px` and `40px`. Long stems stretching across a panel pull the eye off the beat.
- **Aim at the space in front of the speaker’s mouth, never onto their lips or face.** Keep balloons nested inside their owning `.enc-panel` by default (use `.enc-balloon--breakout` on a `.enc-balloon` or `.enc-balloon-group` when a clipped or rotated panel would crop it). Use compass angles (`data-enc-tail="155deg"`) or panel-local coordinates (`data-enc-tail="66,24"`, which resolve inside the enclosing panel or `data-enc-owner` panel without repeating its ID) paired with `--enc-balloon-tail-length` so the tip stops cleanly in the air ~20–40px short of the face.
- **Keep each balloon on its speaker’s side.** Avoid crossing stems over another character, a focal prop, or the panel midline.
- **Honor visual reading order (top-to-bottom, then reading direction).** In LTR, the first line must sit clearly higher (or earlier left-to-right) than the reply; in RTL, higher or further right. When the trailing-side speaker opens (right in LTR, left in RTL), place their balloon higher in the panel and stagger the leading-side reply noticeably lower. Keep DOM order matched to visual reading order.
- **Place balloons in negative space.** Favor upper walls, sky, windows and quiet corners; leave breathing room around heads, hair, hands and focal action.
- **Group consecutive beats from one speaker.** Use `.enc-balloon-group` (or `data-enc-connect`) for two-beat dialogue from the same character so it stacks top-to-bottom with one continuous outline and one stem rather than two competing stems.
- **Avoid tangents and accidental overlaps.** Leave a small margin inside panel borders unless intentionally cropped, and keep unconnected balloons clearly separated.

## Experimental Reader Lab controls

The page inspector uses the existing system-font lab controls outside the authored page. Optional panel bounds mark the panel boxes. Lettering bounds trace the actual balloon and tail with the public outline and dash tokens, preserving the path and wrapping. Captions keep rectangular guides. The [Lettering Lab fit guide](apps/docs/labs/lettering/index.html#fitting) separately shows the conservative rectangle for a constrained text block. See the [inspector checks](tests/integration/reader-inspector.spec.ts). The generated starter and inspector sample use a CSS sunrise as an example only. Host controls announce changes and remain separate from the authored Ink palette.
