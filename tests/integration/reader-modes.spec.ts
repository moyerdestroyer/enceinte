import { expect, test } from '@playwright/test';

const fixture = 'http://127.0.0.1:4175/reader-modes.html';

test('continuous, page and spread modes share one HTML source, preserve position and handle elongated/true spreads', async ({ page }) => {
  await page.goto(fixture);
  const result = await page.evaluate(async () => {
    const entry = '/reader-modes.ts';
    const { ltrReader, events } = await import(entry);
    const visibleIds = (rootSel: string) => [...document.querySelectorAll<HTMLElement>(`${rootSel} .enc-stage-slot`)]
      .filter((slot) => getComputedStyle(slot).display !== 'none')
      .map((slot) => slot.querySelector<HTMLElement>('.enc-page, .enc-spread')!.id);

    const initialSpreads = ltrReader.spreads.map((group: readonly number[]) => [...group]);
    const continuousVisible = visibleIds('#reader-ltr');

    // Switch to page mode at p1 via goTo and check single-stage visibility & navigation.
    ltrReader.goTo('p1');
    ltrReader.setMode('page');
    const pageAtP1 = { visible: visibleIds('#reader-ltr'), pos: ltrReader.position, scale: ltrReader.scale };

    // Elongated 1:3 webtoon stage stays fit-width under fit-composition rather than shrinking to a tiny strip.
    ltrReader.goTo('long-stage');
    ltrReader.setZoom('fit-composition');
    const longFitCompScale = ltrReader.scale;
    const longHeight = document.querySelector<HTMLElement>('#long-stage')!.getBoundingClientRect().height;

    // Ordinary 3:4 page shrinks to fit viewport height under fit-composition.
    ltrReader.goTo('p1');
    const ordinaryFitCompScale = ltrReader.scale;
    ltrReader.setZoom('actual');
    const actualScale = ltrReader.scale;
    ltrReader.setZoom(1.25);
    const numericScale = ltrReader.scale;
    ltrReader.setZoom('fit-width');

    // Switch to spread mode from p1 -> pairs [p1, p2] side-by-side in LTR order.
    ltrReader.setMode('spread');
    const spreadPairIds = visibleIds('#reader-ltr');
    const p1Rect = document.querySelector<HTMLElement>('#p1')!.getBoundingClientRect();
    const p2Rect = document.querySelector<HTMLElement>('#p2')!.getBoundingClientRect();

    // Advance from [p1, p2] -> [long-stage] -> [spread-01] (true spread intact).
    ltrReader.next();
    const afterNext1 = visibleIds('#reader-ltr');
    ltrReader.next();
    const afterNext2 = visibleIds('#reader-ltr');
    const trueSpreadWidth = document.querySelector<HTMLElement>('#spread-01')!.getBoundingClientRect().width;

    // Switch back to continuous -> preserves active stage ('spread-01') and restores all visible stages.
    ltrReader.setMode('continuous');
    const restoredContinuous = {
      visible: visibleIds('#reader-ltr'),
      pos: ltrReader.position,
      spreadRowsLeft: document.querySelectorAll('#reader-ltr .enc-spread-row').length,
    };

    return {
      initialSpreads,
      continuousVisible,
      pageAtP1,
      longFitCompScale,
      longHeight,
      ordinaryFitCompScale,
      actualScale,
      numericScale,
      spreadPairIds,
      ltrLeftBeforeRight: p1Rect.left < p2Rect.left && Math.abs(p1Rect.top - p2Rect.top) < 2,
      afterNext1,
      afterNext2,
      trueSpreadWidth,
      restoredContinuous,
      enterCount: events.filter((e: { type: string }) => e.type === 'enc:page-enter').length,
      exitCount: events.filter((e: { type: string }) => e.type === 'enc:page-exit').length,
      positionChangeCount: events.filter((e: { type: string }) => e.type === 'enc:position-change').length,
    };
  });

  expect(result.initialSpreads).toEqual([[0], [1, 2], [3], [4], [5, 6]]);
  expect(result.continuousVisible).toEqual(['cover', 'p1', 'p2', 'long-stage', 'spread-01', 'p3', 'p4']);
  expect(result.pageAtP1.visible).toEqual(['p1']);
  expect(result.pageAtP1.pos).toMatchObject({
    pageId: 'p1',
    stageIndex: 1,
    stopIndex: 1,
    stopCount: 7,
    visibleIds: ['p1'],
    canPrevious: true,
    canNext: true,
  });
  // Elongated 1:3 stage stays fit-width (~0.9 at 900px width) while 3:4 page shrinks to fit 640px height (~0.48).
  expect(result.longFitCompScale).toBeGreaterThan(0.8);
  expect(result.longHeight).toBeGreaterThan(2000);
  expect(result.ordinaryFitCompScale).toBeLessThan(0.55);
  expect(result.actualScale).toBe(1);
  expect(result.numericScale).toBe(1.25);
  expect(result.spreadPairIds).toEqual(['p1', 'p2']);
  expect(result.ltrLeftBeforeRight).toBe(true);
  expect(result.afterNext1).toEqual(['long-stage']);
  expect(result.afterNext2).toEqual(['spread-01']);
  expect(result.trueSpreadWidth).toBeGreaterThan(800);
  expect(result.restoredContinuous).toMatchObject({
    visible: ['cover', 'p1', 'p2', 'long-stage', 'spread-01', 'p3', 'p4'],
    pos: { pageId: 'spread-01', stageIndex: 4 },
    spreadRowsLeft: 0,
  });
  expect(result.enterCount).toBeGreaterThanOrEqual(4);
  expect(result.exitCount).toBeGreaterThanOrEqual(3);
  expect(result.positionChangeCount).toBeGreaterThanOrEqual(4);
});

test('continuous mode leaves Left/Right arrows to native scrolling', async ({ page }) => {
  await page.goto(fixture);
  await page.locator('#reader-ltr').focus();
  await page.locator('#reader-ltr').evaluate((el) => { el.scrollTop = 300; });
  await page.waitForTimeout(100);
  const snapshot = async () => page.evaluate(async () => {
    const entry = '/reader-modes.ts';
    const { ltrReader } = await import(entry);
    return {
      pos: ltrReader.position.pageId,
      scrollTop: document.querySelector<HTMLElement>('#reader-ltr')!.scrollTop,
    };
  });
  const before = await snapshot();
  expect(before.scrollTop).toBe(300);
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowRight');
  expect(await snapshot()).toEqual(before);
});

test('RTL spreads flip visual order while preserving DOM reading order and scoped keyboard navigation', async ({ page }) => {
  await page.goto(fixture);
  const rtlRoot = page.locator('#reader-rtl');
  await rtlRoot.focus();
  // In RTL, ArrowLeft advances forward from standalone cover -> [rtl-1, rtl-2] spread!
  await page.keyboard.press('ArrowLeft');

  const result = await page.evaluate(async () => {
    const entry = '/reader-modes.ts';
    const { rtlReader, ltrReader } = await import(entry);
    const r1 = document.querySelector<HTMLElement>('#rtl-1')!;
    const r2 = document.querySelector<HTMLElement>('#rtl-2')!;
    const r1Rect = r1.getBoundingClientRect();
    const r2Rect = r2.getBoundingClientRect();
    const domOrder = [...document.querySelectorAll<HTMLElement>('#reader-rtl .enc-page')].map((el) => el.id);
    return {
      rtlPos: rtlReader.position.pageId,
      ltrPosUnchanged: ltrReader.position.pageId,
      domOrder,
      // Visually r1 (reading order #1) sits on the RIGHT of r2 (reading order #2).
      r1OnRightOfR2: r1Rect.left > r2Rect.left && Math.abs(r1Rect.top - r2Rect.top) < 2,
    };
  });

  expect(result).toEqual({
    rtlPos: 'rtl-1',
    ltrPosUnchanged: 'cover',
    domOrder: ['rtl-cover', 'rtl-1', 'rtl-2'],
    r1OnRightOfR2: true,
  });

  // In RTL, ArrowRight returns to cover.
  await page.keyboard.press('ArrowRight');
  const backToCover = await page.evaluate(async () => {
    const entry = '/reader-modes.ts';
    return (await import(entry)).rtlReader.position.pageId;
  });
  expect(backToCover).toBe('rtl-cover');
});

test('continuous scroll updates active stage, opt-in hash deep links support Back/Forward and teardown is exact', async ({ page }) => {
  await page.goto(`${fixture}#p2`);
  const afterHashInit = await page.evaluate(async () => {
    const entry = '/reader-modes.ts';
    const { ltrReader } = await import(entry);
    return ltrReader.position.pageId;
  });
  expect(afterHashInit).toBe('p2');

  // Scrolling in continuous mode updates active stage and fires enc:page-enter / enc:page-exit.
  await page.evaluate(() => {
    const root = document.querySelector<HTMLElement>('#reader-ltr')!;
    root.scrollTop = root.scrollHeight;
  });
  await expect.poll(() => page.evaluate(async () => {
    const entry = '/reader-modes.ts';
    return (await import(entry)).ltrReader.position.pageId;
  })).toBe('p4');

  // Explicit navigation pushes hash; browser back restores previous location.
  await page.evaluate(async () => {
    const entry = '/reader-modes.ts';
    const { ltrReader } = await import(entry);
    ltrReader.setMode('page');
    ltrReader.goTo('p3');
  });
  await expect(page).toHaveURL(/#p3$/);
  await page.goBack();
  await expect.poll(() => page.evaluate(async () => {
    const entry = '/reader-modes.ts';
    return (await import(entry)).ltrReader.position.pageId;
  })).toBe('p2');

  // Exact teardown check from spread mode (verifies spread-row unwrapping and attribute restoration).
  const teardown = await page.evaluate(async () => {
    const entry = '/reader-modes.ts';
    const { createReader, ltrReader, rtlReader } = await import(entry);
    ltrReader.destroy();
    rtlReader.destroy();
    const root = document.querySelector<HTMLElement>('#reader-ltr')!;
    const original = root.outerHTML;
    const r = createReader(root, { mode: 'spread', initialStage: 'p1', zoom: 'fit-composition' });
    const spreadRowMounted = root.querySelectorAll('.enc-spread-row').length === 1;
    r.destroy();
    r.destroy();
    return {
      spreadRowMounted,
      exact: root.outerHTML === original,
      generated: root.querySelectorAll('[data-enc-generated]').length,
    };
  });
  expect(teardown).toEqual({ spreadRowMounted: true, exact: true, generated: 0 });
});

test('Reader Lab modes workbench switches modes, zoom and RTL on mobile', async ({ page }) => {
  await page.goto('/labs/reader/');
  const study = page.locator('[data-reader-modes-study]');
  const root = study.locator('[data-rm-reader]');
  await expect(root).toHaveAttribute('data-enc-mode', 'continuous');

  await study.getByRole('combobox', { name: 'Mode', exact: true }).selectOption('spread');
  await expect(root).toHaveAttribute('data-enc-mode', 'spread');
  await study.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(root.locator('.enc-spread-row')).toHaveCount(1);

  await study.getByRole('combobox', { name: 'Direction', exact: true }).selectOption('rtl');
  await expect(root).toHaveAttribute('data-enc-direction', 'rtl');

  await study.getByRole('combobox', { name: 'Zoom', exact: true }).selectOption('actual');
  await expect(root).toHaveAttribute('data-enc-zoom', 'actual');
  await expect(root.locator('#rm-logbook')).toBeHidden();
  await study.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(root.locator('#rm-logbook')).toHaveCSS('font-size', '19px');
  await expect(root.locator('#rm-logbook')).toBeVisible();
  await expect(study.locator('[data-rm-output]')).toContainText('prose section 1');
  await study.getByRole('button', { name: 'Previous', exact: true }).click();
  await expect(root.locator('#rm-p1')).toBeVisible();

  await page.setViewportSize({ width: 375, height: 812 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});

test('paired pages keep their gap, pan range and physical order independently of text direction', async ({ page }) => {
  await page.goto(fixture);
  const failures = await page.evaluate(async () => {
    const entry = '/reader-modes.ts';
    const { createReader } = await import(entry);
    const errors: string[] = [];
    for (const rootDir of ['ltr', 'rtl']) for (const dir of ['ltr', 'rtl']) for (const direction of ['ltr', 'rtl']) {
      const root = document.createElement('div');
      root.className = 'enc-reader';
      root.dir = rootDir;
      root.style.height = '600px';
      root.innerHTML = `<article class="enc-book" dir="${dir}" data-enc-direction="${direction}">
        <section class="enc-page" style="--enc-page-height:1500px"></section>
        <section class="enc-page" style="--enc-page-height:1500px"></section></article>`;
      document.body.append(root);
      const reader = createReader(root, { mode: 'spread' });
      for (const width of [390, 1280]) for (const gap of [0, 16, 40]) {
        root.style.width = width + 'px';
        root.style.setProperty('--enc-spread-gap', gap + 'px');
        for (const zoom of ['actual', 1.25, 'fit-width']) {
          reader.setZoom(zoom);
          root.scrollLeft = rootDir === 'ltr' ? 0 : -10000;
          const pages = [...root.querySelectorAll('.enc-page')];
          if (direction === 'rtl') pages.reverse();
          const [left, right] = pages.map(el => el.getBoundingClientRect());
          const edge = root.getBoundingClientRect().left;
          root.scrollLeft = 10000;
          const end = pages[1]!.getBoundingClientRect().right;
          if (Math.abs(left!.left - edge) > 1 || Math.abs(right!.left - left!.right - gap) > 1
            || Math.abs(end - edge - root.clientWidth) > 1 || getComputedStyle(pages[0]!).direction !== dir
            || (zoom === 'fit-width' && root.scrollWidth > root.clientWidth + 1)) {
            errors.push([rootDir, dir, direction, width, gap, zoom, left!.left, right!.left, end].join(' '));
          }
        }
      }
      reader.destroy();
      root.remove();
    }
    return errors;
  });
  expect(failures).toEqual([]);
});

test('prose is a reflowing reading stop without renumbering stages or leaking ahead', async ({ page }) => {
  await page.goto(fixture);
  const result = await page.evaluate(async () => {
    const entry = '/reader-modes.ts';
    const { createReader } = await import(entry);
    const root = document.createElement('div');
    root.className = 'enc-reader';
    root.style.cssText = 'width:390px;height:600px';
    root.innerHTML = `<article class="enc-book">
      <section id="a" class="enc-page" style="--enc-page-height:1500px"></section>
      <section id="mid" class="enc-prose">Interlude</section>
      <section id="b" class="enc-page" style="--enc-page-height:1500px"></section>
    </article>`;
    document.body.append(root);
    const original = root.outerHTML;
    history.replaceState(null, '', '#unrelated');
    const reader = createReader(root, { mode: 'page', zoom: 'actual', hash: true, initialStage: 'b' });
    const visible = () => [...root.querySelectorAll('section')].filter(el => el.offsetHeight).map(el => el.id);
    const sequence = [visible()];
    reader.goTo({ pageId: 'b', offsetY: 0.5 });
    const top = root.scrollTop;
    reader.previous();
    sequence.push(visible());
    const hash = location.hash;
    reader.setMode('spread');
    sequence.push(visible());
    reader.previous();
    sequence.push(visible());
    reader.next();
    sequence.push(visible());
    reader.next();
    sequence.push(visible());
    const index = reader.position.stageIndex;
    reader.goTo('mid');
    reader.setMode('continuous');
    sequence.push(visible());
    reader.destroy();
    history.replaceState(null, '', '#mid');
    const restored = createReader(root, { mode: 'page', hash: true });
    sequence.push(visible());
    restored.destroy();
    return { sequence, hash, index, top, clean: original === root.outerHTML };
  });
  expect(result).toEqual({
    sequence: [['b'], ['mid'], ['mid'], ['a'], ['mid'], ['b'], ['a', 'mid', 'b'], ['mid']],
    hash: '#mid', index: 1, top: 750, clean: true,
  });
});

test('continuous-spread pairs adjacent pages, mirrors --enc-stage-bg, and restores cleanly', async ({ page }) => {
  await page.goto(fixture);
  const result = await page.evaluate(async () => {
    const entry = '/reader-modes.ts';
    const { createReader } = await import(entry);
    const root = document.createElement('div');
    root.className = 'enc-reader';
    root.style.cssText = 'width:960px;height:700px';
    root.innerHTML = `<article class="enc-book" style="--enc-design-width:500px">
      <section id="cs-cover" class="enc-page" data-enc-type="cover" style="--enc-page-height:600px;--enc-stage-bg:#263f36"></section>
      <section id="cs-1" class="enc-page" style="--enc-page-height:600px;--enc-stage-bg:#102e34"></section>
      <section id="cs-2" class="enc-page" style="--enc-page-height:600px;--enc-stage-bg:#102e34"></section>
      <section id="cs-prose" class="enc-prose enc-prose--columns"><h2>Heading</h2><p>First column prose.</p><p>Second column prose.</p></section>
      <section id="cs-3" class="enc-page" style="--enc-page-height:600px"></section>
      <section id="cs-4" class="enc-page" style="--enc-page-height:600px"></section>
    </article>`;
    document.body.append(root);
    const original = root.outerHTML;
    const reader = createReader(root, { mode: 'continuous-spread' });
    const rows = [...root.querySelectorAll<HTMLElement>('.enc-spread-row')];
    const r1 = root.querySelector<HTMLElement>('#cs-1')!.getBoundingClientRect();
    const r2 = root.querySelector<HTMLElement>('#cs-2')!.getBoundingClientRect();
    const coverSlotBg = getComputedStyle(root.querySelector<HTMLElement>('#cs-cover')!.parentElement!).backgroundColor;
    const row1Bg = getComputedStyle(rows[0]!).backgroundColor;
    const visibleAll = [...root.querySelectorAll<HTMLElement>('section')].every(el => el.offsetHeight > 0);
    reader.setMode('continuous');
    const rowsAfterContinuous = root.querySelectorAll('.enc-spread-row').length;
    reader.destroy();
    return {
      rowCount: rows.length,
      pairedSideBySide: r1.left < r2.left && Math.abs(r1.top - r2.top) < 2,
      coverSlotBg,
      row1Bg,
      visibleAll,
      rowsAfterContinuous,
      clean: original === root.outerHTML,
    };
  });
  expect(result).toEqual({
    rowCount: 2,
    pairedSideBySide: true,
    coverSlotBg: 'rgb(38, 63, 54)',
    row1Bg: 'rgb(16, 46, 52)',
    visibleAll: true,
    rowsAfterContinuous: 0,
    clean: true,
  });
});

test('fit-composition, paged gaps, elongated panel framing and max-height containers avoid collapsed scales and phantom scrollbars', async ({ page }) => {
  await page.goto(fixture);
  const result = await page.evaluate(async () => {
    const entry = '/reader-modes.ts';
    const { createReader } = await import(entry);
    const root = document.createElement('div');
    root.className = 'enc-reader';
    root.style.cssText = 'width: 1040px; height: 580px; padding: 20px; box-sizing: border-box;';
    root.innerHTML = `<article class="enc-book" style="--enc-design-width: 1000px">
      <section id="fc-cover" class="enc-page" data-enc-type="cover" style="--enc-page-height: 1333px">
        <div class="enc-panel" style="--enc-panel-height: 1200px">Cover</div>
      </section>
      <section id="fc-p1" class="enc-page" style="--enc-page-height: 1333px">
        <div class="enc-panel" style="--enc-panel-height: 600px">P1</div>
      </section>
      <section id="fc-p2" class="enc-page" style="--enc-page-height: 1333px">
        <div class="enc-panel" style="--enc-panel-height: 600px">P2</div>
      </section>
      <section id="fc-long" class="enc-page" data-enc-placement="standalone" style="--enc-page-height: 3000px">
        <div class="enc-panel" style="--enc-panel-height: 2800px">Elongated</div>
      </section>
      <section id="fc-spread" class="enc-spread" style="--enc-page-height: 1000px">
        <div class="enc-panel" style="--enc-panel-height: 900px">True spread</div>
      </section>
    </article>`;
    document.body.append(root);

    const reader = createReader(root, { mode: 'continuous', zoom: 'fit-width' });
    const continuousCoverWidth = root.querySelector<HTMLElement>('#fc-cover')!.getBoundingClientRect().width;
    const continuousSpreadWidth = root.querySelector<HTMLElement>('#fc-spread')!.getBoundingClientRect().width;
    reader.setMode('spread');
    const spreadCoverScale = reader.scale;
    reader.goTo('fc-p1');
    const spreadPairScale = reader.scale;
    reader.setMode('continuous-spread');
    const continuousSpreadWidthScale = reader.scale;

    reader.setMode('continuous');
    reader.setZoom('fit-composition');
    const continuousFitScale = reader.scale;
    reader.setMode('continuous-spread');
    const continuousSpreadFitScale = reader.scale;

    reader.setMode('page');
    reader.goTo('fc-cover');
    const pageOverflowY = root.scrollHeight - root.clientHeight;

    reader.setMode('spread');
    reader.goTo('fc-p1');
    const spreadOverflowY = root.scrollHeight - root.clientHeight;

    reader.setMode('panel');
    reader.goTo('fc-p1');
    const panelOverflowY = root.scrollHeight - root.clientHeight;
    reader.goTo('fc-long');
    const elongatedPanelScale = reader.scale;

    reader.destroy();
    root.remove();

    // Auto-height reader with max-height must not get trapped by a short stop's clientHeight.
    const maxRoot = document.createElement('div');
    maxRoot.className = 'enc-reader';
    maxRoot.style.cssText = 'width: 1040px; max-height: 580px; padding: 20px; box-sizing: border-box;';
    maxRoot.innerHTML = `<article class="enc-book" style="--enc-design-width: 1000px">
      <section id="mh-prose" class="enc-prose"><p>Short note.</p></section>
      <section id="mh-page" class="enc-page" style="--enc-page-height: 1333px">
        <div class="enc-panel" style="--enc-panel-height: 1200px">Tall page</div>
      </section>
    </article>`;
    document.body.append(maxRoot);
    const maxReader = createReader(maxRoot, { mode: 'page', zoom: 'fit-composition', initialStage: 'mh-prose' });
    const shortRootHeight = maxRoot.clientHeight;
    maxReader.goTo('mh-page');
    const maxHeightScale = maxReader.scale;
    maxReader.destroy();
    maxRoot.remove();

    return {
      continuousCoverWidth,
      continuousSpreadWidth,
      spreadCoverScale,
      spreadPairScale,
      continuousSpreadWidthScale,
      continuousFitScale,
      continuousSpreadFitScale,
      pageOverflowY,
      spreadOverflowY,
      panelOverflowY,
      elongatedPanelScale,
      shortRootHeight,
      maxHeightScale,
    };
  });

  // Continuous fits single pages and wide spreads cleanly to the full column width.
  expect(result.continuousCoverWidth).toBeCloseTo(1000, 0);
  expect(result.continuousSpreadWidth).toBeCloseTo(1000, 0);
  // Spread mode keeps one consistent 2-page scale across Cover, paired pages and Continuous spreads.
  expect(result.spreadCoverScale).toBeCloseTo(0.5, 2);
  expect(result.spreadPairScale).toBeCloseTo(result.spreadCoverScale, 4);
  expect(result.continuousSpreadWidthScale).toBeCloseTo(result.spreadCoverScale, 4);
  expect(result.continuousFitScale).toBeCloseTo(540 / 1333, 2);
  expect(result.continuousSpreadFitScale).toBeCloseTo(540 / 1333, 2);
  expect(result.pageOverflowY).toBeLessThanOrEqual(1);
  expect(result.spreadOverflowY).toBeLessThanOrEqual(1);
  expect(result.panelOverflowY).toBeLessThanOrEqual(1);
  expect(result.elongatedPanelScale).toBeGreaterThan(0.95);
  expect(result.shortRootHeight).toBeLessThan(200);
  expect(result.maxHeightScale).toBeCloseTo(540 / 1333, 2);
});
