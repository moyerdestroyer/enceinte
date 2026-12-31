import { expect, test } from '@playwright/test';

test('Ink loads its locally bundled font roles, including real bold and italic lettering', async ({ page }) => {
  const failed: string[] = [];
  page.on('response', (response) => { if (/\.(?:ttf|woff2)/.test(response.url()) && response.status() !== 200) failed.push(response.url()); });
  await page.goto('/labs/theme/');
  const fonts = await page.evaluate(async () => {
    const roles = ['40px DeevadHand', '700 48px DeevadHand', 'italic 32px DeevadHand', '19px Alegreya', 'italic 19px Alegreya', '22px Kalam', '19px "IBM Plex Mono"', '19px "IBM Plex Sans"', '700 19px "IBM Plex Sans"'];
    return Promise.all(roles.map(async (role) => ({ role, loaded: (await document.fonts.load(role)).length })));
  });
  expect(fonts.every((font) => font.loaded > 0)).toBe(true);
  expect(failed).toEqual([]);
  await expect(page.locator('.enc-balloon')).toHaveCSS('font-family', 'DeevadHand, cursive');
  await expect(page.locator('.enc-balloon')).toHaveCSS('font-size', '19px');
  await expect(page.locator('.enc-prose').first()).toHaveCSS('font-family', 'Alegreya, georgia, serif');
});

test('theme, surface and literary convention change independently', async ({ page }) => {
  await page.goto('/labs/theme/');
  const root = page.locator('[data-lab-reader]');
  const book = page.locator('[data-lab-book]');
  const stage = page.locator('#theme-study');
  const prose = page.locator('[data-format-target]').first();
  await expect(stage).toHaveCSS('background-color', 'rgb(29, 28, 26)');
  await expect(root).toHaveCSS('background-color', 'rgb(17, 17, 16)');
  await page.getByRole('combobox', { name: 'Authored surface', exact: true }).selectOption('paper');
  await expect(book).toHaveClass(/enc-theme-ink/);
  await expect(stage).toHaveCSS('background-color', 'rgb(245, 240, 230)');
  await expect(prose).toHaveCSS('color', 'rgb(24, 23, 21)');
  await expect(root).toHaveCSS('background-color', 'rgb(17, 17, 16)');
  await page.getByRole('combobox', { name: 'Prose convention', exact: true }).selectOption('editorial');
  await expect(prose).toHaveClass(/enc-prose--editorial/);
  await expect(book).toHaveClass(/enc-theme-ink/);
  await expect(stage).toHaveCSS('background-color', 'rgb(245, 240, 230)');
  await page.getByRole('combobox', { name: 'Artistic theme', exact: true }).selectOption('noir');
  await expect(book).toHaveClass(/enc-theme-noir/);
  await expect(prose).toHaveClass(/enc-prose--editorial/);
  await expect(page.locator('.enc-surface-parchment')).toHaveCSS('background-color', 'rgb(230, 215, 181)');
});

test('novel indents reset after headings and scene breaks; editorial paragraphs use spacing', async ({ page }) => {
  await page.goto('/labs/editorial/');
  const prose = page.locator('#editorial-study');
  await expect(prose.locator(':scope > p').first()).toHaveCSS('text-indent', '0px');
  await expect(prose.locator(':scope > p').nth(1)).toHaveCSS('text-indent', '28.5px');
  await expect(prose.locator('.enc-scene-break + p')).toHaveCSS('text-indent', '0px');
  const sizes = await prose.evaluate((element) => ({
    chapter: parseFloat(getComputedStyle(element.querySelector('h1')!).fontSize),
    section: parseFloat(getComputedStyle(element.querySelector('h2')!).fontSize),
    footnote: parseFloat(getComputedStyle(element.querySelector('.enc-footnote')!).fontSize),
  }));
  expect(sizes.chapter).toBeCloseTo(48, 1);
  expect(sizes.section).toBeCloseTo(28, 1);
  expect(sizes.footnote).toBeCloseTo(14, 1);
  await page.getByRole('combobox', { name: 'Prose convention', exact: true }).selectOption('editorial');
  await expect(prose.locator(':scope > p').nth(1)).toHaveCSS('text-indent', '0px');
  await expect(prose.locator(':scope > p').nth(1)).toHaveCSS('margin-bottom', '19px');
});

test('mobile standalone prose stays 19px while comic surfaces retain fixed geometry', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/labs/theme/');
  const prose = page.locator('[data-format-target]').first();
  await expect(prose).toHaveCSS('font-size', '19px');
  expect(await prose.evaluate((element) => element.closest('.enc-stage-slot') === null)).toBe(true);
  await expect(page.locator('#theme-study')).toHaveCSS('width', '1000px');
  await expect.poll(() => page.locator('#theme-study').evaluate((element) => element.getBoundingClientRect().width)).toBeLessThan(375);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
});

test('balloon presets retain one source text, scalable matched outlines and clean teardown', async ({ page }) => {
  await page.goto('/labs/lettering/');
  await page.evaluate(() => document.fonts.ready);
  const root = page.locator('[data-lab-reader]');
  await expect(root.locator('svg.enc-balloon-shape')).toHaveCount(5);
  for (const shape of ['thought', 'shout', 'electronic']) {
    const balloon = root.locator(`.enc-balloon--${shape}`);
    await expect(balloon.locator('svg')).toHaveAttribute('aria-hidden', 'true');
    const bounds = await balloon.locator('path').evaluate((element) => {
      const box = (element as SVGPathElement).getBBox();
      const svg = element.closest('svg')!;
      return { x: box.x, y: box.y, right: box.x + box.width, bottom: box.y + box.height, w: svg.viewBox.baseVal.width, h: svg.viewBox.baseVal.height };
    });
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.y).toBeGreaterThanOrEqual(0);
    expect(bounds.right).toBeLessThanOrEqual(bounds.w);
    expect(bounds.bottom).toBeLessThanOrEqual(bounds.h);
  }
  await expect(root.locator('.enc-balloon--whisper')).toHaveCSS('font-style', 'italic');
  await expect(root.locator('.enc-balloon--whisper > svg')).toHaveCSS('stroke-dasharray', '8px, 6px');
  await expect(root.locator('.enc-balloon--shout')).toHaveCSS('font-size', '24px');
  await expect(root.locator('.enc-sfx')).toHaveCSS('font-size', '96px');
  const inheritedTokens = await page.evaluate(() => {
    const stage = document.querySelector<HTMLElement>('#lettering-study')!;
    const book = stage.closest<HTMLElement>('.enc-book')!;

    book.style.setProperty('--enc-lettering-size', '30px');
    const whisperSize = getComputedStyle(stage.querySelector('.enc-balloon--whisper')!).fontSize;
    const shoutSize = getComputedStyle(stage.querySelector('.enc-balloon--shout')!).fontSize;
    const sfxSize = getComputedStyle(stage.querySelector('.enc-sfx')!).fontSize;
    book.style.removeProperty('--enc-lettering-size');

    const doc = document.createElement('div');
    doc.className = 'enc-document';
    doc.style.fontSize = '20px';
    doc.innerHTML = '<p>First line.</p><p>Second line.</p>';
    stage.append(doc);
    const [firstP, secondP] = doc.querySelectorAll('p');
    const firstStyle = getComputedStyle(firstP!);
    const secondStyle = getComputedStyle(secondP!);
    const docMetrics = {
      firstMarginBottom: firstStyle.marginBottom,
      firstIndent: firstStyle.textIndent,
      secondMarginBottom: secondStyle.marginBottom,
    };
    doc.remove();
    return { whisperSize, shoutSize, sfxSize, docMetrics };
  });
  expect(inheritedTokens.whisperSize).toBe('30px');
  expect(inheritedTokens.shoutSize).toBe('30px');
  expect(inheritedTokens.sfxSize).toBe('30px');
  expect(inheritedTokens.docMetrics).toEqual({
    firstMarginBottom: '15px',
    firstIndent: '0px',
    secondMarginBottom: '0px',
  });
  for (const voice of ['thought', 'shout', 'electronic']) {
    const balloon = root.locator(`.enc-balloon--${voice}`);
    await balloon.evaluate((element) => (element as HTMLElement).style.setProperty('--enc-balloon-padding-inline', '72px'));
    await expect(balloon).toHaveCSS('padding-left', '72px');
    await balloon.evaluate((element) => (element as HTMLElement).style.setProperty('--enc-balloon-padding', '12px 18px'));
    await expect(balloon).toHaveCSS('padding', '12px 18px');
  }
});

test('pure prose books and decorated balloons restore exact source DOM on teardown', async ({ page }) => {
  await page.goto('http://127.0.0.1:4175/');
  const result = await page.evaluate(async () => {
    const entry = '/reader.ts';
    const { createReader } = await import(entry);
    const root = document.createElement('div');
    root.className = 'enc-reader';
    root.innerHTML = '<article class="enc-book"><section class="enc-prose"><h1>A novel</h1><p>Still a complete publication.</p><div class="enc-balloon enc-balloon--thought" style="position: relative; width: 300px">A thought.</div></section></article>';
    document.body.append(root);
    const original = root.outerHTML;
    const reader = createReader(root);
    const enhanced = root.querySelectorAll('svg').length;
    reader.destroy();
    reader.destroy();
    return { restored: original === root.outerHTML, enhanced };
  });
  expect(result).toEqual({ restored: true, enhanced: 1 });
});
