import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';

test('static starter loads from a subdirectory and supports keyboard page turns', async ({ page }, info) => {
  const out = info.outputPath('my-comic');
  execFileSync(process.execPath, ['packages/enceinte/integrations/start.mjs', out]);
  await page.route('http://starter.local/my-comic/**', route => {
    const path = new URL(route.request().url()).pathname.slice('/my-comic/'.length);
    return route.fulfill({ path: join(out, path || 'index.html') });
  });
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('http://starter.local/my-comic/');
  await expect(page.locator('#serve-hint')).toHaveCount(0);
  await expect(page.locator('output')).toHaveText('1 / 2');
  await expect(page.locator('#next')).toHaveCSS('min-height', '44px');
  expect(await page.locator('nav').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.locator('#reader').press('ArrowRight');
  await expect(page.locator('#after')).toBeVisible();
  await expect(page.locator('output')).toHaveText('2 / 2');
  await page.locator('#previous').click();
  await expect(page.locator('#reader')).toBeFocused();
  await expect(page.locator('#dawn')).toBeVisible();
});
