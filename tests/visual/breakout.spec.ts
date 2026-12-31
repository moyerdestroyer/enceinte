import { expect, test } from '@playwright/test';

for (const width of [1000, 600, 400]) {
  test(`breakout gate composition at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width: 1200, height: 1600 });
    await page.goto('http://127.0.0.1:4175/breakout.html');
    await page.evaluate(async (readerWidth) => {
      document.querySelector<HTMLElement>('#breakout')!.style.width = `${readerWidth}px`;
      const entry = '/breakout.ts';
      const { createReader } = await import(entry);
      createReader(document.querySelector('#breakout'));
    }, width);
    await expect(page.locator('#breakout')).toHaveAttribute('data-enc-enhanced', '');
    await page.evaluate(() => document.fonts.ready);
    const page1 = page.locator('#gate-page');
    await expect.poll(() => page1.evaluate((element) => element.getBoundingClientRect().width)).toBeCloseTo(width, 0);
    await expect(page1).toHaveScreenshot(`breakout-${width}.png`, { animations: 'disabled', maxDiffPixelRatio: 0.01 });
  });
}
