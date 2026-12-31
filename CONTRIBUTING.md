# Contributing to Enceinte

Read [AGENTS.md](AGENTS.md) for package boundaries, authoring conventions and required checks. Use Node 24+ and npm 11+, run `npm ci`, then `npm run dev`. The [specimen book](SPECIMEN-BOOK.md) explains how to start with an authoring question and promote a proven example.

For a bug report, include a minimal HTML/CSS example, reader options, browser and viewport, expected behavior and what actually happened. For feedback on the preview, tell us what you tried to make, where the first example stopped helping and which words or controls were confusing. Please share only materials you have permission to redistribute.

For a code change, include a regression test, run `npm run check` and update the relevant documentation. For visual, composition or reader changes, install browsers with `npx playwright install chromium firefox webkit` and run `npm run test:browser`. Inspect visual differences before changing any baseline. Documentation-only edits need review of claims, commands and links.

First-party framework code, documentation and examples use [MITNC-1.0](LICENSE) (`SPDX-License-Identifier: LicenseRef-MITNC-1.0`). Bundled third-party fonts (SIL OFL 1.1) and Pretext (MIT + upstream notices) retain their own licenses. Only submit materials you have permission to contribute under `MITNC-1.0`. See the [release checklist](README.md#release-and-hosting) for maintainer tasks.
