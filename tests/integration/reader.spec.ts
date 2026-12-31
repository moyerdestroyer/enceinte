import { expect, test } from '@playwright/test';

test('docs navigation and source disclosure work', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Document, comic and reader anatomy', exact: true }).click();
  await expect(page.getByRole('heading', { name: /document, comic/i })).toBeVisible();
  await page.getByRole('navigation', { name: 'Documentation' }).getByRole('link', { name: 'Labs', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Six working labs' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Documentation' }).getByRole('link')).toHaveText(['Specimen book', 'Labs']);
  await page.getByRole('link', { name: 'compose a page', exact: true }).click();
  await expect(page).toHaveURL('/labs/layout/#recipes');
  await page.getByText('View grid markup', { exact: true }).click();
  await expect(page.getByText('View grid markup', { exact: true }).locator('..')).toHaveAttribute('open', '');
});

for (const width of [1000, 600, 400]) {
  test(`preserves geometry and scroll footprint at ${width}px`, async ({ page }) => {
    await page.goto('/labs/layout/#recipes');
    const root = page.locator('[data-recipe-grid]');
    await root.evaluate((element, size) => { element.style.width = `${size}px`; }, width);
    const surface = root.locator('.enc-page');
    await expect.poll(() => surface.evaluate((element) => element.getBoundingClientRect().width)).toBeCloseTo(width, 0);
    const metrics = await surface.evaluate((element) => {
      const panel = element.querySelector<HTMLElement>('.enc-panel')!;
      const balloon = element.querySelector<HTMLElement>('.enc-balloon')!;
      return {
        logicalWidth: (element as HTMLElement).offsetWidth,
        logicalPanelWidth: panel.offsetWidth,
        fontSize: getComputedStyle(balloon).fontSize,
        height: element.getBoundingClientRect().height,
        reservedHeight: element.parentElement!.getBoundingClientRect().height,
        textCount: element.querySelectorAll('.enc-balloon').length,
      };
    });
    expect(metrics.logicalWidth).toBe(1000);
    expect(metrics.logicalPanelWidth).toBe(494);
    expect(metrics.fontSize).toBe('19px');
    expect(metrics.height).toBeCloseTo(640 * width / 1000, 0);
    expect(metrics.reservedHeight).toBeCloseTo(metrics.height, 0);
    expect(metrics.textCount).toBe(1);
  });
}

test('Documentation pages fit narrow screens', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  for (const url of ['/', '/labs/layout/#recipes', '/labs/lettering/#balloons', '/labs/motion/#video']) {
    await page.goto(url);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  }
});

for (const url of ['/guides/getting-started/', '/gallery/']) {
  test(`legacy ${url} links reach the lab examples`, async ({ page }) => {
    await page.goto(url);
    await expect(page).toHaveURL('/labs/layout/#recipes');
    await expect(page.getByRole('heading', { name: 'Compose a page', exact: true })).toBeVisible();
  });
}
