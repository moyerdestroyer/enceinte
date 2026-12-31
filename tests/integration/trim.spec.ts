import { expect, test } from '@playwright/test';

const fixture = 'http://127.0.0.1:4175/trim.html';

for (const width of [1000, 600, 400]) {
  test(`trim box, safe area, trim-origin overlays, breakout and bleed hold at ${width}px`, async ({ page }) => {
    await page.goto(fixture);
    // Capture unenhanced rotated-breakout coordinates relative to the stage trim box
    // so we can verify hoisted breakout matches authored trim space.
    const authoredBreakout = await page.evaluate(() => {
      const stage = document.querySelector<HTMLElement>('#grid-safe')!.getBoundingClientRect();
      const box = document.querySelector<HTMLElement>('#rotated-margin-breakout')!.getBoundingClientRect();
      return {
        x: box.left - stage.left, y: box.top - stage.top,
        width: box.width, height: box.height,
      };
    });

    await page.evaluate(async (available) => {
      const entry = '/reader.ts';
      const { createReader } = await import(entry);
      for (const root of document.querySelectorAll<HTMLElement>('.enc-reader')) {
        root.style.width = `${available}px`;
        createReader(root);
      }
    }, width);

    const scale = width / 1000;
    const spreadScale = width / 2000;

    const metrics = await page.evaluate(() => {
      const rel = (element: Element, stage: Element) => {
        const box = element.getBoundingClientRect();
        const origin = stage.getBoundingClientRect();
        return {
          x: box.left - origin.left, y: box.top - origin.top,
          width: box.width, height: box.height,
        };
      };
      const gridSafe = document.querySelector<HTMLElement>('#grid-safe')!;
      const asym = document.querySelector<HTMLElement>('#asymmetric-safe')!;
      const flow = document.querySelector<HTMLElement>('#flow-safe')!;
      const freeform = document.querySelector<HTMLElement>('#freeform-trim')!;
      const optout = document.querySelector<HTMLElement>('#optout-page')!;
      const chapter = document.querySelector<HTMLElement>('#chapter-page')!;
      const spread = document.querySelector<HTMLElement>('#spread-stage')!;
      const trimReader = document.querySelector<HTMLElement>('#trim-reader')!;
      const spreadReader = document.querySelector<HTMLElement>('#spread-trim-reader')!;
      const breakout = document.querySelector<HTMLElement>('#rotated-margin-breakout')!;
      const anchor = document.querySelector<HTMLElement>('#trim-anchor')!;
      const panelB = document.querySelector<HTMLElement>('#grid-b')!;

      return {
        trimOverflow: getComputedStyle(gridSafe).overflow,
        freeformOverflow: getComputedStyle(freeform).overflow,
        spreadOverflow: getComputedStyle(spread).overflow,
        readerScrollLeak: trimReader.scrollWidth > trimReader.clientWidth + 1,
        spreadScrollLeak: spreadReader.scrollWidth > spreadReader.clientWidth + 1,
        gridSafeBox: gridSafe.getBoundingClientRect(),
        gridA: rel(document.querySelector('#grid-a')!, gridSafe),
        gridD: rel(document.querySelector('#grid-d')!, gridSafe),
        gridBleedArt: rel(document.querySelector('#grid-bleed-art')!, gridSafe),
        trimAbsPanel: rel(document.querySelector('#trim-abs-panel')!, gridSafe),
        trimOriginCaption: rel(document.querySelector('#trim-origin-caption')!, gridSafe),
        breakout: rel(breakout, gridSafe),
        breakoutHoisted: breakout.parentElement === gridSafe,
        anchor: {
          x: Number.parseFloat(getComputedStyle(anchor).left),
          y: Number.parseFloat(getComputedStyle(anchor).top),
        },
        panelB: { left: panelB.offsetLeft, top: panelB.offsetTop, width: panelB.offsetWidth, height: panelB.offsetHeight },
        asymLeft: rel(document.querySelector('#asym-left')!, asym),
        asymRight: rel(document.querySelector('#asym-right')!, asym),
        flowHeight: flow.offsetHeight,
        flowPanel: rel(document.querySelector('#flow-panel')!, flow),
        freeformFull: rel(document.querySelector('#freeform-full')!, freeform),
        freeformBleed: rel(document.querySelector('#freeform-bleed')!, freeform),
        optoutPanel: rel(document.querySelector('#optout-panel')!, optout),
        chapterPanel: rel(document.querySelector('#chapter-panel')!, chapter),
        spreadBox: spread.getBoundingClientRect(),
        spreadLeft: rel(document.querySelector('#spread-left')!, spread),
        spreadRight: rel(document.querySelector('#spread-right')!, spread),
        spreadBleedArt: rel(document.querySelector('#spread-bleed-art')!, spread),
      };
    });

    // Stages clip painting at the trim box, including freeform stages and spreads.
    expect(metrics.trimOverflow).toBe('clip');
    expect(metrics.freeformOverflow).toBe('clip');
    expect(metrics.spreadOverflow).toBe('clip');
    expect(metrics.readerScrollLeak).toBe(false);
    expect(metrics.spreadScrollLeak).toBe(false);

    // Comic ratio trim box remains exact 1000x1500 despite 40px safe margin.
    expect(metrics.gridSafeBox.width).toBeCloseTo(1000 * scale, 1);
    expect(metrics.gridSafeBox.height).toBeCloseTo(1500 * scale, 1);

    // Grid panels sit strictly inside the 920x1420 safe area (450x700 each with 20px gutter).
    expect(metrics.gridA.x / scale).toBeCloseTo(40, 1);
    expect(metrics.gridA.y / scale).toBeCloseTo(40, 1);
    expect(metrics.gridA.width / scale).toBeCloseTo(450, 1);
    expect(metrics.gridA.height / scale).toBeCloseTo(700, 1);
    expect(metrics.gridD.x / scale).toBeCloseTo(510, 1);
    expect(metrics.gridD.y / scale).toBeCloseTo(760, 1);

    // Stage-relative absolute panel, caption and bleed art keep the (0, 0) trim origin.
    expect(metrics.trimAbsPanel.x / scale).toBeCloseTo(0, 1);
    expect(metrics.trimAbsPanel.y / scale).toBeCloseTo(0, 1);
    expect(metrics.trimAbsPanel.width / scale).toBeCloseTo(1000, 1);
    expect(metrics.trimOriginCaption.x / scale).toBeCloseTo(16, 1);
    expect(metrics.trimOriginCaption.y / scale).toBeCloseTo(16, 1);
    expect(metrics.gridBleedArt.x / scale).toBeCloseTo(-24, 1);
    expect(metrics.gridBleedArt.y / scale).toBeCloseTo(-24, 1);
    expect(metrics.gridBleedArt.width / scale).toBeCloseTo(1048, 1);
    expect(metrics.gridBleedArt.height / scale).toBeCloseTo(1548, 1);

    // Hoisted rotated-panel breakout matches authored trim coordinates and crosses the safe margin.
    expect(metrics.breakoutHoisted).toBe(true);
    expect(metrics.breakout.x / scale).toBeCloseTo(authoredBreakout.x, 1);
    expect(metrics.breakout.y / scale).toBeCloseTo(authoredBreakout.y, 1);
    expect((metrics.breakout.x + metrics.breakout.width) / scale).toBeGreaterThan(960);

    // Reference anchor for rotated panel B (100, 50) maps accurately in trim space.
    const rad = (-3 * Math.PI) / 180;
    const expectedAnchorX = metrics.panelB.left + metrics.panelB.width / 2 + (metrics.panelB.width / 2) * Math.cos(rad);
    const expectedAnchorY = metrics.panelB.top + metrics.panelB.height / 2 + (metrics.panelB.width / 2) * Math.sin(rad);
    expect(metrics.anchor.x).toBeCloseTo(expectedAnchorX, 1);
    expect(metrics.anchor.y).toBeCloseTo(expectedAnchorY, 1);

    // Asymmetric safe area (48 32 64 56 -> usable 912 x 488 -> two 446 x 488 columns).
    expect(metrics.asymLeft.x / scale).toBeCloseTo(56, 1);
    expect(metrics.asymLeft.y / scale).toBeCloseTo(48, 1);
    expect(metrics.asymLeft.width / scale).toBeCloseTo(446, 1);
    expect(metrics.asymLeft.height / scale).toBeCloseTo(488, 1);
    expect(metrics.asymRight.x / scale).toBeCloseTo(522, 1);

    // Flow stage adds top + bottom safe margin (40 + 520 + 40 = 600) and bounds flow panels to 920px.
    expect(metrics.flowHeight).toBe(600);
    expect(metrics.flowPanel.x / scale).toBeCloseTo(40, 1);
    expect(metrics.flowPanel.y / scale).toBeCloseTo(40, 1);
    expect(metrics.flowPanel.width / scale).toBeCloseTo(920, 1);

    // Freeform stage keeps trim-origin coordinates and full bleed bounds under overflow: clip.
    expect(metrics.freeformFull.x / scale).toBeCloseTo(0, 1);
    expect(metrics.freeformFull.width / scale).toBeCloseTo(1000, 1);
    expect(metrics.freeformBleed.x / scale).toBeCloseTo(-24, 1);
    expect(metrics.freeformBleed.width / scale).toBeCloseTo(1048, 1);

    // Local zero-margin opt-out spans full 1000x360 trim.
    expect(metrics.optoutPanel.x / scale).toBeCloseTo(0, 1);
    expect(metrics.optoutPanel.y / scale).toBeCloseTo(0, 1);
    expect(metrics.optoutPanel.width / scale).toBeCloseTo(1000, 1);
    expect(metrics.optoutPanel.height / scale).toBeCloseTo(360, 1);

    // Chapter override (60px) fits single-page width; two-width spread (48px safe margin, 2048x848 bleed art) fits spread width.
    expect(metrics.chapterPanel.x / scale).toBeCloseTo(60, 1);
    expect(metrics.chapterPanel.width / scale).toBeCloseTo(880, 1);
    expect(metrics.spreadBox.width).toBeCloseTo(2000 * spreadScale, 1);
    expect(metrics.spreadLeft.x / spreadScale).toBeCloseTo(48, 1);
    expect(metrics.spreadLeft.width / spreadScale).toBeCloseTo(940, 1);
    expect(metrics.spreadRight.x / spreadScale).toBeCloseTo(1012, 1);
    expect(metrics.spreadBleedArt.x / spreadScale).toBeCloseTo(-24, 1);
    expect(metrics.spreadBleedArt.width / spreadScale).toBeCloseTo(2048, 1);
  });
}

test('dynamic safe-area updates refresh footprints and teardown restores authored DOM', async ({ page }) => {
  await page.goto(fixture);
  const original = await page.locator('#trim-reader').evaluate((element) => element.outerHTML);
  await page.evaluate(async () => {
    const entry = '/reader.ts';
    const { createReader } = await import(entry);
    const reader = createReader(document.querySelector('#trim-reader'));
    document.querySelector<HTMLElement>('#flow-safe')!.style.setProperty('--enc-page-margin', '80px');
    reader.refresh();
  });
  // Flow stage becomes 80 + 520 + 80 = 680px.
  await expect.poll(() => page.locator('#flow-safe').evaluate((element) => element.parentElement!.offsetHeight)).toBe(680);
  await page.evaluate(async () => {
    const entry = '/reader.ts';
    const { createReader } = await import(entry);
    createReader(document.querySelector('#trim-reader')).destroy();
    document.querySelector<HTMLElement>('#flow-safe')!.removeAttribute('style');
  });
  expect(await page.locator('#trim-reader').evaluate((element) => element.outerHTML)).toBe(original);
});

test('Layout Lab trim study controls update safe area while holding trim origin and bleed clip', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/labs/layout/');
  await page.getByRole('link', { name: 'Trim & bleed', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Trim bounds, safe area & bleed', exact: true })).toBeVisible();
  await expect(page.locator('.trim-study-reader[data-enc-enhanced]')).toHaveCount(1);

  const readState = () => page.evaluate(() => {
    const stage = document.querySelector<HTMLElement>('#trim-workbench')!;
    const panelA = document.querySelector<HTMLElement>('#trim-panel-a')!;
    const tag = document.querySelector<HTMLElement>('#trim-origin-tag')!;
    const style = getComputedStyle(stage);
    return {
      overflow: style.overflow,
      clipMargin: style.overflowClipMargin,
      panelX: panelA.offsetLeft,
      panelY: panelA.offsetTop,
      panelWidth: panelA.offsetWidth,
      tagX: tag.offsetLeft,
      tagY: tag.offsetTop,
    };
  });

  const initial = await readState();
  expect(initial).toMatchObject({ overflow: 'clip', panelX: 56, panelY: 56, panelWidth: 888, tagX: 16, tagY: 16 });

  await page.locator('[data-trim-preset]').selectOption('asymmetric');
  await expect(page.locator('[data-trim-margin]')).toBeDisabled();
  const asymmetric = await readState();
  expect(asymmetric).toMatchObject({ panelX: 64, panelY: 72, panelWidth: 888, tagX: 16, tagY: 16 });

  await page.locator('[data-trim-preset]').selectOption('zero');
  const zero = await readState();
  expect(zero).toMatchObject({ panelX: 0, panelY: 0, panelWidth: 1000, tagX: 16, tagY: 16 });

  await page.locator('[data-trim-inspect-toggle]').check();
  await expect(page.locator('[data-trim-study]')).toHaveAttribute('data-trim-inspect', 'true');
  const inspected = await readState();
  expect(inspected.clipMargin).toBe('24px');

  await page.setViewportSize({ width: 375, height: 812 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
});
