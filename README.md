<p align="center">
  <img src=".github/brand/enceinte-banner.png" alt="Enceinte" width="800">
</p>

[![License: MITNC-1.0](https://img.shields.io/badge/License-MITNC--1.0-red.svg)](LICENSE)

Enceinte is an HTML-native framework for digital comics and illustrated reading. This repository contains the publishable `enceinte` package, a living specimen book opening with an origin comic, six source-visible development labs and framework test fixtures.

The original [technical design](tech-design.md) is preserved. The prototype is the evolving **0.1.0 package**, developed through a working [specimen book](SPECIMEN-BOOK.md) in HTML and Sass.

## Project guidance

Start with [AGENTS.md](AGENTS.md) for contributor instructions and architecture rules. [PRODUCT.md](PRODUCT.md) describes what we are building and for whom. [DESIGN.md](DESIGN.md) records composition, visual and interaction guidance, with temporary scaffold styling distinguished from confirmed decisions. [SPECIMEN-BOOK.md](SPECIMEN-BOOK.md) describes the six development labs. [SCSS-ARCHITECTURE.md](SCSS-ARCHITECTURE.md) explains Sass conventions and lint enforcement; [tech-design.md](tech-design.md) contains the detailed technical model and prototype gates.

## Get running

Use Node 24+ and npm 11+ (the pinned development line is in `.nvmrc`).

```sh
npm ci
npm run dev
```

Open http://localhost:5173 for the specimen book (the opening origin comic and six source-visible labs). The dev command first builds the local package. For active framework edits, run `npm run dev:lib` in a separate terminal; it watches and rebuilds the library's JavaScript and CSS. Declaration updates require `npm run build:lib`.

The [Lettering Lab treatments study](apps/docs/labs/lettering/index.html#appearance) at http://localhost:5173/labs/lettering/#appearance investigates shadows, bubble sizing, alignment and transparency over the origin artwork; its interactive workbench stays app-owned alongside the graduated public contour-wrap and balloon appearance tokens in [#contour-tokens](apps/docs/labs/lettering/index.html#contour-tokens), while Ink defaults stay flat and opaque.

The [balloon shape comparison](apps/docs/labs/lettering/index.html#shapes) at http://localhost:5173/labs/lettering/#shapes uses public oval, rounded-rectangle, capsule, cloud, burst and angular presets. Voice and shape change independently. SVG geometry lives in the package, while the comparison controls remain app-owned.

The [lettering fit workbench](apps/docs/labs/lettering/index.html#fitting) at http://localhost:5173/labs/lettering/#fitting compares Pretext rich-inline measurements with native HTML and offers explicit width estimates at the chosen type size. Unsupported CSS font settings and disagreements retain DOM diagnostics.

For a shared naming reference, open the [document, comic and reader anatomy study](apps/docs/labs/reader/index.html#anatomy) at http://localhost:5173/labs/reader/#anatomy. It labels a live composition and maps its names to current Sass responsibilities. The [layout strategies comparison](apps/docs/labs/layout/index.html#composition) at http://localhost:5173/labs/layout/#composition shows rows, spanning grids and freeform diagonal polygons using the same panel model, while the [planar cuts study](apps/docs/labs/layout/index.html#cuts) slices shared diagonal gutters, T-junctions and bent seams directly from `--enc-cuts`, and the [first bounce study](apps/docs/labs/motion/index.html#bank-shot) demonstrates diagonal gutter impact with generic geometry.

## Products and boundaries

```text
packages/enceinte/    Publishable package: src, tests, CSS/ESM/types/Sass exports
apps/docs/            Static docs site: origin comic, specimen book and six source-visible labs
fixtures/             Generic framework prototype fixtures
tests/integration/    Framework behavior and specimen integration
tests/tooling/        Stylelint, API coverage and docs consistency checks
tests/visual/         Composition regression tests and committed baselines
scripts/              Build helpers and packed-artifact verification
.github/workflows/    CI, package preparation and GitHub Pages deployment
```

`apps/docs` depends on `enceinte: 0.1.0` through public exports. npm workspaces resolve the matching version locally. The monorepo root and `apps/docs` are private so only `packages/enceinte` can be packed or published to npm.

## Working examples

The six labs are the public learning surface. Examples keep their working composition, initial HTML/CSS and brief explanation together:

- [Compose a page](apps/docs/labs/layout/index.html#recipes).
- [Place a balloon, with an optional short stem](apps/docs/labs/lettering/index.html#balloons).
- [Choose a stem direction or connect paragraphs into a double balloon](apps/docs/labs/lettering/index.html#groups).
- [Add a looping video panel](apps/docs/labs/motion/index.html#video).
- [Combine reflowing prose and fixed comic stages](apps/docs/labs/reader/index.html#anatomy).

The [package README](packages/enceinte/README.md) contains minimal installation and usage. There are no separate user guides or preset gallery; legacy URLs lead to Layout Lab. Contributor architecture and milestone evidence remain in the documents linked above. Compound multi-panel merged frames and production print export remain outside the current implemented scope.

## Checks and builds

```sh
npm run lint:styles           # Sass conventions, fresh library build, selector and ownership checks
npm run lint:styles:fix       # supported Sass source autofixes
npm run check                 # lint, types, unit tests, all builds, isolated tarball consumer
npx playwright install chromium firefox webkit
npm run test:browser          # builds docs, runs browser and visual tests
npm run test:visual:update    # deliberately refresh visual baselines; inspect changes
npm run dev                   # build library and serve the specimen book on port 5173
npm run build                 # build library and specimen book into apps/docs/dist
npm run preview               # serve apps/docs/dist on port 4173
npm run test:package          # standalone packed consumer verification
npm run pack:lib              # quick local tarball
npm run version:lib -- 0.1.0  # sync package, docs consumer and lockfile
npm run release:verify        # tested archive and SHA-256 in dist/release
npm run benchmark             # Chromium, 100 and 500 stages, fixed and auto balloons, median of 3 trials with environment report
```

Stylelint enforces shared Sass conventions and framework-only `enc-` namespaces. A second pass checks generated framework selectors for ID usage, ancestor chains and specificity after Sass compilation. Its custom ownership rule also checks modifier responsibilities, local token declarations, theme/surface boundaries and guarded transform/mask/compositing writes. Both passes run through the existing CI check. See [SCSS-ARCHITECTURE.md](SCSS-ARCHITECTURE.md) for contracts, scope, exceptions and commands. JavaScript and TypeScript continue to use ESLint.

The packed check creates a temporary directory outside the repository, installs the tarball and its own build tools, resolves ESM and declarations, compiles both Sass import styles, verifies CSS exports and public API documentation coverage against the packed README and compiled CSS, then builds a Vite consumer with separate standalone pages for all 34 complete disclosed `.enc-reader` examples (paired CSS/Sass disclosures compiled and docs sample assets bundled). It checks that app content and private sources are excluded. It requires registry access for the temporary tools and removes its files afterward.

Playwright checks 1000px, 600px and 400px compositions, scaled scroll footprints, nonduplicated HTML lettering, mobile layout, docs navigation, independent roots and exact teardown. Visual tests compare the Layout Lab grid and the isolated breakout fixture at those three scales using a bundled, licensed test-only font. Behavioral tests run on Chromium and Firefox; pixel baselines are Chromium-only so visual changes need single-engine snapshot review, and WebKit runs host-theme, lettering typography/group and focused reader/navigation/bookmark/inspector tests. CI installs browser dependencies and uploads failure traces.

## Capability workflow

For each new capability: specimen or composition question → live HTML/Sass study → reusable feature → isolated fixture → documented preset and validated design decision. See [the specimen workflow](SPECIMEN-BOOK.md). Keep story-specific assets and application styling outside Enceinte.

## Release and hosting

The 0.1.0 preview uses the author name `moyerdestroyer`. Check `npm whoami`, name availability and publishing rights on the public registry before first release. An E404 does not reserve a name. The specimen book and labs live at https://moyerdestroyer.github.io/enceinte/. See [contributing](CONTRIBUTING.md) and the [changelog](CHANGELOG.md).

Run `npm run version:lib -- X.Y.Z` with the chosen version, review the lockfile, update release notes and specimen footers, and run CI. The manual “Prepare Enceinte package” workflow runs the tests on that revision, packs once, installs the archive in isolation, and uploads those same bytes and their checksum. It never publishes. For a local candidate run `npm run check`, `npm run test:browser` and `npm run release:verify`. From the downloaded artifact directory, verify and inspect the archive. Only the maintainer should run the final publish command after approval.

```sh
sha256sum -c enceinte-0.1.0.tgz.sha256
tar -tzf enceinte-0.1.0.tgz
npm publish ./enceinte-0.1.0.tgz --access public
```

The “Deploy docs to GitHub Pages” workflow (`.github/workflows/deploy-docs.yml`) runs `npm run build:docs`, writes `.nojekyll` and deploys `apps/docs/dist` (the opening origin comic and six labs) to GitHub Pages on pushes to `main` or manual dispatch. Relative asset paths (`base: './'`) support both subpath hosting (`https://<user>.github.io/enceinte/`) and custom domains. Enable **GitHub Actions** as the Pages build source in repository settings before first deployment.

## Intellectual property

Font files retain their own [SIL OFL 1.1 notices and provenance](packages/enceinte/fonts/README.md), and the bundled Pretext engine retains its MIT and upstream notices under `dist/licenses/pretext` ([third-party notes](packages/enceinte/third-party/README.md)). Package artifacts include them; app builds preserve both under `dist/licenses/fonts` and `dist/licenses/pretext` using `fontNotices()` and `letteringNotices()` from the public `enceinte/vite` entry. All first-party framework code, documentation prose, specimen labs, fixtures and the opening origin comic artwork ([origin asset records](apps/docs/assets/origin/README.md), [layout](apps/docs/assets/layout/README.md) and [motion](apps/docs/assets/motion/README.md) calibration assets) are licensed under [MITNC-1.0](LICENSE) (`SPDX-License-Identifier: LicenseRef-MITNC-1.0`).
