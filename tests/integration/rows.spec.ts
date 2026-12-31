import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const arrangements = ['full', '50-50', '25-75', '75-25'] as const;
const heightShares = ['25-75', '50-50', '75-25'] as const;

const measure = (page: Page) => page.locator('#row-study-page').evaluate((stage) => {
  const bounds = stage.getBoundingClientRect();
  const scale = bounds.width / (stage as HTMLElement).offsetWidth;
  return {
    width: (stage as HTMLElement).offsetWidth,
    height: (stage as HTMLElement).offsetHeight,
    renderedWidth: bounds.width,
    rows: [...stage.querySelectorAll<HTMLElement>('.enc-band')].map((row) => {
      const box = row.getBoundingClientRect();
      return {
        top: (box.top - bounds.top) / scale,
        height: box.height / scale,
        widths: [...row.querySelectorAll<HTMLElement>('.enc-panel')]
          .filter((panel) => !panel.hidden)
          .map((panel) => panel.getBoundingClientRect().width / scale),
        heights: [...row.querySelectorAll<HTMLElement>('.enc-panel')]
          .filter((panel) => !panel.hidden)
          .map((panel) => panel.getBoundingClientRect().height / scale),
      };
    }),
  };
});

for (const viewport of [1440, 375]) {
  test(`common image rows preserve all twelve arrangements at ${viewport}px`, async ({ page }) => {
    await page.setViewportSize({ width: viewport, height: 900 });
    await page.goto('/labs/layout/');
    await page.getByRole('link', { name: 'Common rows', exact: true }).click();
    const study = page.locator('[data-row-study]');
    const root = study.locator('[data-row-reader]');
    await expect(root).toHaveAttribute('data-enc-enhanced', '');

    for (const [index, layout] of arrangements.entries()) {
      const secondLayout = arrangements[3 - index]!;
      await study.getByRole('combobox', { name: 'First row arrangement', exact: true }).selectOption(layout);
      await study.getByRole('combobox', { name: 'Second row arrangement', exact: true }).selectOption(secondLayout);
      for (const shares of heightShares) {
        await study.getByRole('combobox', { name: 'Row heights · first / second', exact: true }).selectOption(shares);
        const geometry = await measure(page);
        expect(geometry.width).toBe(1000);
        expect(geometry.height).toBe(1200);
        expect(geometry.renderedWidth).toBeCloseTo(await root.evaluate((element) => element.clientWidth), 0);
        const heights = shares.split('-').map(Number);
        geometry.rows.forEach((row, rowIndex) => {
          const expectedHeight = 1112 * heights[rowIndex]! / 100;
          expect(row.height).toBeCloseTo(expectedHeight, 1);
          row.heights.forEach((height) => expect(height).toBeCloseTo(expectedHeight, 1));
          const split = rowIndex === 0 ? layout : secondLayout;
          const widths = split === 'full' ? [100] : split.split('-').map(Number);
          expect(row.widths).toHaveLength(widths.length);
          row.widths.forEach((width, panelIndex) => {
            expect(width).toBeCloseTo((936 - (widths.length === 2 ? 24 : 0)) * widths[panelIndex]! / 100, 1);
          });
        });
        expect(geometry.rows[0]!.top).toBeCloseTo(32, 1);
        expect(geometry.rows[1]!.top).toBeCloseTo(32 + geometry.rows[0]!.height + 24, 1);
      }
    }
    await expect(root.locator('.enc-stage-slot')).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport);
  });
}

test('row fitting, gutter budgeting and reader lifecycle remain independent', async ({ page }) => {
  await page.goto('/labs/layout/#rows');
  const study = page.locator('[data-row-study]');
  const root = study.locator('[data-row-reader]');
  const before = await measure(page);
  await study.getByRole('combobox', { name: 'Image fitting', exact: true }).selectOption('contain');
  await expect(root.locator('.enc-art').first()).toHaveCSS('object-fit', 'contain');
  expect(await measure(page)).toEqual(before);

  const gutter = study.getByLabel('Gutter · design px', { exact: true });
  for (const [key, gap] of [['Home', 0], ['End', 80]] as const) {
    await gutter.focus();
    await gutter.press(key);
    const geometry = await measure(page);
    expect(geometry.rows[0]!.height).toBeCloseTo((1136 - gap) / 4, 1);
    expect(geometry.rows[1]!.height).toBeCloseTo((1136 - gap) * 3 / 4, 1);
    geometry.rows[1]!.widths.forEach((width) => expect(width).toBeCloseTo((936 - gap) / 2, 1));
    await expect(study.locator('[data-row-output]')).toContainText(`Gutter: ${gap} design px`);
  }

  await study.getByRole('combobox', { name: 'First row arrangement', exact: true }).selectOption('25-75');
  await expect(root.locator('.enc-panel:visible')).toHaveCount(4);
  await expect(root.locator('.enc-stage-slot')).toHaveCount(1);
  const width = study.getByLabel('Available width limit', { exact: true });
  await width.focus();
  await width.press('Home');
  await expect.poll(() => page.locator('#row-study-page').evaluate((element) => element.getBoundingClientRect().width)).toBeCloseTo(320, 0);
  await expect(page.locator('#row-study-page')).toHaveCSS('width', '1000px');
});
