# Enceinte 0.1.0 release audit

## Follow-up on the local preview

The four original blocking issues have fixes in the working tree. The original findings and archive digest below describe the earlier candidate. Publication still needs clean-revision CI, registry ownership and public link verification.

| Area | What changed | Evidence |
| --- | --- | --- |
| Themes and host pages | Book geometry survives nested themes. Plain host rules for articles, sections and paragraphs no longer override the tested layout and type defaults. Host light/dark adaptation is opt-in. | [Theme Lab](apps/docs/labs/theme/index.html#host-colors) and [host tests](tests/integration/host-themes.spec.ts) |
| Navigation | Measured viewport positions, clamped jumps, zoom, root and window scrolling, short prose, focus retention, invalid targets and nested stops are covered. Excessive spread gaps collapse until space is available. | [Transition tests](tests/integration/reader-transitions.spec.ts) and [Reader Lab](apps/docs/labs/reader/index.html#modes) |
| Motion and lettering | Stage intersection drives stage reveals. Re-entry and motion changes preserve visibility. Rise and shake compose with parallax. Teardown restores reader-imposed mute. Hidden compound geometry waits until display. | [Transition tests](tests/integration/reader-transitions.spec.ts) |
| Documentation and package | Removed unsupported editor and PDF claims. Added continuous spreads, corrected the bookmark and tail guidance, and covered all 234 public names in compiled CSS with lab or README mentions. The package check enforces token presence and strict target examples. | [Package check](scripts/verify-package.mjs) and [lab tests](tests/integration/reader-inspector.spec.ts) |
| Organization | Split cut syntax from the solver, balloon connection validation from drawing and correspondence from prose typography. The Sass split retained byte-identical compiled CSS. | [Cut syntax](packages/enceinte/src/geometry/cut-syntax.ts), [connections](packages/enceinte/src/lettering/connections.ts) and [document partials](packages/enceinte/src/scss/documents/) |

**Remaining limits.** The CSS-only bleed fallback needs an explicit edge length for asymmetric shorthand. The [tested recipe](apps/docs/labs/layout/index.html#band-settings) supplies it. Host class selectors, inline styles and important declarations can override the package. The token check covers spelling and presence, not the accuracy of every description. Search indexes lab examples only. Broader performance profiling and private comic stylesheet organization remain follow-up work.

Verification passed with 152 unit tests, 26 lint-policy tests and 639 browser tests, up from 483 browser tests. No visual baselines changed.

The updated local archive has SHA-256 `f8970ec069ebf4c07981c21848a0f51c0b8c02ca8f9716f8b8f165e12dd26a0c`. It passed isolated verification and an installed Node 20.20.2 CLI smoke test.

## Original findings before the fixes

**23 December 2026 · Initial recommendation — hold the npm preview.** The package builds, installs and passes the current suite. Four issues warrant fixing before publication. They affect saved reading positions, the visibility of text, keyboard navigation and the accuracy of the npm listing. Settle the authoring decisions below before promising patch compatibility for 0.1.

This review covers the local working tree over `5fa5eb9`, including pending and untracked files. It is a point-in-time audit. Source locations refer to that tree. The changes to reader modules, starter, docs search and tests include untracked files, so a checkout of the base commit cannot reproduce this candidate. No publishing or deployment was performed.

## Fix before publishing

### 1. The reader can report the wrong page or save an unreachable position

[create-reader.ts](packages/enceinte/src/reader/create-reader.ts#L371) lines 371–418 and 544–575, [position.ts](packages/enceinte/src/reader/position.ts), [bookmark contract](packages/enceinte/README.md#reading-order-zoom-and-saved-positions).

The 35% reading line selects a stop. Bookmarks measure from the viewport top. The controller uses `activeOffsetY` for both of those coordinates and for a requested destination. It compares a top offset with a reading-line offset, sometimes records the requested offset after the browser clamps it, and re-emits the old snapshot after zoom. These failures reproduced in all three engines with a 1000 × 600 scrolling reader and two 2000px pages.

| Action in continuous mode | Observed result |
| --- | --- |
| Scroll to 400px, then call `goTo({ pageId: 'a', offsetY: 0.305 })` | The page moves 210px and the method returns false. The equality check also skips the navigation event and hash write. |
| Request 90% of the last page twice, waiting for scrolling to settle between calls | First snapshot settles at 0.712. Second reports 0.9 at exactly the same scroll position of 3448px. Saving now records progress the reader never reached. |
| Scroll to 2600px and call `setZoom(2)` | The viewport shows A. The snapshot still says B at 0.288, although B starts 1424px below the top of the 600px viewport. |
| Switch from continuous to page mode partway down a tall page | The scroller and offset reset to zero. The method promises to preserve location. |

**Fix and prove.** Keep the requested target, visual anchor and measured top offset distinct. Preserve the selected stop and its local position across zoom and mode changes where scrolling permits. Measure the actual result even when scrolling is clamped and produces no event. Derive the return value, event detail and history update from the same transition. Extend [reader-progress.spec.ts](tests/integration/reader-progress.spec.ts) with repeated jumps, mode changes, zoom, root-only resize, window scrolling and mixed prose/spread cases. Assert the bounding box and the saved state together.

### 2. Re-enabling motion can hide live text indefinitely

[Effects binding](packages/enceinte/src/effects/controller.ts#L270), [stage notifications](packages/enceinte/src/effects/controller.ts#L345), [reader layout](packages/enceinte/src/reader/create-reader.ts#L316), [armed styles](packages/enceinte/src/scss/_effects.scss#L174).

On a visible page, give a paragraph `data-enc-effect="fade" data-enc-trigger="stage"`. After initial layout, call `setMotion('reduced')`, then `setMotion('auto')` with no OS reduction. All three engines leave the paragraph armed at opacity 0 until another layout. Rebinding arms everything and observes only enter triggers. Nothing replays the current stage state. The [existing fixture](fixtures/effects.html#L106) uses `data-enc-effect-target="stage"`, which changes the observed element and exercises a different code path.

Layout also passes **all** continuous stages as visible. A replayable enter effect on page B, 1040px below the top of a 600px reader, fired while offscreen and again on `refresh()` without scrolling. This can restart an effect on unrelated resizes.

**Fix and prove.** Track stage presentation transitions independently from layout, let intersection drive enter effects, and reconcile already-visible stages when motion resumes. Specify what stage means in continuous and paired modes. Verify both preference changes, initial offscreen state, real re-entry and repeated refresh. Include a static fallback or warning for stage triggers outside a comic stage.

### 3. A keyboard turn can strand focus outside the reader

[Keyboard handling](packages/enceinte/src/reader/create-reader.ts#L427) and [hidden stops](packages/enceinte/src/scss/_reader.scss#L27).

Focus a button in page A inside a reader with `tabindex="0"`. ArrowRight advances to B and hides the focused button. Focus fell to `body` in all three engines. Further key events no longer reach the scoped handler. The starter's external toolbar has its own focus handling, which does not cover controls within authored content.

**Fix and prove.** When a turn hides the focused subtree, transfer focus to the reader or an appropriate new stop without scrolling. Preserve external toolbar focus, editable fields and surviving controls. Test two consecutive real key presses from an in-page link, plus RTL, spread and prose turns. Keep the handler root-scoped.

### 4. Published documentation promises missing features

- [Package README](packages/enceinte/README.md#learn-in-the-labs) lines 47, 200, 206 and 208 advertise page editing, an experimental PDF study and editor testing. [Reader Lab](apps/docs/labs/reader/index.html#inspector) offers three inspector scenarios and overlays. [Its tests](tests/integration/reader-inspector.spec.ts) cover inspection, homepage search and bookmarks. [WebKit configuration](playwright.config.ts#L12) selects modes, progress and inspector suites. Correct the [root README](README.md#checks-and-builds) too. Describe the basic print stylesheet separately. The technical design excludes a visual editor.
- [Reader Lab](apps/docs/labs/reader/index.html#modes) lines 72, 91–92 and 132 present three modes. The [exported list](packages/enceinte/src/reader/spreads.ts#L3) and changelog include a fourth, `continuous-spread`. Add it to the workbench and example, and show row navigation across prose.
- The [bookmark recipe](packages/enceinte/README.md#reading-order-zoom-and-saved-positions) needs a null guard. Strict NodeNext compilation against the tarball rejects `const { pageId, offsetY } = reader.position; reader.goTo({ pageId, offsetY })` with TS2322. Use `if (pageId !== null) reader.goTo({ pageId, offsetY })` and validate persisted data. On `enc:page-exit`, the departed stop is `event.detail.previous`. The reader already exposes the destination and prose does not emit a comic page exit. Explain browser page exit separately.
- [Technical design](tech-design.md#balloon-tiers) line 606 gives a 26px tail base. [Sass](packages/enceinte/src/scss/_lettering.scss#L17) and both JS paths in [decorate.ts](packages/enceinte/src/lettering/decorate.ts#L817) use 15px. Identify 26px as the lab example. Label the dated WebKit exclusion at line 1010 as historical.

**Release check.** Compile the actual published recipes in the isolated consumer and test that the lab mode choices match `readerModes`. Keep the inspector experimental. Adding an editor or production print pipeline would expand the release scope unnecessarily.

## Decisions that become expensive after release

These are recommended boundaries for the preview. The observed cases below reproduced across Chromium, Firefox and WebKit unless marked as source review.

| Priority | Finding and evidence | Suggested contract and regression |
| --- | --- | --- |
| High | **Themes reset geometry.** [Ink defaults](packages/enceinte/src/scss/themes/_ink.scss#L19) and [Noir](packages/enceinte/src/scss/themes/_noir.scss) install design width, gutters, border and radius wherever the theme class appears. An 800px book with 42px gutters and 9px borders containing a Noir split page rendered 12px gutters and 3px borders. Its enhanced width was 800px and its static width 1000px. | Put book geometry defaults on the book. Keep theme roles separate. Decide explicitly whether frame thickness belongs to the theme. Update the [ownership contract](SCSS-ARCHITECTURE.md#property-ownership-enforcement) and fixtures to protect the decision. Compare nested Ink and Noir with and without JS. |
| High | **Accepted markup can create a blank turn.** [Sequence construction](packages/enceinte/src/reader/create-reader.ts#L172) admits a page inside standalone prose. Turning from the prose to that page hides its ancestor. The active page has zero height and no visible text. | Require standalone stops to be disjoint, validate before DOM mutation and explain the allowed nesting. Continue supporting prose inside a fixed page. Test rejection and unchanged source DOM. |
| High | **Navigation targets are underspecified.** [Types](packages/enceinte/src/reader/create-reader.ts#L49) accept both `{}` and conflicting ID/index input under strict TypeScript. [Resolution](packages/enceinte/src/reader/navigation.ts#L22) prefers ID. A stop index includes prose, a stage index excludes it, and a pair consumes two stops but one turn. | Decide whether to require exactly one locator in the target type. Keep the number overload stage-based. Document index precedence if retained, ID requirements for portable bookmarks and whether progress counts stops or turns. Include negative type tests and an ID-less prose case. |
| High | **Public CSS has no single coverage check.** Source review found 234 distinct `--enc-*` names in compiled CSS. 79 had no exact occurrence in the six lab HTML files or package README combined. Examples include `--enc-effect-duration`, `--enc-email-leading` and `--enc-message-received-ink`. This measures discoverability, not 79 missing features. | Classify names as supported, experimental or private before the compatibility promise applies. Record owner, inheritance/reset, units and defaults alongside the existing labs. Diff compiled names against that inventory during release verification. Include JS-only inputs. |
| Medium | **Effects compete for translation.** [Rise, shake and parallax](packages/enceinte/src/scss/_effects.scss#L178) all write `translate`. A manual rise with a computed 48px parallax Y produced only 18px while armed. Shake keyframes also replace the channel. | Define whether combinations add or temporarily replace motion. Use one composition owner with separate inputs if additive. Otherwise document the supported wrapper pattern and test it. Check the actual computed transform during playback. |
| Medium | **Asymmetric bleed fails in the static fallback.** With `--enc-page-margin: 20px 40px`, a left-bleed panel starts at 40px without enhancement and 0px with it. [The fallback calculation](packages/enceinte/src/scss/_composition.scss#L97) substitutes a multi-value shorthand into single-length arithmetic. | Provide per-edge inputs or document the single-value restriction for CSS-only bleed. Exercise all four edges with two- and four-value padding, including before initialization and after destroy. |
| Medium | **Spread gaps can erase the composition.** A 500px gap in a 400px reader gives scale 0 and two invisible pages at fit-width. [Layout](packages/enceinte/src/reader/layout.ts#L129) subtracts the full gap before calculating scale. | Define behavior when the fixed gap consumes the viewport. Prefer a readable scrollable fallback or a bounded effective gap. Test both directions and a narrow embedded reader. |
| Medium | **Valid hidden lettering produces public warnings.** [Compound validation](packages/enceinte/src/lettering/decorate.ts#L733) requires a non-null `offsetParent`. Two connected sibling balloons on hidden page B emit `invalid-balloon-connection` on startup, fuse on B, then warn again on A. | Separate structural checks from geometry checks. Defer layout-dependent validation for hidden stages. Test A → B → A with a valid pair and an invalid reference. |
| Medium | **Video teardown leaves host state changed.** An initially unmuted visible `video[data-enc-play="visible"]` stayed muted after destroy. [The media controller](packages/enceinte/src/media/controller.ts#L46) writes the live property. HTML comparisons cannot detect this. | Decide which media properties the reader owns. Restore a reader-imposed mute when safe, keep manual media untouched and avoid restarting playback automatically. Test live properties as well as markup. |

The [search index](apps/docs/reference.ts#L9) currently takes the first regex match, including the incomplete term `--enc-zoom-`, and points `data-enc-effect` to Editorial. Use validated terms mapped to teaching sections. Keep example search distinct from the complete API inventory. The token count above uses unique matches of `--enc-[\w-]+` and checks whole names, including names in examples and comments.

## Code organization and performance

The independent workspaces, public exports, compiled selector checks and packed consumer are worth keeping. The highest maintenance risk is shared mutable state across phases of measurement and rendering.

1. [Lettering decoration](packages/enceinte/src/lettering/decorate.ts) has 1,006 lines. One draw pass discovers every balloon, measures it, groups connections, builds outlines, issues warnings and cleans up generated nodes. Start with the hidden-stage regression. Separate group validation and rendering from auto-sizing and contour measurement. Retain one teardown owner for observers and generated DOM.
2. [Reader orchestration](packages/enceinte/src/reader/create-reader.ts) has 603 lines even after extracting mounting, layout, history, navigation and viewport measurements. Move transition calculation into one testable unit shared by scroll, jump, resize, mode and zoom. Avoid introducing a second navigation state.
3. [Cut geometry](packages/enceinte/src/geometry/cuts.ts) has 988 lines. Its CSS length and grammar parsing, polygon operations and planar solver have distinct tests they can support. Split at those boundaries when next modifying the solver. Keep the public grammar and existing fixtures intact.
4. [Prose Sass](packages/enceinte/src/scss/_prose.scss) mixes typography and four document families. Extract messages, notes, email and posts into focused partials while preserving cascade order and testing shared paragraph rules. Keep the 646–945 line comic stylesheets app-owned. Split host chrome from scene rules locally as those apps change. Their size alone does not justify delaying npm.
5. [Layout Lab](apps/docs/labs/layout/index.html) has 1,137 lines. Keep HTML authoring and source visibility. Verify each disclosed copy against its live section. [Package verification](scripts/verify-package.mjs) builds eight selected examples and checks asset presence. It cannot catch every stale copy, interactive option or README claim.

One local [Chromium benchmark](scripts/benchmark.mjs) run measured 25.7ms initialization for 100 pages and 106.5ms for 500. At 500 pages, three mode changes took 92.9ms combined and three zoom changes took 53.3ms. These are synthetic timings on this machine. The fixture uses plain balloons. Add shaped or connected lettering and measure a single page turn, settled frames and hidden-stage work before optimizing or promising performance. No new performance threshold is implied.

## Verification and release sequence

| Check | Result |
| --- | --- |
| `npm run check` on Node 24.15.0 | Passed lint, type checks, 152 unit tests, 26 Stylelint policy tests, builds and independent install |
| `npm run test:browser` | 483 passed across Chromium, Firefox and focused WebKit. Chromium visual baselines unchanged |
| `npm run release:verify` and archive checksum | Passed. Local candidate at `dist/release/enceinte-0.1.0.tgz` |
| `node scripts/verify-package.mjs` on Node 20.20.2 | Passed. Exact minimum Node 20.19 and Node 22.12 were left to the CI matrix |
| Installed CLI | Passed tarball installation and `npx --offline enceinte-start my-comic` in a separate temporary project |
| Local link review | Checked static local href, src, poster and HTML fragment targets across 16 built site pages. No missing targets found. External hosting and registry access rights remain unverified |

The audited archive SHA-256 was `4caa26a4f1cbd6fc1deef4237a1a04195b3376a7845168cf024aea71d1df9d51`. Treat it as evidence of this run. Rebuild after fixes.

1. Add the failing cases to the relevant browser suites, resolve the four publication concerns and record the authoring decisions in the owning docs. Preserve the distinction between reader behavior, app controls and experiments.
2. Verify a clean checkout includes the new modules, bin, labs and tests. Run the [candidate checks](README.md#release-and-hosting) again on that revision. Keep the installed starter smoke test alongside direct script execution.
3. Confirm npm ownership, public source and lab URLs, release metadata and the intended repository visibility. Keep comic assets and rights separate. The planned hosting split, future themes, contour-aware width estimation and production print export can proceed independently of this preview.

## Reproduce the four reader observations

After `npm run build:lib` and installing the Playwright browsers, run this block from the repository root. It loads the built package locally and prints observations. It does not change source files or snapshots. On the audited build, all three engines reported `jump [0.2, false, 610]`, `zoom ['b', 1424]`, `motion ['armed', '0']` and `focus ['b', 'BODY']`.

```sh
node --input-type=module <<'JS'
import { chromium, firefox, webkit } from '@playwright/test';
import { basename } from 'node:path';

for (const engine of [chromium, firefox, webkit]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({ reducedMotion: 'no-preference' });
    await page.route('http://audit.test/**', route => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/') return route.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><link rel="stylesheet" href="/enceinte.css"><body style="margin:0">',
      });
      return route.fulfill({ path: 'packages/enceinte/dist/' + basename(path) });
    });
    await page.goto('http://audit.test/');
    console.log(engine.name(), await page.evaluate(async () => {
      const { createReader } = await import('/enceinte.js');
      const results = {};
      const settle = async () => {
        for (let i = 0; i < 5; i++) await new Promise(requestAnimationFrame);
      };
      const stage = (id, html = '') =>
        '<section class="enc-page" style="--enc-page-height:2000px" id="' +
        id + '">' + html + '</section>';
      let reader, root;
      async function mount(a = '', b = '', mode = 'continuous') {
        reader?.destroy();
        document.body.innerHTML =
          '<main class="enc-reader" tabindex="0" style="width:1000px;height:600px">' +
          '<article class="enc-book">' + stage('a', a) + stage('b', b) + '</article></main>';
        root = document.querySelector('main');
        reader = createReader(root, { mode });
        await settle();
      }
      await mount();
      root.scrollTop = 400;
      await settle();
      results.jump = [reader.position.offsetY,
        reader.goTo({ pageId: 'a', offsetY: 0.305 }), root.scrollTop];
      await settle();
      root.scrollTop = 2600;
      await settle();
      reader.setZoom(2);
      await settle();
      results.zoom = [reader.position.pageId, document.getElementById('b').getBoundingClientRect().top];

      await mount('<p id="fx" data-enc-effect="fade" data-enc-trigger="stage">Hello</p>');
      reader.setMotion('reduced');
      await settle();
      reader.setMotion('auto');
      await settle();
      const fx = document.getElementById('fx');
      results.motion = [fx.dataset.encEffectState, getComputedStyle(fx).opacity];

      await mount('<button>Inside</button>', '', 'page');
      root.querySelector('button').focus();
      document.activeElement.dispatchEvent(new KeyboardEvent('keydown',
        { key: 'ArrowRight', bubbles: true, cancelable: true }));
      await settle();
      results.focus = [reader.position.pageId, document.activeElement.tagName];
      reader.destroy();
      return results;
    }));
  } finally {
    await browser.close();
  }
}
JS
```
