import { expect, test } from '@playwright/test';

const labs = [
  ['layout', 'Layout Lab'], ['lettering', 'Lettering Lab'], ['editorial', 'Editorial Lab'],
  ['motion', 'Motion Lab'], ['theme', 'Theme Lab'], ['reader', 'Reader Lab'],
] as const;

test('lab starting examples keep complete source beside their rendered composition', async ({ page }) => {
  await page.goto('/labs/layout/#recipes');
  const chart = await page.getByRole('link', { name: 'original MITNC-1.0 calibration asset' }).getAttribute('href');
  expect((await page.request.get(new URL(chart!, page.url()).href)).headers()['content-type']).toContain('image/svg+xml');
  const scene = page.locator('[data-recipe-scene]');
  await expect(scene.locator('.enc-panel')).toHaveCount(3);
  await expect.poll(() => scene.locator('img').evaluateAll((images) => images.every((image) => (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0))).toBe(true);
  await page.getByText('View three-panel HTML', { exact: true }).click();
  const sceneSource = page.getByText('View three-panel HTML', { exact: true }).locator('..').locator('code');
  await expect(sceneSource).toContainText('--enc-page-height: 640px');
  await expect(sceneSource).toContainText('src="../../assets/layout/crop-chart.svg"');
  await expect(sceneSource).not.toContainText('enc-stage-slot');

  await page.goto('/labs/lettering/#balloons');
  const balloons = page.locator('[data-balloon-basics] .enc-balloon');
  await expect(balloons).toHaveCount(2);
  await expect(balloons.first()).not.toHaveAttribute('data-enc-tail');
  await expect(balloons.first().locator('svg')).toHaveCount(1);
  await expect(balloons.first().locator('svg')).not.toHaveAttribute('data-enc-tails');
  await expect(balloons.last()).toHaveAttribute('data-enc-tail', '50,50');
  await expect(balloons.last()).toHaveCSS('--enc-balloon-tail-length', '32px');
  await expect(balloons.last().locator('svg path')).toHaveCount(1);
  await page.getByText('View balloon basics HTML', { exact: true }).click();
  await expect(page.getByText('View balloon basics HTML', { exact: true }).locator('..').locator('code')).toContainText('data-enc-tail="50,50"');
});

test('Motion Lab looping video repeats and pauses offscreen or under reduced motion', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.goto('/labs/motion/#video');
  const video = page.locator('[data-loop-reader] video');
  await video.scrollIntoViewIfNeeded();
  await expect(video).toHaveJSProperty('loop', true);
  await expect(video).toHaveJSProperty('muted', true);
  await expect(video).toHaveJSProperty('paused', false);
  await expect(video).toHaveJSProperty('error', null);
  await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.currentTime)).toBeGreaterThan(0);
  // Seek near completion and observe the native loop crossing back to its start.
  await video.evaluate((element: HTMLVideoElement) => { element.currentTime = element.duration - 0.1; });
  await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.currentTime)).toBeLessThan(1);
  await expect(video).toHaveJSProperty('paused', false);
  await page.locator('#parallax-heading').scrollIntoViewIfNeeded();
  await expect(video).toHaveJSProperty('paused', true);
  await video.scrollIntoViewIfNeeded();
  await expect(video).toHaveJSProperty('paused', false);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(video).toHaveJSProperty('paused', true);
});

test('specimen book links to six live, source-visible package consumers', async ({ page }) => {
  for (const [slug, name] of labs) {
    await page.goto('/');
    await page.getByRole('link', { name, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/labs/${slug}/$`));
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
    await expect(page.locator('[data-lab-reader]')).toHaveAttribute('data-enc-enhanced', '');
    await expect(page.locator('[data-lab-controls]').first()).toHaveJSProperty('disabled', false);
    await page.getByText('View specimen HTML', { exact: true }).click();
    const source = page.getByText('View specimen HTML', { exact: true }).locator('..').locator('code');
    await expect(source).toContainText('class="enc-book');
    await expect(source).not.toContainText('enc-stage-slot');
    await expect(page.locator('nav[aria-label="Specimen labs"] [aria-current="page"]')).toHaveText(name);
  }
});

test('layout controls change authored geometry without changing the stage width', async ({ page }) => {
  await page.goto('/labs/layout/');
  const study = page.locator('[data-lab-reader]');
  const gutter = page.getByLabel('Gutter', { exact: true });
  await gutter.focus();
  await gutter.press('End');
  await expect(page.locator('[data-lab-book]')).toHaveCSS('--enc-gutter', '80px');
  expect(await page.locator('#layout-a').evaluate((element) => (element as HTMLElement).offsetWidth)).toBe(460);
  await page.getByRole('combobox', { name: 'Composition', exact: true }).selectOption('hero-top');
  await expect(study.locator('.enc-panel:visible')).toHaveCount(3);
  await page.getByRole('combobox', { name: 'Composition', exact: true }).selectOption('split-vertical');
  await expect(study.locator('.enc-panel:visible')).toHaveCount(2);
  await expect(study.locator('.enc-page')).toHaveCSS('width', '1000px');

  const curved = page.getByLabel('Curved and bleeding panels', { exact: true });
  await expect(curved).toHaveCSS('row-gap', '32px');
  await curved.evaluate(el => (el as HTMLElement).style.setProperty('--enc-gutter-block', '48px'));
  await expect(curved.locator('.enc-band').first()).toHaveCSS('column-gap', '12px');
  expect(await curved.evaluate(stage => {
    const [first, second] = stage.querySelectorAll<HTMLElement>('.enc-band');
    return second!.offsetTop - first!.offsetTop - first!.offsetHeight;
  })).toBe(48);

  const cutsStudy = page.locator('[data-cuts-study]');
  const cutsBand = cutsStudy.locator('[data-cuts-band]');
  await expect(cutsBand).toHaveAttribute('data-enc-cuts-active', '');
  await cutsStudy.getByRole('combobox', { name: 'Topology', exact: true }).selectOption('cuts-row');
  await expect(cutsBand.locator('.enc-panel')).toHaveCount(2);
  await expect(cutsStudy.getByLabel('Preset tilt', { exact: true })).toBeEnabled();
});

test('lettering controls update the original selectable text and design size', async ({ page }) => {
  await page.goto('/labs/lettering/');
  await page.locator('[data-lettering-copy]').fill('A new line, still ordinary HTML.');
  await expect(page.locator('[data-balloon-copy]')).toHaveText('A new line, still ordinary HTML.');
  const size = page.getByLabel('Dialogue size', { exact: true });
  const study = page.locator('#lettering-study');
  const sizes = () => study.locator('.enc-panel > :is(.enc-caption, .enc-balloon, .enc-sfx, .enc-display)')
    .evaluateAll(nodes => nodes.map(node => parseFloat(getComputedStyle(node).fontSize)));
  await expect(size).toHaveValue('19');
  expect(await sizes()).toEqual([17, 19, 15, 19, 24, 19, 15, 96, 112]);
  await expect(study.locator('[data-balloon-copy]')).toHaveCSS('padding', '15px 20px');
  await expect(study.locator('.enc-caption').first()).toHaveCSS('padding', '8px 14px');
  await expect(study.locator('.enc-balloon--shout')).toHaveCSS('padding', '18px 28px');
  await size.focus();
  await size.press('End');
  await expect(page.locator('[data-balloon-copy]')).toHaveCSS('font-size', '56px');
  await expect(page.locator('[data-balloon-copy]')).toHaveCount(1);
  expect(await sizes()).toEqual([17, 56, 15, 56, 24, 56, 15, 96, 112]);
});

test('standalone editorial typography reflows naturally and retains document semantics', async ({ page }) => {
  await page.goto('/labs/editorial/');
  const surface = page.locator('#editorial-study');
  const before = await surface.evaluate((element) => (element as HTMLElement).offsetHeight);
  await page.getByRole('combobox', { name: 'Prose measure', exact: true }).selectOption('46ch');
  const leading = page.getByLabel('Line height', { exact: true });
  await leading.focus();
  await leading.press('End');
  await expect.poll(() => surface.evaluate((element) => (element as HTMLElement).offsetHeight)).toBeGreaterThan(before);
  await expect(page.locator('[data-lab-reader] .enc-stage-slot')).toHaveCount(0);
  await expect(surface).toHaveCSS('font-size', '19px');
  await expect(page.locator('#editorial-study .enc-document')).toHaveCount(1);
  await expect(page.locator('#messages .enc-messages')).toHaveCount(2);
  await expect(page.locator('#notes .enc-note')).toHaveCount(3);
  await expect(page.locator('#email .enc-email')).toHaveCount(2);
  await expect(page.locator('#post .enc-post')).toHaveCount(2);
  await page.getByRole('link', { name: 'Read annotation one' }).click();
  await expect(page).toHaveURL(/#editorial-note$/);
});

test('illustrated prose flows from two columns to one without scaling the type', async ({ page }) => {
  await page.goto('/labs/editorial/#illustrations');
  await page.evaluate(() => document.fonts.ready);
  const prose = page.locator('#illustrations .enc-prose');
  const columnOffset = () => prose.evaluate(el =>
    el.querySelector('figure + p')!.getBoundingClientRect().left - el.querySelector('figure')!.getBoundingClientRect().left);
  expect(await columnOffset()).toBeGreaterThan(100);
  await page.setViewportSize({ width: 375, height: 812 });
  await expect.poll(columnOffset).toBeCloseTo(0, 0);
  await expect(prose).toHaveCSS('font-size', '19px');
  expect(await prose.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
});

test('authored themes and fonts do not recolor documentation navigation', async ({ page }) => {
  await page.goto('/labs/theme/');
  const link = page.locator('header > a');
  const color = await link.evaluate((element) => getComputedStyle(element).color);
  const stage = page.locator('#theme-study');
  const before = await stage.evaluate((element) => getComputedStyle(element).backgroundColor);
  await page.getByRole('combobox', { name: 'Artistic theme', exact: true }).selectOption('noir');
  await expect(page.locator('[data-lab-book]')).toHaveClass(/enc-theme-noir/);
  expect(await stage.evaluate((element) => getComputedStyle(element).backgroundColor)).not.toBe(before);
  await expect(link).toHaveCSS('color', color);
  await expect(page.locator('.enc-balloon')).toHaveCSS('font-family', 'DeevadHand, cursive');
});

test('motion requires explicit play and reacts to reduced-motion changes', async ({ page }) => {
  await page.goto('/labs/motion/');
  const marker = page.locator('.lab-motion-marker');
  await expect(marker).toHaveCSS('animation-play-state', 'paused');
  await page.getByRole('button', { name: 'Play motion study' }).click();
  await expect(marker).toHaveCSS('animation-play-state', 'running');
  await page.getByRole('button', { name: 'Pause motion study' }).click();
  await expect(marker).toHaveCSS('animation-play-state', 'paused');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.getByRole('button', { name: 'Play motion study' })).toBeDisabled();
  await expect(marker).toHaveCSS('animation-name', 'none');
  await expect(page.locator('[data-lab-output]')).toContainText('Reduced motion is enabled');
});

test('reader study scales uniformly and removes gaps without losing text', async ({ page }) => {
  await page.goto('/labs/reader/');
  const root = page.locator('[data-lab-reader]');
  const width = page.getByLabel('Available width limit', { exact: true });
  await width.focus();
  await width.press('Home');
  await expect.poll(() => page.locator('#reader-first').evaluate((element) => element.getBoundingClientRect().width)).toBeCloseTo(320, 0);
  await page.getByLabel('Remove reader gaps', { exact: true }).check();
  await expect(root.locator('.enc-stage-slot').first()).toHaveCSS('margin-bottom', '0px');
  await expect(root.locator('.enc-stage-slot')).toHaveCount(2);
  await expect(root.locator('.enc-caption')).toHaveCount(3);
});

test('anatomy study connects ownership labels to a mixed-format reader', async ({ page }) => {
  await page.goto('/labs/reader/#anatomy');
  const section = page.locator('#anatomy');
  const root = section.locator('[data-anatomy-reader]');
  const stage = page.locator('#anatomy-page');
  const prose = root.locator('.enc-prose').first();
  await expect(root).toHaveAttribute('data-enc-enhanced', '');
  const initialTransform = await stage.evaluate((element) => (element as HTMLElement).style.transform);
  for (const owner of ['document', 'comic', 'reader', 'all']) {
    await section.getByRole('combobox', { name: 'Highlight responsibility' }).selectOption(owner);
    await expect(page.locator('[data-anatomy-study]')).toHaveAttribute('data-anatomy-focus', owner);
    if (owner !== 'all') {
      await expect(root.locator(`[data-anatomy-owner="${owner}"]`).first()).toHaveCSS('background-color', 'rgb(35, 92, 195)');
    }
    expect(await stage.evaluate((element) => (element as HTMLElement).style.transform)).toBe(initialTransform);
  }
  const width = section.getByLabel('Anatomy width limit', { exact: true });
  await width.focus();
  await width.press('Home');
  await expect.poll(() => stage.evaluate((element) => element.getBoundingClientRect().width))
    .toBeCloseTo(await root.evaluate((element) => element.clientWidth), 0);
  await expect(stage).toHaveCSS('width', '1000px');
  await expect(prose).toHaveCSS('font-size', '19px');
  await expect(root.locator('.enc-stage-slot')).toHaveCount(1);
  await expect(root.locator('.enc-stage-slot .enc-prose')).toHaveCount(0);
  await expect(root.locator('.enc-balloon')).toHaveText('This text stays selectable.');
  await page.setViewportSize({ width: 375, height: 812 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});

test('every lab fits a narrow viewport', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  for (const [slug] of labs) {
    await page.goto(`/labs/${slug}/`);
    await expect(page.locator('[data-lab-reader]')).toHaveAttribute('data-enc-enhanced', '');
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  }
});

test('portrait format combines inherited spacing with local tail lengths', async ({ page }) => {
  await page.goto('/labs/layout/#portrait');
  const stage = page.locator('.portrait-study .enc-page');
  await expect(stage).toHaveCSS('height', '1500px');
  await expect(stage).toHaveCSS('padding', '28px');
  await expect(stage).toHaveCSS('gap', '16px');
  await expect(stage.locator('.enc-panel').first()).toHaveCSS('width', '944px');
  await expect(stage.locator('.enc-panel').last()).toHaveCSS('width', '464px');
  const balloons = stage.locator('.enc-balloon');
  await expect(balloons.first()).toHaveCSS('--enc-balloon-tail-length', '48px');
  await expect(balloons.last()).toHaveCSS('--enc-balloon-tail-length', '24px');
  await expect(balloons.locator('svg')).toHaveCount(2);
});

test('explicit Night is distinct from the inherited Noir palette', async ({ page }) => {
  await page.goto('/labs/theme/');
  const surface = page.locator('[data-surface]');
  const stage = page.locator('#theme-study');
  await page.locator('[data-theme]').selectOption('noir');
  await expect(surface).toHaveValue('default');
  await expect(stage).toHaveCSS('background-color', 'rgb(12, 12, 12)');
  await surface.selectOption('night');
  await expect(stage).toHaveCSS('background-color', 'rgb(29, 28, 26)');
  await surface.selectOption('default');
  await expect(stage).toHaveCSS('background-color', 'rgb(12, 12, 12)');
});

for (const [slug] of labs) {
  test(`${slug} published source reproduces the main study without docs styles`, async ({ page }) => {
    await page.goto(`/labs/${slug}/`);
    const html = await page.getByText('View specimen HTML', { exact: true }).locator('..').locator('pre code').textContent() ?? '';
    const css = await page.locator('[data-specimen-css] pre code').textContent() ?? '';
    const composition = async () => {
      await page.evaluate(() => document.fonts.ready);
      return page.locator('[data-lab-reader] :is(.enc-page, .enc-panel, .enc-caption, .enc-balloon, .enc-sfx, .enc-display, .enc-prose, .lab-motion-marker)')
        .evaluateAll(nodes => nodes.map(node => {
          const style = getComputedStyle(node);
          const fixed = node.closest('.enc-page');
          return {
            role: node.className, font: style.fontSize, background: style.backgroundColor,
            width: fixed ? (node as HTMLElement).offsetWidth : null,
            height: fixed ? (node as HTMLElement).offsetHeight : null,
            x: fixed ? (node as HTMLElement).offsetLeft : null,
            y: fixed ? (node as HTMLElement).offsetTop : null,
          };
        }));
    };
    const original = await composition();
    expect(original.length).toBeGreaterThan(0);
    await page.goto('http://127.0.0.1:4175/copied.html');
    await page.addStyleTag({ content: css });
    await page.evaluate(markup => {
      document.body.insertAdjacentHTML('beforeend', markup);
      (window as Window & typeof globalThis & { mount: () => void }).mount();
    }, html);
    await expect(page.locator('.enc-reader')).toHaveAttribute('data-enc-enhanced', '');
    expect(await composition()).toEqual(original);
  });
}

for (const study of ['stock effects', 'edge fade']) {
  test(`copied ${study} has visible panels without docs styles`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/labs/motion/');
    const source = (kind: string) => page.getByText(`View ${study} ${kind}`, { exact: true })
      .locator('..').locator('pre code').textContent();
    const html = await source('HTML') ?? '';
    const css = study === 'edge fade' ? await source('CSS') : '';
    await page.goto('http://127.0.0.1:4175/copied.html');
    if (css) await page.addStyleTag({ content: css });
    await page.evaluate(markup => {
      document.body.insertAdjacentHTML('beforeend', markup);
      (window as Window & { mount?: () => void }).mount!();
    }, html);
    const reader = page.locator('.enc-reader');
    await expect(reader).toHaveAttribute('data-enc-enhanced', '');
    await expect(reader.locator('.enc-panel')).toHaveCount(css ? 3 : 1);
    for (const panel of await reader.locator('.enc-panel').all()) {
      expect(await panel.evaluate(el => el.clientHeight)).toBeGreaterThan(0);
    }
    if (css) {
      expect(await reader.evaluate(el => el.scrollHeight - el.clientHeight)).toBeGreaterThan(0);
      await expect(page.locator('.ef-study-fade--top')).toHaveCSS('position', 'absolute');
    }
  });
}
