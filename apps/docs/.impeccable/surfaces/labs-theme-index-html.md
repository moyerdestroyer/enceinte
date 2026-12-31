---
version: 1
slug: "labs-theme-index-html"
primary_target: "labs/theme/index.html"
related_targets: ["labs/editorial/index.html","labs/lettering/index.html"]
---

# Ink theme and mixed-format specimens

Scope: authored framework styling and the Theme, Editorial and Lettering labs. Modes: Read for the surrounding docs; Experience/Read for actual authored specimens. This is a code-first implementation of the user's pinned design, not a new UI concept round. The surrounding docs interface keeps its existing visual system.

## Direction contract

THESIS: The user defines Enceinte as "an illustrated novel that can become a comic at any moment" and "one visual vocabulary but multiple storytelling formats". Ink replaces the former authored defaults, while storytelling format and surface remain independent.

OWN-WORLD: User-pinned Obsidian #111110 environment, Charcoal #1D1C1A canvas, Graphite #2C2A27, Stone #494640, Ash #A8A49C, Ivory #EAE5DB, Paper #F5F0E6, Parchment #E6D7B5, Ink #181715, and optional Antique Gold #C5A36C. Locally bundled DeevadHand, Alegreya, Kalam and IBM Plex Mono serve the comic, literary, personal and technical roles. Display is provisionally DeevadHand bold. No default texture, gradient, aging or grunge.

STORY: A 19px reflowing literary opening can be followed by a fixed-width comic page and independent Paper/Parchment documents in the same book. Users compare Ink/Noir, surfaces and Novel/Editorial conventions independently. Reader UI remains a system font and is not authored artwork.

FIRST VIEWPORT: Inherited documentation header, lab title, plain explanation, lab links and native controls precede each live specimen. Editorial prose remains genuinely 19px at mobile widths. Comic pages preserve their 1000px design stage and uniform reader scaling.

FORM: seed: none (pinned). The user's detailed "Enceinte — Ink" proposal pins both identity and experience: "A contemporary, print-inspired visual system combining traditional comic lettering, literary typography, warm paper tones, and a dark reading environment" and "There shouldn't be an obligatory visual transition between them." Their exact palette, roles and initial sizes are the visual reference; no separate quality-bar card or UI comp exists. Use the existing code-first workflow, without intermediary mockups. Image generation is reserved for actual assets when useful; none are needed for these type specimens.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

Scope limits: Komika fonts are not bundled pending authoritative redistribution review and rendered comparison. Only Ink and Noir are implemented artistic themes; Print, Pulp, Manga, Gothic, Claire and Signal remain named future directions. Decorative thought/shout/electronic SVG outlines are trusted preset geometry, not general balloon tails or a custom path engine. CSS-only fallback remains readable. Generated SVG contains no copied story text. The package and app artifacts must retain all shipped font notices and hashes.
