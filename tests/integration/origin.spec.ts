import { expect, test, type Locator } from '@playwright/test';
import type { Reader } from 'enceinte';

async function expectDirectionalStems(reader: Locator, count: number) {
  const stems = reader.locator('[data-enc-tail]');
  await expect(stems).toHaveCount(count);
  const targets = await stems.evaluateAll(nodes => nodes.map(node => node.getAttribute('data-enc-tail')));
  const validTarget = /^(?:(?:top|bottom)(?:-left|-right)?|left|right|-?\d+(?:\.\d+)?deg|(?:[A-Za-z][\w-]*:)?-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?)$/i;
  for (const target of targets) expect(target).toMatch(validTarget);
  await expect(stems.locator('svg[data-enc-tails="1"]')).toHaveCount(count);
}

for (const width of [1000, 600, 400]) {
  test(`the origin comic preserves its mixed prose, stages, artwork transforms, lettering and breakout geometry at ${width}px`, async ({ page }) => {
    await page.goto('/');
    const root = page.locator('.origin-reader');
    await expect(root).toHaveAttribute('data-enc-enhanced', '');
    await root.evaluate((element, size) => { (element as HTMLElement).style.width = `${size}px`; }, width);
    await page.evaluate(() => document.fonts.ready);
    await expect.poll(() => root.locator('.enc-page').first().evaluate((element) => element.getBoundingClientRect().width)).toBeCloseTo(width, 0);
    // Scroll through lazy images so every illustration decodes cleanly before measurement.
    await root.locator('img').evaluateAll(async (images) => {
      for (const image of images as HTMLImageElement[]) {
        image.scrollIntoView({ behavior: 'instant', block: 'center' });
        if (!image.complete) {
          await new Promise<void>((resolve) => {
            image.addEventListener('load', () => resolve(), { once: true });
            image.addEventListener('error', () => resolve(), { once: true });
          });
        }
      }
      window.scrollTo(0, 0);
    });
    await expect.poll(() => root.locator('img').evaluateAll((images) => images.length === 9 && images.every((image) => (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth >= 960))).toBe(true);
    const result = await root.evaluate((element) => {
      const stages = [...element.querySelectorAll<HTMLElement>('.enc-page')];
      const proses = [...element.querySelectorAll<HTMLElement>('.origin-prose')];
      const promise = element.querySelector<HTMLElement>('.origin-promise')!;
      const motivationArt = getComputedStyle(element.querySelector<HTMLElement>('.origin-motivation-art')!).transform;
      const resolveArt = getComputedStyle(element.querySelector<HTMLElement>('.origin-resolve-art')!).transform;
      const valleyBorder = getComputedStyle(element.querySelector<HTMLElement>('#origin-valley-panel')!).borderTopWidth;
      const outside: string[] = [];
      for (const stage of stages) {
        const bounds = stage.getBoundingClientRect();
        for (const lettering of stage.querySelectorAll<HTMLElement>('.enc-caption, .enc-balloon, .enc-sfx, h1')) {
          const box = lettering.getBoundingClientRect();
          if (box.left < bounds.left - 1 || box.right > bounds.right + 1 || box.top < bounds.top - 1 || box.bottom > bounds.bottom + 1) outside.push(lettering.className);
        }
      }
      return {
        stages: stages.map((stage) => ({
          type: stage.dataset.encType ?? 'ordinary',
          width: stage.offsetWidth, height: stage.offsetHeight,
          paintedHeight: stage.getBoundingClientRect().height,
          reservedHeight: stage.parentElement!.getBoundingClientRect().height,
        })),
        proseCount: proses.length,
        proseFontSizes: proses.map((prose) => Number.parseFloat(getComputedStyle(prose).fontSize)),
        proseWrapped: proses.some((prose) => Boolean(prose.closest('.enc-stage-slot'))),
        panelWidths: [...element.querySelectorAll<HTMLElement>('.enc-panel')].map((panel) => panel.offsetWidth),
        valleyBorder,
        motivationArt,
        resolveArt,
        promiseParent: promise.parentElement!.id,
        promiseWidth: Number.parseFloat(getComputedStyle(promise).width),
        outlineCount: element.querySelectorAll('.enc-balloon-shape').length,
        tailedOutlines: element.querySelectorAll('.enc-balloon-shape[data-enc-tails]').length,
        compoundOutlines: element.querySelectorAll('.enc-balloon-shape[data-enc-compound="2"]').length,
        outside,
      };
    });
    expect(result.stages.map(({ type, width: w, height }) => ({ type, width: w, height }))).toEqual([
      { type: 'cover', width: 1000, height: 1000 },
      { type: 'ordinary', width: 1000, height: 864 },
      { type: 'ordinary', width: 1000, height: 1536 },
      { type: 'ordinary', width: 1000, height: 1000 },
      { type: 'ordinary', width: 1000, height: 1320 },
      { type: 'ordinary', width: 1000, height: 332 },
    ]);
    for (const stage of result.stages) {
      expect(stage.paintedHeight).toBeCloseTo(stage.height * width / 1000, 0);
      expect(stage.reservedHeight).toBeCloseTo(stage.paintedHeight, 0);
    }
    // Standalone prose bridges stay unwrapped and reflow at 19px at every reader width.
    expect(result.proseCount).toBe(3);
    for (const size of result.proseFontSizes) expect(size).toBeCloseTo(19, 1);
    expect(result.proseWrapped).toBe(false);
    expect(result.panelWidths).toEqual([952, 460, 468, 952, 840, 448, 1000, 628, 952, 880]);
    expect(result.valleyBorder).toBe('0px');
    expect(result.motivationArt).not.toBe('none');
    expect(result.motivationArt).toMatch(/^matrix\(/);
    expect(result.motivationArt).not.toBe('matrix(1, 0, 0, 1, 0, 0)');
    expect(result.resolveArt).not.toBe('none');
    expect(result.promiseParent).toBe('origin-finale');
    expect(result.promiseWidth).toBeCloseTo((880 - 8) * 0.5, 1);
    await expectDirectionalStems(root, 4);
    await expect(root.locator('.enc-balloon-group svg')).toHaveAttribute('data-enc-compound', '2');
    expect(result.outlineCount).toBe(6);
    expect(result.tailedOutlines).toBe(4);
    expect(result.compoundOutlines).toBe(1);
    expect(result.outside).toEqual([]);
  });
}

test('the fable has one selectable source, reversible enhancement, viewport reveals and an ordinary docs shortcut', async ({ page }) => {
  await page.addInitScript(() => {
    document.addEventListener('enc:reader-ready', (event) => {
      (window as Window & { originReader?: Reader }).originReader = (event as CustomEvent<{ reader: Reader }>).detail.reader;
    }, true);
  });
  await page.goto('/');
  await page.locator('#origin-valley').scrollIntoViewIfNeeded();
  await expect(page.locator('.origin-didnt')).toHaveAttribute('data-enc-effect-state', 'active');
  await expect(page.getByRole('heading', { level: 1, name: 'Enceinte', exact: true })).toBeVisible();
  const butterfly = page.locator('.origin-butterfly-art');
  await butterfly.scrollIntoViewIfNeeded();
  await page.evaluate(() => (window as Window & { originReader?: Reader }).originReader!.setMotion('reduced'));
  await expect.poll(() => butterfly.evaluate(el => (el as HTMLImageElement).currentSrc)).toMatch(/\.webp$/);
  await expect(page.locator('.origin-wing').first()).toHaveCSS('animation-name', 'none');
  await expect(page.locator('.origin-butterfly-fly').first()).toHaveCSS('animation-name', 'none');
  await page.evaluate(() => (window as Window & { originReader?: Reader }).originReader!.setMotion('auto'));
  await expect.poll(() => butterfly.evaluate(el => (el as HTMLImageElement).currentSrc)).toMatch(/\.gif$/);
  const result = await page.locator('.origin-reader').evaluate(async (element) => {
    const root = element as HTMLElement;
    const reader = (window as Window & { originReader?: Reader }).originReader!;
    const texts = [...root.querySelectorAll<HTMLElement>('.enc-caption, .enc-balloon, .enc-sfx, h1')].map((node) => node.textContent!.trim());
    const selected = root.querySelector('.origin-promise')!;
    const selection = window.getSelection()!;
    selection.selectAllChildren(selected);
    const selectable = selection.toString().toLowerCase().includes('room to grow');
    selection.removeAllRanges();
    const sourceText = root.textContent!.replace(/\s+/g, ' ').trim();
    const stageTypes = reader.stages.map((stage) => stage.type);
    reader.destroy();
    const restoredParent = selected.parentElement!.id;
    return { texts, selectable, restoredParent, stageTypes, sameText: root.textContent!.replace(/\s+/g, ' ').trim() === sourceText, generatedNodes: root.querySelectorAll('[data-enc-generated]').length };
  });
  expect(result.stageTypes).toEqual(['cover', 'ordinary', 'ordinary', 'ordinary', 'ordinary', 'ordinary']);
  expect(new Set(result.texts).size).toBe(result.texts.length);
  expect(result.selectable).toBe(true);
  expect(result.restoredParent).toBe('origin-colophon');
  expect(result.sameText).toBe(true);
  expect(result.generatedNodes).toBe(0);
  await page.getByRole('link', { name: 'Go straight to the docs', exact: true }).click();
  await expect(page).toHaveURL(/#specimen-book$/);
  await expect(page.locator('#specimen-book')).toBeFocused();
  await page.getByText('See how the opening comic is built', { exact: true }).click();
  await expect(page.locator('.origin-source')).toHaveAttribute('open', '');
  await expect(page.locator('.origin-source pre code')).toContainText('enc-balloon--breakout');
  await expect(page.locator('.origin-source pre code')).toContainText('enc-balloon-group');
  await expect(page.locator('.origin-source pre code')).not.toContainText('enc-stage-slot');
});
