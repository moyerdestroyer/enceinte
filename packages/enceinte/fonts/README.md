# Ink font assets

These fonts retain their own SIL Open Font License 1.1 notices. The Enceinte MITNC-1.0 license does not replace them. The upstream fonts were compressed to WOFF2 with fontTools, without glyph, metric or subsetting changes. Source URLs, retrieval date, original source hashes, distributed-file SHA-256 hashes and byte counts are recorded in manifest.json; filenames are normalized.

| Family | Author / source | Shipped faces | Role |
| --- | --- | --- | --- |
| DeevadHand | David Revoy, derived from Patrick Hand by Patrick Wagesreiter; https://www.peppercarrot.com/en/fonts/ | Regular, bold, italic | Comic and provisional display lettering |
| Alegreya | The Alegreya Project / Huerta Tipográfica; Google Fonts distribution | Variable roman and italic, 400–900 | Literary prose, headings, epigraphs and notes |
| Kalam | Indian Type Foundry; Google Fonts distribution | Regular | Personal handwriting |
| IBM Plex Mono | IBM Corp.; Google Fonts distribution | Regular | Technical and electronic text |
| IBM Plex Sans | IBM Corp.; official IBM Plex distribution | Regular, bold | In-story digital screens (e-mail, texting, social posts) |

DeevadHand remains provisional. The upstream copyright note describes an early font; inspect actual punctuation, glyph coverage, italics and weight behavior for a publication. Komika Text and Komika Axis are not included pending an authoritative redistribution/license review and specimen comparison. Display defaults to DeevadHand bold without claiming to be Komika Axis.

The default compiled stylesheet includes the font-face declarations with package-local URLs. Sass consumers can load enceinte/fonts.css alongside their customized CSS. Traditional sites must copy the complete dist directory, including fonts, preserving relative paths. The build keeps font bytes outside CSS instead of embedding large data URLs.

Vite consumers can use `fontNotices()` from `enceinte/vite` to copy the complete notices and provenance into `licenses/fonts/` in their built site. The helper excludes font binaries, which Vite handles through the stylesheet's asset URLs.
