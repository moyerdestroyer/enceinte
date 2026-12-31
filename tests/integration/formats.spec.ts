import { expect, test } from '@playwright/test';

const fixture = 'http://127.0.0.1:4175/formats.html';
// Independent expectations from the documented ratios, in 1000px design space.
const sizes: Record<string, [number, number]> = {
  comic: [1000, 1500],
  'graphic-novel': [1000, 4000 / 3],
  manga: [1000, 1600],
  a4: [1000, 1000 * 297 / 210],
  square: [1000, 1000],
  landscape: [1000, 2000 / 3],
  webtoon: [1000, 3000],
  explicit: [1000, 420],
  long: [1000, 5000],
  flow: [1000, 520],
  'book-format': [1000, 1500],
  'local-format': [1000, 1000],
  'local-flow': [1000, 300],
  panorama: [2000, 4000 / 3],
};

for (const width of [1000, 600, 400]) {
  test(`page formats, flow and true spreads retain geometry at ${width}px`, async ({ page }) => {
    await page.goto(fixture);
    await page.evaluate(async (available) => {
      const entry = '/reader.ts';
      const { createReader } = await import(entry);
      for (const root of document.querySelectorAll<HTMLElement>('.enc-reader')) {
        root.style.width = `${available}px`;
        createReader(root);
      }
    }, width);
    for (const [id, [designWidth, designHeight]] of Object.entries(sizes)) {
      const stage = page.locator(`#${id}`);
      const scale = width / (id === 'panorama' ? 2000 : 1000);
      const box = await stage.evaluate((element) => {
        const style = getComputedStyle(element);
        const rect = element.getBoundingClientRect();
        return {
          width: Number.parseFloat(style.width), height: Number.parseFloat(style.height),
          displayWidth: rect.width, displayHeight: rect.height,
          footprint: element.parentElement!.getBoundingClientRect().height,
        };
      });
      expect(box.width, id).toBeCloseTo(designWidth, 1);
      expect(box.height, id).toBeCloseTo(designHeight, 1);
      expect(box.displayWidth, id).toBeCloseTo(designWidth * scale, 1);
      expect(box.displayHeight, id).toBeCloseTo(designHeight * scale, 1);
      // Footprints use whole layout pixels and must stay within rounding error.
      expect(Math.abs(box.footprint - box.displayHeight), id).toBeLessThanOrEqual(0.51);
      await expect(stage.locator('.enc-caption')).toHaveCount(1 + (id === 'flow' ? 1 : 0));
    }
    await expect(page.locator('#flow .enc-band')).toHaveCSS('margin-top', '80px');
    await expect(page.locator('#manga .enc-caption')).toHaveCSS('font-size', '17px');
  });
}

test('format changes refresh footprints and teardown restores authored markup', async ({ page }) => {
  await page.goto(fixture);
  const original = await page.locator('#formats').evaluate((element) => element.outerHTML);
  await page.evaluate(async () => {
    const entry = '/reader.ts';
    const { createReader } = await import(entry);
    const reader = createReader(document.querySelector('#formats'));
    document.querySelector('#webtoon')!.classList.replace('enc-format--webtoon', 'enc-format--landscape');
    reader.refresh();
  });
  await expect.poll(() => page.locator('#webtoon').evaluate((element) => element.parentElement!.offsetHeight)).toBe(667);
  await page.evaluate(async () => {
    const entry = '/reader.ts';
    const { createReader } = await import(entry);
    createReader(document.querySelector('#formats')).destroy();
    document.querySelector('#webtoon')!.classList.replace('enc-format--landscape', 'enc-format--webtoon');
  });
  expect(await page.locator('#formats').evaluate((element) => element.outerHTML)).toBe(original);
});

test('Layout Lab links to the source-visible format comparison at mobile width', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/labs/layout/');
  await page.getByRole('link', { name: 'Formats & spreads', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Page formats, flow & true spreads', exact: true })).toBeVisible();
  await expect(page.locator('.format-reader[data-enc-enhanced]')).toHaveCount(10);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
  await page.locator('#spread').scrollIntoViewIfNeeded();
  await expect(page.getByRole('heading', { name: 'A wide page and a true spread' })).toBeInViewport();
});
