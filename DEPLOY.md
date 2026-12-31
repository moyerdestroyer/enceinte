# Enceinte Release & GitHub Pages Deployment Plan

> **Status:** Repository split complete. `enceinte` contains only the publishable framework (`packages/enceinte`), the living specimen book and six labs (`apps/docs`), and generic framework fixtures/tests. External comic projects live in their own separate repository.

## Surfaces

| Surface | Host | Contents | Licensing |
| --- | --- | --- | --- |
| **Package** | npm (`enceinte`) | `packages/enceinte` (ESM, types, CSS, Sass, bundled SIL OFL fonts, Pretext notices, CLI starter, Vite helpers) | `MITNC-1.0` code; SIL OFL 1.1 fonts; Pretext MIT/upstream notices |
| **Specimen Book & Labs** | GitHub Pages | `apps/docs` (opening origin comic + Layout, Lettering, Editorial, Motion, Theme and Reader labs) | `MITNC-1.0` (`LicenseRef-MITNC-1.0`) |

---

## Completed Pre-Release Steps

- [x] **Decoupled external comic projects:** Moved all unofficial comic workspaces out of `apps/`, leaving only `apps/docs` in this repository.
- [x] **Self-contained docs navigation:** Removed outgoing comic links from [apps/docs/index.html](apps/docs/index.html) and all six lab pages (`apps/docs/labs/*/index.html`).
- [x] **Self-contained docs media:** Kept `apps/docs/assets` (~2.5 MB) directly in `apps/docs` for zero-CDN GitHub Pages hosting and deterministic Playwright visual tests.
- [x] **License notices verified:** `fontNotices()` and `letteringNotices()` emit `dist/licenses/fonts` and `dist/licenses/pretext` cleanly in `apps/docs/dist`.
- [x] **GitHub Pages workflow added:** [.github/workflows/deploy-docs.yml](.github/workflows/deploy-docs.yml) runs `npm run build:docs`, adds `.nojekyll`, and deploys `apps/docs/dist` on `main` pushes and `workflow_dispatch`.

---

## Remaining Launch Checklist

1. **Public git history check (before flipping repository visibility to public):**
   - If publishing from a fresh public repository or squashed initial history, verify `git log` and tracked files contain only framework, fixture and `apps/docs` files so earlier commits from private comic workspaces are not exposed.
2. **Enable GitHub Pages:**
   - In GitHub **Settings → Pages → Build and deployment**, set **Source** to **GitHub Actions**.
   - Trigger **Deploy docs to GitHub Pages** (or push to `main`) and verify the live URL (e.g., `https://moyerdestroyer.github.io/enceinte/`).
3. **Point package README to live hosted labs:**
   - Once the Pages URL is live, update the `## Learn in the labs` links in [packages/enceinte/README.md](packages/enceinte/README.md) (and `homepage` in [packages/enceinte/package.json](packages/enceinte/package.json) if desired) to the live GitHub Pages URLs.
4. **Publish `enceinte` 0.1.0 to npm:**
   - Verify `npm whoami` and registry name availability.
   - Follow [README.md#release-and-hosting](README.md#release-and-hosting): run `npm run check`, `npm run test:browser`, and `npm run release:verify` (or the manual **Prepare Enceinte package** GitHub Action), verify the `.tgz.sha256` checksum and `tar -tzf` contents, and run `npm publish ./enceinte-0.1.0.tgz --access public`.
