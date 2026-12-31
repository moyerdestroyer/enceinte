import { expect, test } from '@playwright/test';
import type { Reader } from 'enceinte';

const fixture = 'http://127.0.0.1:4175/pages.html';

for (const width of [1000, 600, 400]) {
  test(`page types, stage metadata and cover prose stacking hold at ${width}px`, async ({ page }) => {
    await page.goto(fixture);
    const result = await page.evaluate(async (available) => {
      const entry = '/reader.ts';
      const { createReader } = await import(entry);
      const root = document.querySelector<HTMLElement>('#pages-reader')!;
      root.style.width = `${available}px`;
      const warnings: string[] = [];
      root.addEventListener('enc:composition-warning', (event) => {
        warnings.push((event as CustomEvent<{ reason: string }>).detail.reason);
      });
      const reader: Reader = createReader(root);
      const stages = reader.stages.map(({ id, kind, type, placement, number, index, element }) => {
        const rect = element.getBoundingClientRect();
        return {
          id, kind, type, placement, number, index,
          displayWidth: rect.width,
          displayHeight: rect.height,
          footprint: element.parentElement!.getBoundingClientRect().height,
        };
      });
      const title = document.querySelector<HTMLElement>('#cover-title')!;
      title.scrollIntoView({ block: 'center' });
      const box = title.getBoundingClientRect();
      const topNode = document.elementFromPoint(box.left + 8, box.top + box.height / 2);
      return {
        warnings,
        stages,
        titleOnTop: Boolean(topNode && (topNode === title || title.contains(topNode))),
      };
    }, width);

    const pageScale = width / 1000;
    const spreadScale = width / 2000;
    expect(result.warnings).toEqual([]);
    expect(result.titleOnTop).toBe(true);
    expect(result.stages.map(({ id, kind, type, placement, number, index }) => ({
      id, kind, type, placement, number, index,
    }))).toEqual([
      { id: 'cover', kind: 'page', type: 'cover', placement: 'standalone', number: null, index: 0 },
      { id: 'credits', kind: 'page', type: 'credits', placement: 'left', number: null, index: 1 },
      { id: 'blank-01', kind: 'page', type: 'blank', placement: 'auto', number: null, index: 2 },
      { id: 'divider-01', kind: 'page', type: 'divider', placement: 'right', number: null, index: 3 },
      { id: 'page-01', kind: 'page', type: 'ordinary', placement: 'auto', number: '1', index: 4 },
      { id: 'spread-02', kind: 'spread', type: 'ordinary', placement: 'standalone', number: '2-3', index: 5 },
    ]);

    // Panel-less blank, cover, credits and divider stages all keep 1000x1500 trim under comic ratio.
    for (const stage of result.stages.slice(0, 5)) {
      expect(stage.displayWidth, stage.id!).toBeCloseTo(1000 * pageScale, 1);
      expect(stage.displayHeight, stage.id!).toBeCloseTo(1500 * pageScale, 1);
      expect(Math.abs(stage.footprint - stage.displayHeight), stage.id!).toBeLessThanOrEqual(0.51);
    }
    const spread = result.stages[5]!;
    expect(spread.displayWidth).toBeCloseTo(2000 * spreadScale, 1);
    expect(spread.displayHeight).toBeCloseTo((4000 / 3) * spreadScale, 1);
  });
}

test('invalid types, spread placements and unbounded blank stages emit deduplicated diagnostics and recover', async ({ page }) => {
  await page.goto(fixture);
  const original = await page.locator('#pages-reader').evaluate((element) => element.outerHTML);

  const report = await page.evaluate(async () => {
    const entry = '/reader.ts';
    const { createReader } = await import(entry);
    const root = document.querySelector<HTMLElement>('#diagnostics-reader')!;
    const events: { id: string; reason: string }[] = [];
    root.addEventListener('enc:composition-warning', (event) => {
      const detail = (event as CustomEvent<{ element: HTMLElement; reason: string }>).detail;
      events.push({ id: detail.element.id, reason: detail.reason });
    });
    const reader: Reader = createReader(root);
    const initialCount = events.length;
    reader.refresh();
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const afterRefreshCount = events.length;

    // Give the unbounded blank stage an explicit height, then remove it again to prove re-reporting.
    const blank = document.querySelector<HTMLElement>('#diag-unbounded')!;
    blank.style.setProperty('--enc-page-height', '400px');
    reader.refresh();
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const fixedFootprint = blank.parentElement!.offsetHeight;

    blank.style.removeProperty('--enc-page-height');
    reader.refresh();
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const afterUnboundAgain = events.filter((item) => item.id === 'diag-unbounded').length;

    return {
      events,
      initialCount,
      afterRefreshCount,
      fixedFootprint,
      afterUnboundAgain,
      stages: reader.stages.map(({ id, type, placement }) => ({ id, type, placement })),
    };
  });

  expect(report.initialCount).toBe(3);
  expect(report.afterRefreshCount).toBe(3);
  expect(report.events.slice(0, 3)).toEqual([
    { id: 'diag-splash', reason: 'invalid-page-type' },
    { id: 'diag-spread', reason: 'invalid-placement' },
    { id: 'diag-unbounded', reason: 'unbounded-stage' },
  ]);
  expect(report.stages).toEqual([
    { id: 'diag-splash', type: 'ordinary', placement: 'auto' },
    { id: 'diag-unbounded', type: 'blank', placement: 'auto' },
    { id: 'diag-spread', type: 'ordinary', placement: 'standalone' },
  ]);
  expect(report.fixedFootprint).toBe(400);
  expect(report.afterUnboundAgain).toBe(2);

  // Exact teardown check on the clean sequence reader.
  await page.evaluate(async () => {
    const entry = '/reader.ts';
    const { createReader } = await import(entry);
    const reader = createReader(document.querySelector('#pages-reader'));
    reader.destroy();
  });
  expect(await page.locator('#pages-reader').evaluate((element) => element.outerHTML)).toBe(original);
});

test('Layout Lab links to the page types study and scales cleanly on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/labs/layout/');
  await page.getByRole('link', { name: 'Page types', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Page types & stage roles', exact: true })).toBeVisible();
  await expect(page.locator('#pages-study-reader[data-enc-enhanced]')).toHaveCount(1);
  await expect(page.locator('#pages-study-reader .enc-stage-slot')).toHaveCount(6);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
});
