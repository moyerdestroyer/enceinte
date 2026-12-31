import { expect, test } from '@playwright/test';

const fixture = 'http://127.0.0.1:4175/host.html';
const palettes = {
  default: { ink: ['#1d1c1a', '#eae5db'], noir: ['#0c0c0c', '#ffffff'] },
  night: ['#1d1c1a', '#eae5db'],
  paper: ['#f5f0e6', '#181715'],
  parchment: ['#e6d7b5', '#181715'],
} as const;

for (const scheme of ['dark', 'light'] as const) {
  for (const theme of ['ink', 'noir'] as const) {
    for (const surface of Object.keys(palettes) as (keyof typeof palettes)[]) {
      test(`${scheme} host / ${theme} book / ${surface} surface keeps authored roles through a host switch`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: scheme });
        await page.goto(fixture);
        await page.addStyleTag({ content: `
          html { color-scheme: light dark }
          * { box-sizing: content-box }
          main { text-transform: uppercase; letter-spacing: 4px }
          section, p, h2 { background-color: lime }
          article, section, p, h2 { padding: 1rem; margin: 1rem; font: 28px/2 monospace; color: red }
          section { max-width: 35ch }
          @media (prefers-color-scheme: dark) { body { background: #111; color: #eee } }
          @media (prefers-color-scheme: light) { body { background: #eee; color: #111 } }
        ` });
        await page.evaluate(({ theme, surface }) => {
          const book = document.querySelector('article')!;
          book.classList.add('enc-theme-' + theme);
          document.querySelector('#a')!.classList.remove('enc-theme-noir');
          if (surface !== 'default') book.classList.add('enc-surface-' + surface);
          window.mountBook();
        }, { theme, surface });
        const [background, foreground] = surface === 'default' ? palettes.default[theme] : palettes[surface];
        const rgb = (hex: string) => 'rgb(' + hex.slice(1).match(/../g)!.map(n => parseInt(n, 16)).join(', ') + ')';
        for (const host of [scheme, scheme === 'dark' ? 'light' : 'dark'] as const) {
          await page.emulateMedia({ colorScheme: host });
          await expect(page.locator('footer')).toHaveCSS('color', rgb(host === 'dark' ? '#eeeeee' : '#111111'));
          await expect(page.locator('article')).toHaveCSS('background-color', rgb(background));
          await expect(page.locator('#a')).toHaveCSS('background-color', rgb(background));
          await expect(page.locator('#b p')).toHaveCSS('color', rgb(foreground));
          await expect(page.locator('#b p')).toHaveCSS('font-size', '19px');
          await expect(page.locator('#b p')).toHaveCSS('letter-spacing', 'normal');
          await expect(page.locator('#b p')).toHaveCSS('text-transform', 'none');
          await expect(page.locator('#b p')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
          await expect(page.locator('#b')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
          await expect(page.locator('#b p')).toHaveCSS('font-family', /Alegreya/);
          await expect(page.locator('.enc-balloon')).toHaveCSS('font-size', '19px');
          await expect(page.locator('.enc-caption')).toHaveCSS('font-size', '17px');
          await expect(page.locator('#a')).toHaveCSS('width', '800px');
          await expect(page.locator('article')).toHaveCSS('margin', '0px');
          await expect(page.locator('#b')).toHaveCSS('margin-top', '0px');
          await expect(page.locator('.enc-panel').first()).toHaveCSS('box-sizing', 'border-box');
        }
      });
    }
  }

  for (const width of [360, 1000]) {
    test(`${scheme} host at ${width}px with nested Noir`, async ({ browser }) => {
      const page = await browser.newPage({ colorScheme: scheme, viewport: { width, height: 800 } });
      try {
        await page.goto(fixture);
        await page.evaluate(() => { window.mountBook(); });
        const stage = page.locator('#a');
        await expect(stage).toHaveCSS('width', '800px');
        await expect(stage).toHaveCSS('gap', '42px');
        await expect(stage).toHaveCSS('background-color', 'rgb(12, 12, 12)');
        await expect(page.locator('.enc-panel').first()).toHaveCSS('border-left-width', '9px');
        await expect(page.locator('.enc-panel').first()).toHaveCSS('border-radius', '6px');
        expect((await stage.boundingBox())!.width).toBe(Math.min(800, width));
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
        await expect(page.locator('#b')).toHaveCSS('font-size', '19px');
        await page.evaluate(() => window.embedded.destroy());
        expect((await stage.boundingBox())!.width).toBe(800);
      } finally { await page.close(); }
    });
  }
}

test('independent readers retain their own palette, custom colors, type and geometry', async ({ page }) => {
  await page.goto(fixture);
  const result = await page.evaluate(async () => {
    const entry = '/host.ts';
    const { createReader } = await import(entry);
    const first = document.querySelector<HTMLElement>('.enc-reader')!;
    const second = first.cloneNode(true) as HTMLElement;
    second.querySelectorAll('[id]').forEach(el => el.id += '-second');
    first.after(second);
    const book = second.querySelector('article')!;
    book.classList.add('enc-theme-noir', 'enc-surface-paper');
    book.style.setProperty('--enc-paper', '#abc123');
    book.style.setProperty('--enc-prose-size', '23px');
    book.style.setProperty('--enc-design-width', '640px');
    const saved = second.outerHTML;
    const a = window.mountBook();
    const b = createReader(second);
    a.setMode('page');
    a.setMotion('reduced');
    a.destroy();
    const prose = getComputedStyle(second.querySelector('.enc-prose')!);
    const snapshot = [b.mode, b.motion, prose.color, prose.fontSize, getComputedStyle(book).backgroundColor,
      getComputedStyle(second.querySelector('.enc-page')!).width];
    b.destroy();
    return { snapshot, restored: saved === second.outerHTML };
  });
  expect(result).toEqual({ snapshot: ['continuous', 'auto', 'rgb(24, 23, 21)', '23px', 'rgb(171, 193, 35)', '640px'], restored: true });
});

for (const layout of ['grid', 'flex']) {
  test(`a ${layout} sidebar and padded reader can resize independently of the window`, async ({ page }) => {
    await page.goto(fixture);
    await page.addStyleTag({ content: `
      .host { display: ${layout}; grid-template-columns: 200px minmax(0, 1fr) }
      .host::before { content: "Contents"; width: 200px; flex: none }
      .enc-reader { flex: 1; padding: 16px; border: 4px solid grey }
    ` });
    await page.evaluate(() => { window.mountBook(); });
    const stage = page.locator('#a');
    for (const width of [1000, 650, 960]) {
      await page.locator('main').evaluate((el, width) => { el.style.width = width + 'px'; }, width);
      await expect.poll(async () => (await stage.boundingBox())!.width).toBeCloseTo(width - 240, 0);
      await expect(stage).toHaveCSS('gap', '42px');
      await expect(page.locator('#b')).toHaveCSS('font-size', '19px');
    }
  });
}

test('a host can map its color preference to a book while preserving an explicit paper inset', async ({ page }) => {
  await page.goto('/labs/theme/');
  const recipe = await page.locator('#host-colors ~ details').first().locator('code').textContent();
  await page.goto(fixture);
  await page.evaluate(() => {
    document.querySelector('#b')!.classList.add('enc-surface-paper');
    document.querySelector('#a')!.classList.remove('enc-theme-noir');
    window.mountBook();
  });
  await page.addStyleTag({ content: recipe! });
  for (const colorScheme of ['light', 'dark', 'light'] as const) {
    await page.emulateMedia({ colorScheme });
    await expect(page.locator('#a')).toHaveCSS('background-color',
      colorScheme === 'light' ? 'rgb(245, 240, 230)' : 'rgb(29, 28, 26)');
    await expect(page.locator('#b')).toHaveCSS('background-color', 'rgb(245, 240, 230)');
    await expect(page.locator('#b p')).toHaveCSS('color', 'rgb(24, 23, 21)');
    await expect(page.locator('article')).toHaveCSS('color-scheme', colorScheme);
  }
});

test('published asymmetric bleed recipe works before mounting and after teardown', async ({ page }) => {
  await page.goto('/labs/layout/');
  const css = await page.locator('#band-settings ~ details').last().locator('code').textContent();
  await page.goto(fixture);
  await page.addStyleTag({ content: css! });
  await page.locator('.enc-panel').first().evaluate(el => el.classList.add('enc-panel--bleed-left'));
  for (const state of ['static', 'enhanced', 'destroyed']) {
    if (state === 'enhanced') await page.evaluate(() => { window.mountBook(); });
    if (state === 'destroyed') await page.evaluate(() => window.embedded.destroy());
    await expect(page.locator('#a')).toHaveCSS('padding', '20px 40px');
    await expect(page.locator('.enc-panel').first()).toHaveCSS('margin-left', '-40px');
    expect((await page.locator('.enc-panel').first().boundingBox())!.x).toBeCloseTo((await page.locator('#a').boundingBox())!.x);
  }
});

test('a host stylesheet loaded before the package keeps its header, footer and unscoped controls', async ({ page }) => {
  await page.goto(fixture);
  await page.evaluate(() => {
    const reset = document.createElement('style');
    reset.textContent = 'body, button, p { font: 32px serif; color: hotpink } section { width: 220px; padding: 36px }';
    document.head.prepend(reset);
    window.mountBook();
  });
  await expect(page.locator('header button')).toHaveCSS('color', 'rgb(255, 105, 180)');
  await expect(page.locator('footer')).toHaveCSS('font-size', '24px');
  await expect(page.locator('#b p')).toHaveCSS('font-size', '19px');
  await expect(page.locator('#a')).toHaveCSS('width', '800px');
  await expect(page.locator('#a')).toHaveCSS('padding', '0px');
});
