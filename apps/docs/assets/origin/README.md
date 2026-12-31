# Enceinte origin fable artwork

These illustrations were created and supplied by `moyerdestroyer` for the documentation homepage's fantasy origin comic. They belong to that fictional docs opening. Generation model and original prompts were not recorded; none are inferred from the filenames.

| Shipping asset | Supplied original | Use |
| --- | --- | --- |
| `the-wall.webp` | `39kA9q-workflow3833v1-0-ZKIHBU9K6.png` (2026-12-01) | Opening storm and wall; Lettering Lab appearance study |
| `the-kick.webp` | `uploaded_media_1796266950417.jpg` (2026-12-02, uploaded into the working session) | Motivation close-up |
| `beyond-the-margins.webp` | `RxAKPq-workflow3833v1-2-ZRT2SEJ0P.png` (2026-12-01) | The climb |
| `the-ledge.webp` | `4yk3Qv-workflow3833v1-0-Z0ASBB4GT.png` (2026-12-03) | Scene 4A: Hands gripping the ledge |
| `the-summit.webp` | `Y8WJ55-workflow3833v1-0-ZDPKYP7Q1.png` (2026-12-03) | Scene 4B: Sitting on the wall |
| `the-gaze.webp` | `QYQwey-workflow3833v1-1-ZYEC8VI1F.png` (2026-12-03) | Scene 4C: Silent reaction before the valley reveal |
| `the-other-side.webp` | `Y8WJDy-workflow3833v1-1-ZMNC9NXLP.png` (2026-12-03) | Scene 5: The Other Side valley centerpiece |
| `the-meadow.webp` | `G0yMkb-workflow3833v1-2-ZVGP1216P.png` (2026-12-03, superseding `y9y6le-workflow3833v1-2-ZXKA5ES17.png`) | Scene 6A: Walking through the wildflowers |
| `the-butterfly.webp` | `BKzeBz-workflow3833v1-0-Z4TYCKIXW.png` (2026-12-03) | Scene 6B: The butterfly landing on her belly |
| `the-butterfly.gif` | `enceinte-butterfly-panel.gif` (2026-12-04) | Scene 6B cinemagraph trial: animated variant of the butterfly panel; the WebP still serves reduced-motion readers |

Each WebP retains the original source dimensions (`1024×1024`, and `1216×704` for `the-butterfly.webp`). Conversion uses ffmpeg/libwebp quality 86, compression level 6, with no content editing. Cropping and lettering are authored in HTML/Sass. Every sidecar records the source/output SHA-256 hashes, supplied origin, conversion and permission. Raw PNG originals (including the unused Scene 4C alternate `4yk3lP-workflow3833v1-2-ZFN9BD0M7.png`) were removed from the repository root on 2026-12-03 once converted.

The GIF is used as supplied (48 frames, ~3.8s loop, 960×556 — the same aspect ratio as the WebP still) with no conversion; its sidecar records the hash and permission. The panel swaps to the still WebP under `prefers-reduced-motion` via a `<picture>` media source, so motion is never forced.

On 2026-12-02 the user updated the second panel's close-up to `uploaded_media_1796266950417.jpg`, superseding earlier `the-kick.webp` (`f_774b19fe-5c72-4e42-af12-b638ad2be259.png`) and `a-world-within.webp` (`1ykdr1-workflow3833v1-2-ZFFBUJQOU.png`) derivatives.

These assets and the origin fable prose are licensed under the repository's [MITNC-1.0 license](../../../../LICENSE) (`SPDX-License-Identifier: LicenseRef-MITNC-1.0`). They belong to the documentation site and are excluded from the `enceinte` npm package tarball. Vite bundles only the ten shipping images (nine WebP stills plus the Scene 6B GIF); the first is fetch-prioritized and all reserve intrinsic dimensions.

The Lettering Lab appearance study reuses `the-wall.webp` on 2026-12-02 to investigate the four appearance questions raised by the opening comic. It adds no raster edits and retains the same source/hash/license records. The controls and experimental styling belong to the docs app.
