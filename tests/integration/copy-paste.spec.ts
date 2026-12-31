import { fileURLToPath } from 'node:url';
import * as sass from 'sass';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { STANDALONE_EXAMPLES, compileExample } from '../../scripts/specimen-examples.ts';

interface CodeBlock {
  lang: string | null;
  text: string;
}

interface ParityCase {
  name: string;
  lab: string;
  summary: string;
  occurrence?: number;
  extraSummaries?: string[];
  extraCssSelector?: string;
  liveRoot: string;
  copiedRoot?: string;
  itemSelector: string;
}

const assetFiles: Record<string, string> = {
  'crop-chart.svg': 'apps/docs/assets/layout/crop-chart.svg',
  'panel-loop.webm': 'apps/docs/assets/motion/panel-loop.webm',
  'loop-poster.png': 'apps/docs/assets/motion/loop-poster.png',
};

const rootPath = fileURLToPath(new URL('../../', import.meta.url));

async function mountIsolated(page: Page, html: string, css: string) {
  await page.goto('http://127.0.0.1:4175/copied.html');
  if (css.trim()) await page.addStyleTag({ content: css });
  await page.evaluate(async (markup) => {
    document.body.insertAdjacentHTML('beforeend', markup);
    await document.fonts.ready;
    (window as Window & typeof globalThis & { mount: () => unknown }).mount();
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  }, html);
  await expect(page.locator('[data-enc-enhanced]').first()).toBeAttached();
}

async function getBlocks(page: Page, summaries: string[], occurrence = 0): Promise<CodeBlock[]> {
  return page.evaluate(({ names, occ }) => {
    const out: { lang: string | null; text: string }[] = [];
    for (const name of names) {
      const details = [...document.querySelectorAll('details')]
        .filter((el) => el.querySelector(':scope > summary')?.textContent?.trim() === name);
      const target = details[name === names[0] ? occ : 0];
      if (!target) throw new Error(`Missing disclosure: ${name}`);
      for (const code of target.querySelectorAll('pre > code')) {
        out.push({ lang: code.getAttribute('data-lang'), text: code.textContent ?? '' });
      }
    }
    return out;
  }, { names: summaries, occ: occurrence });
}

function extractExample(blocks: CodeBlock[], extraCss = ''): { html: string; css: string } {
  const htmlParts: string[] = [];
  const cssParts: string[] = [extraCss];
  for (const block of blocks) {
    if (block.lang === 'ts') continue;
    if (block.text.trimStart().startsWith('<')) htmlParts.push(block.text);
    else cssParts.push(block.lang === 'scss'
      ? sass.compileString(block.text, { loadPaths: [rootPath + 'node_modules'] }).css
      : block.text);
  }
  return { html: htmlParts.join('\n'), css: cssParts.filter(Boolean).join('\n') };
}

async function measureStages(page: Page, rootSelector: string, itemSelector: string) {
  return page.evaluate(({ rootSel, itemSel }) => {
    const root = document.querySelector<HTMLElement>(rootSel);
    if (!root) throw new Error(`Root not found: ${rootSel}`);
    const stages = root.matches('.enc-page, .enc-spread')
      ? [root]
      : [...root.querySelectorAll<HTMLElement>('.enc-page, .enc-spread')];
    return stages.map((stage) => {
      const pageRect = stage.getBoundingClientRect();
      const scale = pageRect.width / stage.offsetWidth || 1;
      const items = [...stage.querySelectorAll<HTMLElement>(itemSel)]
        .filter((el) => el.closest('.enc-page, .enc-spread') === stage)
        .map((el) => {
          const rect = el.getBoundingClientRect();
          const style = getComputedStyle(el);
          return {
            tag: el.classList.contains('enc-panel') ? 'panel'
              : el.classList.contains('enc-caption') ? 'caption'
              : el.classList.contains('enc-balloon') ? 'balloon' : 'other',
            x: (rect.left - pageRect.left) / scale,
            y: (rect.top - pageRect.top) / scale,
            w: rect.width / scale,
            h: rect.height / scale,
            fontSize: style.fontSize,
            lineHeight: style.lineHeight,
            clipPath: el.classList.contains('enc-panel') ? style.clipPath : 'none',
            paths: [...el.querySelectorAll('svg path')].map((p) => p.getAttribute('d') ?? '').join('|'),
          };
        });
      return { w: stage.offsetWidth, h: stage.offsetHeight, items };
    });
  }, { rootSel: rootSelector, itemSel: itemSelector });
}

function compareMetrics(live: Awaited<ReturnType<typeof measureStages>>, copied: Awaited<ReturnType<typeof measureStages>>) {
  const problems: string[] = [];
  if (live.length !== copied.length) {
    return [`stage count: live=${live.length} copied=${copied.length}`];
  }
  live.forEach((liveStage, s) => {
    const copiedStage = copied[s]!;
    if (liveStage.w !== copiedStage.w || liveStage.h !== copiedStage.h) {
      problems.push(`stage ${s} size: live=${liveStage.w}x${liveStage.h} copied=${copiedStage.w}x${copiedStage.h}`);
    }
    if (liveStage.items.length !== copiedStage.items.length) {
      problems.push(`stage ${s} item count: live=${liveStage.items.length} copied=${copiedStage.items.length}`);
      return;
    }
    liveStage.items.forEach((item, i) => {
      const actual = copiedStage.items[i]!;
      for (const key of ['x', 'y', 'w', 'h'] as const) {
        if (Math.abs(item[key] - actual[key]) > 0.5) {
          problems.push(`stage ${s} ${item.tag}[${i}] ${key}: live=${item[key].toFixed(2)} copied=${actual[key].toFixed(2)}`);
        }
      }
      for (const key of ['fontSize', 'lineHeight', 'clipPath', 'paths'] as const) {
        if (item[key] !== actual[key]) {
          problems.push(`stage ${s} ${item.tag}[${i}] ${key}: live=${item[key]} copied=${actual[key]}`);
        }
      }
    });
  });
  return problems;
}

test.beforeEach(async ({ page }) => {
  for (const [name, relative] of Object.entries(assetFiles)) {
    await page.route(`**/${name}`, (route) => route.fulfill({ path: rootPath + relative }));
  }
  await page.route('**/image-*.webp', (route) => route.fulfill({ path: rootPath + assetFiles['crop-chart.svg']! }));
});

const parityCases: ParityCase[] = [
  {
    name: 'balloon basics with stem and without',
    lab: 'lettering', summary: 'View balloon basics HTML',
    liveRoot: '[data-balloon-basics]',
    itemSelector: '.enc-panel, .enc-balloon, .enc-caption',
  },
  {
    name: 'directional stems and paragraph group',
    lab: 'lettering', summary: 'View double balloon HTML',
    liveRoot: '[data-balloon-groups]',
    itemSelector: '.enc-panel, .enc-balloon, .enc-balloon-group, .enc-balloon-group > p',
  },
  {
    name: 'four-panel grid markup with embedded style block',
    lab: 'layout', summary: 'View grid markup',
    liveRoot: '.enc-reader[data-recipe-grid]',
    itemSelector: '.enc-panel, .sample-label, .enc-balloon',
  },
  {
    name: 'freeform geometry and breakout study',
    lab: 'layout', summary: 'View geometry study HTML',
    liveRoot: '.enc-reader:has(#geometry-study)',
    itemSelector: '.enc-panel, .enc-caption, .enc-balloon',
  },
  {
    name: 'artwork transform workbench initial state',
    lab: 'layout', summary: 'View artwork workbench HTML',
    liveRoot: '#art-workbench-page', copiedRoot: '.enc-page',
    itemSelector: '.enc-panel, .enc-caption, .enc-balloon, .enc-art',
  },
  {
    name: 'inherited trim margins and local opt-out',
    lab: 'layout', summary: 'View inheritance HTML',
    liveRoot: '.trim-inherit-reader',
    itemSelector: '.enc-panel, .enc-caption',
  },
  {
    name: 'preferred format ratios across seven formats',
    lab: 'layout', summary: 'View ratio HTML',
    liveRoot: '.format-comparison',
    itemSelector: '.enc-art',
  },
  {
    name: 'two-row composition plate',
    lab: 'layout', summary: 'View rows HTML',
    liveRoot: '[data-composition-reader]:has(#comparison-rows)',
    itemSelector: '.enc-panel, .enc-caption',
  },
  {
    name: 'spanning grid composition plate',
    lab: 'layout', summary: 'View grid HTML',
    liveRoot: '[data-composition-reader]:has(#comparison-grid)',
    itemSelector: '.enc-panel, .enc-caption',
  },
  {
    name: 'shared diagonal composition plate',
    lab: 'layout', summary: 'View diagonal HTML',
    liveRoot: '[data-composition-reader]:has(#comparison-diagonal)',
    itemSelector: '.enc-panel, .enc-caption',
  },
  {
    name: 'curved shapes and asymmetric bleed',
    lab: 'layout', summary: 'View curved shapes & bleed HTML',
    liveRoot: '.enc-reader[aria-label="Curved shapes, per-axis gutters and edge-bleed specimen"]',
    itemSelector: '.enc-panel, .enc-caption',
  },
  {
    name: 'planar cuts with disclosed companion CSS',
    lab: 'layout', summary: 'View planar cuts HTML', extraSummaries: ['View planar cuts Sass'],
    liveRoot: '[data-cuts-reader]',
    itemSelector: '.enc-panel, .enc-caption, .enc-balloon',
  },
];

for (const example of parityCases) {
  test(`copied ${example.name} matches the live study without docs styles`, async ({ page }) => {
    await page.goto(`/labs/${example.lab}/`);
    await page.evaluate(() => document.fonts.ready);
    const summaries = [example.summary, ...(example.extraSummaries ?? [])];
    const blocks = await getBlocks(page, summaries, example.occurrence ?? 0);
    let extraCss = '';
    if (example.extraCssSelector) {
      extraCss = await page.locator(`${example.extraCssSelector} pre code`).allTextContents().then((parts) => parts.join('\n'));
    }
    const { html, css } = extractExample(blocks, extraCss);
    expect(html).not.toContain('…');
    expect(html).not.toMatch(/>[.]{3}</);
    const liveMetrics = await measureStages(page, example.liveRoot, example.itemSelector);
    expect(liveMetrics.length).toBeGreaterThan(0);

    await mountIsolated(page, html, css);
    const copiedMetrics = await measureStages(page, example.copiedRoot ?? '.enc-reader', example.itemSelector);
    expect(compareMetrics(liveMetrics, copiedMetrics)).toEqual([]);
    for (const img of await page.locator('.enc-reader img').all()) {
      expect(await img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
    }
  });
}

test('copied sequence book exposes all page types, spread and working page turns in isolation', async ({ page }) => {
  await page.goto('/labs/layout/');
  const blocks = await getBlocks(page, ['View sequence HTML']);
  const { html, css } = extractExample(blocks);
  await mountIsolated(page, html, css);
  const state = await page.evaluate(() => {
    const readers = (window as Window & typeof globalThis & { mountedReaders: Array<{ next: () => boolean; position: { pageId: string | null }; stages: unknown[] }> }).mountedReaders;
    const reader = readers[0]!;
    const turns = [reader.position.pageId];
    for (let i = 0; i < 8; i++) if (reader.next()) turns.push(reader.position.pageId);
    return {
      stageCount: document.querySelectorAll('.enc-page, .enc-spread').length,
      comicStages: reader.stages.length,
      turns,
      widths: [...document.querySelectorAll<HTMLElement>('.enc-page')].map((el) => el.offsetWidth),
    };
  });
  expect(state.stageCount).toBe(6);
  expect(state.comicStages).toBe(6);
  expect(state.widths.every((w) => w === 1000)).toBe(true);
  expect(state.turns[0]).toBe('cover');
  expect(state.turns).toContain('blank-01');
  expect(state.turns).toContain('spread-02');
});

test('copied trim workbench clips bleed art at trim and keeps safe panels inside margin', async ({ page }) => {
  await page.goto('/labs/layout/');
  const blocks = await getBlocks(page, ['View trim workbench HTML']);
  const { html, css } = extractExample(blocks);
  await mountIsolated(page, html, css);
  const boxes = await page.evaluate(() => {
    const pageEl = document.querySelector<HTMLElement>('.enc-page')!;
    const img = document.querySelector<HTMLElement>('.enc-art--layer')!;
    const pageRect = pageEl.getBoundingClientRect();
    const imgRect = img.getBoundingClientRect();
    const scale = pageRect.width / pageEl.offsetWidth;
    return {
      overflow: getComputedStyle(pageEl).overflow,
      pageW: pageEl.offsetWidth, pageH: pageEl.offsetHeight,
      imgLeft: (imgRect.left - pageRect.left) / scale,
      imgWidth: imgRect.width / scale,
    };
  });
  expect(boxes.overflow).toBe('clip');
  expect(boxes.pageW).toBe(1000);
  expect(boxes.pageH).toBe(1200);
  expect(boxes.imgLeft).toBeCloseTo(-24, 0);
  expect(boxes.imgWidth).toBeCloseTo(1000 + 48, 0);
});

test('complete HTML disclosures contain no unresolved ellipsis placeholders and label Sass blocks with data-lang', async ({ page }) => {
  for (const lab of ['layout', 'lettering', 'editorial', 'motion', 'theme', 'reader']) {
    await page.goto(`/labs/${lab}/`);
    const issues = await page.evaluate(() => {
      const found: string[] = [];
      for (const details of document.querySelectorAll('details')) {
        const label = details.querySelector(':scope > summary')?.textContent?.trim() ?? '';
        const codes = [...details.querySelectorAll('pre > code')];
        const htmlBlocks = codes.map((c) => c.textContent ?? '').filter((t) => t.trimStart().startsWith('<'));
        if (label.includes('HTML') && htmlBlocks.length === 0) found.push(`${label}: says HTML but has no HTML code block`);
        for (const code of codes) {
          const text = code.textContent ?? '';
          if (text.includes('>…<') || text.includes('>...<') || text.includes('alt="..."')) {
            found.push(`${label}: contains placeholder ellipsis`);
          }
        }
      }
      return found;
    });
    expect(issues, `${lab} disclosures`).toEqual([]);
  }
});

for (const def of STANDALONE_EXAMPLES) {
  test(`isolated mount and teardown of ${def.id} without docs styles or scripts`, async ({ page }) => {
    const { html, css } = compileExample(rootPath, def);
    const pageErrors: string[] = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    await page.goto('http://127.0.0.1:4175/copied.html');
    if (css.trim()) await page.addStyleTag({ content: css });
    await page.evaluate(async (markup) => {
      document.body.insertAdjacentHTML('beforeend', markup);
      await document.fonts.ready;
      (window as Window & typeof globalThis & { mount: () => unknown }).mount();
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    }, html);

    const mounted = await page.evaluate(() => {
      const roots = [...document.querySelectorAll<HTMLElement>('.enc-reader')];
      const visibleBadPanels = [...document.querySelectorAll<HTMLElement>('.enc-panel')]
        .filter((el) => el.getClientRects().length > 0 && (el.offsetWidth === 0 || el.offsetHeight === 0)).length;
      const brokenImages = [...document.querySelectorAll<HTMLImageElement>('.enc-reader img')]
        .filter((img) => !img.complete || img.naturalWidth === 0).length;
      const brokenVideos = [...document.querySelectorAll<HTMLVideoElement>('.enc-reader video')]
        .filter((video) => video.error !== null).length;
      return {
        readerCount: roots.length,
        enhancedCount: roots.filter((root) => root.hasAttribute('data-enc-enhanced')).length,
        stageCount: document.querySelectorAll('.enc-page, .enc-spread').length,
        proseCount: document.querySelectorAll('.enc-prose').length,
        zeroSizeStages: [...document.querySelectorAll<HTMLElement>('.enc-page, .enc-spread, .enc-prose')].filter((el) => el.getClientRects().length > 0 && (el.offsetWidth === 0 || el.offsetHeight === 0)).length,
        slotsBeforeDestroy: document.querySelectorAll('.enc-stage-slot').length,
        visibleBadPanels, brokenImages, brokenVideos,
      };
    });
    expect(mounted.readerCount).toBeGreaterThan(0);
    expect(mounted.enhancedCount).toBe(mounted.readerCount);
    expect(mounted.stageCount + mounted.proseCount).toBeGreaterThan(0);
    expect(mounted.zeroSizeStages).toBe(0);
    expect(mounted.visibleBadPanels).toBe(0);
    expect(mounted.brokenImages).toBe(0);
    expect(mounted.brokenVideos).toBe(0);

    const afterDestroy = await page.evaluate(async () => {
      const win = window as Window & typeof globalThis & {
        mountedReaders: Array<{ destroy: () => void }>;
        mount: () => unknown;
      };
      win.mountedReaders.forEach((reader) => reader.destroy());
      const slotsAfterDestroy = document.querySelectorAll('.enc-stage-slot, .enc-spread-row').length;
      const enhancedAfterDestroy = document.querySelectorAll('[data-enc-enhanced]').length;
      win.mount();
      await new Promise((resolve) => requestAnimationFrame(resolve));
      const remounted = document.querySelectorAll('[data-enc-enhanced]').length;
      return { slotsAfterDestroy, enhancedAfterDestroy, remounted, expectedReaders: win.mountedReaders.length };
    });
    expect(afterDestroy.slotsAfterDestroy).toBe(0);
    expect(afterDestroy.enhancedAfterDestroy).toBe(0);
    expect(afterDestroy.remounted).toBe(afterDestroy.expectedReaders);
    expect(pageErrors).toEqual([]);
  });
}
