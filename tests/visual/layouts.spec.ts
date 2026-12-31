import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';

for (const width of [1000, 600, 400]) {
  test(`grid composition at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width: 1200, height: 1000 });
    await page.route('**/test-font.ttf', (route) => route.fulfill({
      path: fileURLToPath(new URL('./assets/DejaVuSans.ttf', import.meta.url)),
      contentType: 'font/ttf',
    }));
    await page.goto('/labs/layout/#recipes');
    await page.addStyleTag({ content: `
      @font-face { font-family: "Fixture Sans"; src: url("/test-font.ttf"); }
      .sample-label, .enc-balloon { font-family: "Fixture Sans", sans-serif; }
    ` });
    await page.evaluate(() => document.fonts.ready);
    const root = page.locator('[data-recipe-grid]');
    await root.evaluate((element, size) => {
      element.style.width = `${size}px`;
      // Preserve the original plate's 0.125px vertical pixel phase after moving
      // it into a longer lab page; surrounding copy must not change rasterization.
      element.style.position = 'fixed';
      element.style.inset = '0.125px auto auto 0';
      element.style.zIndex = '1';
    }, width);
    await expect.poll(() => root.locator('.enc-page').evaluate((element) => element.getBoundingClientRect().width)).toBeCloseTo(width, 0);
    await expect(root).toHaveScreenshot(`grid-${width}.png`, { animations: 'disabled', maxDiffPixelRatio: 0.01 });
  });
}
