import { expect, test } from '@playwright/test';

test('page inspector reports clean state, bounds overlays, overflow and tail warnings', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto('/labs/reader/#inspector');
  const inspector = page.locator('#inspector');
  await expect(inspector.locator('output')).toContainText('1000 × 600');
  await expect(inspector.locator('output')).toContainText('No issues found.');
  await expect(inspector.locator('output')).not.toContainText(/unavailable|exceeds|extends/);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);

  await inspector.getByLabel('Show panel bounds').check();
  await expect(page.locator('#inspector-preview')).toHaveClass(/inspector-bounds/);
  const balloon = inspector.locator('.enc-balloon');
  const path = balloon.locator('svg[data-enc-shape="oval"] path');
  await expect(balloon).toHaveAttribute('data-enc-contoured', '');
  await expect(inspector.locator('output')).toContainText(/oval \d+ × \d+ px/);
  const original = await path.getAttribute('d');
  await expect(path).toHaveCSS('stroke-dasharray', 'none');
  await inspector.getByLabel('Show lettering bounds').check();
  await expect(balloon).toHaveCSS('outline-style', 'none');
  await expect(path).toHaveCSS('stroke', 'rgb(255, 180, 84)');
  await expect(path).not.toHaveCSS('stroke-dasharray', 'none');
  await expect(path).toHaveAttribute('d', original!);
  await expect(inspector.locator('.enc-caption')).toHaveCSS('outline-style', 'dashed');

  await inspector.getByLabel('Sample state').selectOption('overflow');
  await expect(inspector.locator('output')).toContainText('exceeds');

  await inspector.getByLabel('Sample state').selectOption('bad-tail');
  await expect(inspector.locator('output')).toContainText(/target|tail/i);

  await expect(path).toHaveCSS('stroke', 'rgb(255, 180, 84)');
  await inspector.getByLabel('Sample state').selectOption('clean');
  await expect(path).toHaveAttribute('d', original!);
  await inspector.getByLabel('Show lettering bounds').uncheck();
  await expect(path).toHaveCSS('stroke-dasharray', 'none');
  await expect(inspector.locator('.enc-caption')).toHaveCSS('outline-style', 'none');
  await expect(inspector.locator('output')).toContainText('No issues found.');
});

test('homepage reference search finds tokens across labs', async ({ page }) => {
  await page.goto('/#reference');
  const query = page.locator('#reference-query');
  await query.fill('.enc-prose--columns');
  await expect(page.locator('#reference-list a')).toHaveAttribute('href', 'labs/editorial/#illustrations');
  await query.fill('--enc-stage-bg');
  await expect(page.locator('#reference-list a')).toHaveAttribute('href', 'labs/theme/#stage-background');
  await query.fill('--enc-balloon-width');
  await expect(page.locator('#reference-list a').first()).toHaveAttribute('href', /^labs\/\w+\/#.+/);
});

test('save and resume a paged position across reloads', async ({ page }) => {
  await page.goto('/labs/reader/#modes');
  await page.locator('#rm-mode').selectOption('page');
  await page.locator('#rm-jump').selectOption('rm-long');
  const root = page.locator('[data-rm-reader]');
  await root.evaluate(element => { element.scrollTop = 360; });
  await page.locator('[data-rm-save]').click();
  await expect(page.locator('[data-rm-saved]')).toHaveText('Saved rm-long');
  await page.reload();
  await page.locator('#rm-mode').selectOption('page');
  await page.locator('[data-rm-resume]').click();
  await expect(page.locator('#rm-jump')).toHaveValue('rm-long');
  await expect.poll(() => root.evaluate(element => element.scrollTop)).toBeCloseTo(360, 0);
});

test('Reader Lab exposes all public modes and continuous spreads turn by row', async ({ page }) => {
  const { readerModes } = await import('enceinte');
  await page.goto('/labs/reader/#modes');
  expect(await page.locator('#rm-mode option').evaluateAll(options =>
    options.map(option => option.getAttribute('value')))).toEqual([...readerModes]);
  await page.locator('#rm-mode').selectOption('panel');
  await expect(page.locator('#rm-zoom')).toBeDisabled();
  await page.locator('#rm-jump').selectOption('rm-p1');
  await page.locator('[data-rm-next]').click();
  await expect(page.locator('[data-rm-output]')).toContainText('panel 2/4');
  await page.locator('#rm-mode').selectOption('continuous-spread');
  await expect(page.locator('#rm-zoom')).toBeEnabled();
  await page.locator('#rm-jump').selectOption('rm-p1');
  await page.locator('[data-rm-next]').click();
  await expect(page.locator('#rm-jump')).toHaveValue('rm-logbook');
});
