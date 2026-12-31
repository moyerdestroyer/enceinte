---
version: 1
slug: "labs-reader-anatomy-index-html"
primary_target: "labs/reader/index.html#anatomy"
related_targets: []
---

# Document, comic and reader anatomy

Scope: one annotated study within Reader Lab, extending the specimen book. Mode: Read. Authors use the live document to agree on names and CSS responsibility before API changes.

## Direction contract

THESIS: Label real HTML at its ownership boundaries and connect those names to current Sass modules.

OWN-WORLD: Inherit the documentation's light slate surface, blue links, system type and native controls. The actual mixed-format book uses Ink, with Paper prose and fixed comic lettering.

STORY: Follow reader → book → prose/page → panel → lettering. Change the width and enhancement to see which geometry scales. Choose a responsibility to highlight; all source text and reference material remain available.

FIRST VIEWPORT: Existing header, compact title and explanation, Reader Lab link and controls lead straight into a labeled mixed-format study with an unscaled ownership key beside it. On mobile the key follows the study; prose reflows and comic geometry scales uniformly.

FORM: Code-led extension; seed: none (pinned). User confirmed “live annotated lab page” explaining which SCSS names belong to document, comic and reader. Signature interaction: focus outlines identify ownership without changing content or transforms. No new visual identity, comp, raster assets or motion.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

Preserve the six-lab structure. Current names are evidence, not new renaming decisions. Explicitly distinguish the publication from the existing enc-document correspondence primitive. Document module ownership and inheritance in SCSS-ARCHITECTURE.md; retain existing DESIGN.md tokens.

## Finish record

2026-12-01: independent finish review disposition **ship**, with no material UI findings, based on full-page desktop (1440×900 viewport) and mobile (390×844 viewport) captures and source review. Mobile annotations scale with the authored comic; the following unscaled ownership key preserves their meaning. Native select change behavior is verified by browser tests; the capture helper's click-only select probe does not exercise that interaction. The inherited header/controls put the mobile study below the first viewport, accepted by the reviewer for this Read-mode extension.

`npm run check` passed, including the packed consumer; all 44 browser tests passed. DESIGN.md records the validated study while preserving existing tokens. SCSS-ARCHITECTURE.md owns the module/naming rationale; SPECIMEN-BOOK.md and README.md link to the new study. No shipping rasters were added. Pre-existing design sidecar drift was reported and left unchanged.
