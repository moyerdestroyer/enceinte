# Bundled measurement engine

`@chenglou/pretext` **1.0.0** is pinned in the monorepo's development dependencies and bundled into the optional `enceinte/lettering` ESM entry. Consumers do not install a separate runtime package. The ordinary `enceinte` reader entry does not import this engine.

Origin: https://github.com/chenglou/pretext. The npm package declares MIT licensing and includes a full LICENSE with its own copyright plus Chromium, WebKit, ICU/ICU4X and Unicode notices. We retain that complete file rather than reducing it to the top-level MIT notice. No upstream source or notice text is modified.

The package build copies the installed LICENSE to `dist/licenses/pretext/LICENSE` and records the pinned version, source and license SHA-256 in `provenance.json`. The public `enceinte/licenses/pretext/*` export allows deployments to retain those files. The docs build copies them into its deployed `licenses/pretext/` directory, and the independent packed-consumer check verifies the version and hash. Keep the full notices alongside distributions of the optional module.

Scope: canvas-backed preparation and cached line-width prediction behind Enceinte's measurement adapter. Native HTML remains the rendering and validation reference. Mixed typography, unsupported settings, native overflow and disagreements retain DOM diagnostics without width suggestions. This is not an adoption of a text renderer, editor, shaping engine or automatic font shrinking.
