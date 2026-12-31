import { expect, test } from '@playwright/test';

const route = '/labs/lettering/';

for (const width of [1000, 600, 400]) {
  test(`appearance studies keep authored geometry and a scaled footprint at ${width}px`, async ({ page }) => {
    await page.goto(route);
    const root = page.locator('[data-appearance-reader]');
    await expect(root).toHaveAttribute('data-enc-enhanced', '');
    await root.evaluate((element, size) => { (element as HTMLElement).style.width = `${size}px`; }, width);
    const stage = root.locator('.enc-page');
    await expect.poll(() => stage.evaluate((element) => element.getBoundingClientRect().width)).toBeCloseTo(width, 0);
    const result = await stage.evaluate((element) => {
      const balloon = element.querySelector<HTMLElement>('[data-appearance-balloon]')!;
      const art = element.querySelector<HTMLImageElement>('img')!;
      const text = element.querySelector('[data-appearance-copy]')!;
      const selection = window.getSelection()!;
      selection.selectAllChildren(text);
      const selectable = selection.toString().toLowerCase().includes('a frame to hold a world');
      selection.removeAllRanges();
      return { width: (element as HTMLElement).offsetWidth, height: (element as HTMLElement).offsetHeight,
        paintedHeight: element.getBoundingClientRect().height, reserved: element.parentElement!.getBoundingClientRect().height,
        bubbleWidth: balloon.offsetWidth, bubbleHeight: balloon.offsetHeight, font: getComputedStyle(balloon).fontSize,
        selectable, image: art.complete && art.naturalWidth === 1024 };
    });
    expect(result).toMatchObject({ width: 1000, height: 760, bubbleWidth: 640, bubbleHeight: 360, font: '44px', selectable: true, image: true });
    expect(result.paintedHeight).toBeCloseTo(760 * width / 1000, 0);
    expect(result.reserved).toBeCloseTo(result.paintedHeight, 0);
  });
}

test('all outline variants accept the local size/spacing study and regenerate decoration without duplicates', async ({ page }) => {
  await page.goto('/labs/lettering/');
  const study = page.locator('[data-appearance-study]');
  const balloon = study.locator('[data-appearance-balloon]');
  const size = study.getByRole('slider', { name: 'Text size', exact: true });
  await size.focus(); await size.press('End');
  for (const outline of ['thought', 'shout', 'electronic', 'whisper', 'speech', 'thought']) {
    await study.getByRole('combobox', { name: 'Outline', exact: true }).selectOption(outline);
    await expect(balloon).toHaveCSS('font-size', '64px');
    await expect(balloon).toHaveCSS('padding', '24px 36px');
    await expect(balloon.locator('.enc-balloon-shape')).toHaveCount(1);
    await expect(balloon.locator('[data-appearance-copy]')).toHaveCount(1);
    await expect(study.locator('[data-appearance-reader] .enc-stage-slot')).toHaveCount(1);
  }
  await study.getByRole('button', { name: 'Reset study', exact: true }).click();
  await expect(balloon).toHaveCSS('font-size', '44px');
  await expect(balloon.locator('.enc-balloon-shape')).toHaveCount(1);
});

test('text and contour shadows are independent and translucency keeps fill alpha separate from group opacity', async ({ page }) => {
  await page.goto(route);
  const balloon = page.locator('[data-appearance-balloon]');
  const copy = page.locator('[data-appearance-copy]');
  await page.getByRole('button', { name: 'Contour shadow', exact: true }).click();
  await expect(copy).not.toHaveCSS('text-shadow', 'none');
  await expect(balloon).toHaveCSS('box-shadow', 'none');
  await expect(balloon.locator('.enc-balloon-shape')).not.toHaveCSS('filter', 'none');
  await page.getByRole('combobox', { name: 'Shape shadow', exact: true }).selectOption('box');
  await expect(balloon).not.toHaveCSS('box-shadow', 'none');
  await expect(balloon.locator('.enc-balloon-shape')).toHaveCSS('filter', 'none');
  await expect(copy).not.toHaveCSS('text-shadow', 'none');
  await page.getByRole('button', { name: 'Translucent fill', exact: true }).click();
  await expect(balloon.locator('.enc-balloon-shape')).toHaveCSS('fill', 'rgba(245, 240, 230, 0.55)');
  await expect(balloon).toHaveCSS('opacity', '1');
  await expect(copy).toHaveCSS('color', 'rgb(24, 23, 21)');
  await page.getByRole('combobox', { name: 'Outline', exact: true }).selectOption('thought');
  await expect(balloon.locator('.enc-balloon-shape')).toHaveCSS('fill', 'rgba(245, 240, 230, 0.55)');
  await page.getByRole('button', { name: 'Whole group fade', exact: true }).click();
  await expect(balloon.locator('.enc-balloon-shape')).toHaveCSS('fill', 'rgb(245, 240, 230)');
  await expect(balloon).toHaveCSS('opacity', '0.55');
  await expect(page.locator('[data-appearance-output]')).toContainText('group opacity also fades the lettering');
  await page.getByRole('button', { name: 'Flat default', exact: true }).click();
  await expect(balloon).toHaveCSS('opacity', '1');
  await expect(copy).toHaveCSS('text-shadow', 'none');
});

test('horizontal alignment and fixed-box placement remain separate; natural height disables vertical placement', async ({ page }) => {
  await page.goto(route);
  const copy = page.locator('[data-appearance-copy]');
  const vertical = page.getByRole('combobox', { name: 'Vertical placement', exact: true });
  const positions: number[] = [];
  for (const value of ['flex-start', 'center', 'flex-end']) {
    await vertical.selectOption(value);
    positions.push(await copy.evaluate((element) => (element as HTMLElement).offsetTop));
  }
  expect(positions[0]!).toBeLessThan(positions[1]!);
  expect(positions[1]!).toBeLessThan(positions[2]!);
  for (const value of ['start', 'justify', 'center']) {
    await page.getByRole('combobox', { name: 'Text alignment', exact: true }).selectOption(value);
    await expect(copy).toHaveCSS('text-align', value);
  }
  await expect(copy).toHaveCSS('text-align-last', 'center');
  await page.getByRole('combobox', { name: 'Bubble height', exact: true }).selectOption('natural');
  await expect(vertical).toBeDisabled();
  expect(await page.locator('[data-appearance-balloon]').evaluate((element) => (element as HTMLElement).offsetHeight)).toBeLessThan(360);
  await page.getByRole('combobox', { name: 'Bubble height', exact: true }).selectOption('fixed');
  await expect(vertical).toBeEnabled();
});

test('long lettering is reported, stays at the chosen size and remains keyboard-scrollable', async ({ page }) => {
  await page.goto(route);
  const study = page.locator('[data-appearance-study]');
  for (const [name, key] of [['Text size', 'End'], ['Bubble width', 'Home'], ['Horizontal padding', 'End'], ['Vertical padding', 'End'], ['Line height', 'End']] as const) {
    const control = study.getByRole('slider', { name, exact: true });
    await control.focus(); await control.press(key);
  }
  const text = 'A whole world of words still needs enough room to breathe. '.repeat(3).trim();
  await study.getByRole('textbox', { name: 'Dialogue', exact: true }).fill(text);
  const copy = study.locator('[data-appearance-copy]');
  await expect(study.locator('[data-appearance-reader]')).toHaveAttribute('data-appearance-overflow', 'true');
  await expect(study.locator('[data-appearance-output]')).toContainText('no text was shrunk or removed');
  await expect(copy).toHaveText(text);
  await expect(study.locator('[data-appearance-balloon]')).toHaveCSS('font-size', '64px');
  await expect(copy).toHaveAttribute('tabindex', '0');
  await copy.focus(); await copy.press('End');
  await expect.poll(() => copy.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  await study.getByRole('button', { name: 'Reset study', exact: true }).click();
  await expect(study.locator('[data-appearance-reader]')).toHaveAttribute('data-appearance-overflow', 'false');
});

test('appearance controls and source disclosures fit mobile', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(route);
  const study = page.locator('#appearance').locator('..');
  await study.getByText('View the study’s initial HTML and Sass', { exact: true }).click();
  await expect(study.locator('details pre code')).toContainText('appearance-text-shadow');
  await expect(study.locator('details pre code')).not.toContainText('enc-stage-slot');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});
