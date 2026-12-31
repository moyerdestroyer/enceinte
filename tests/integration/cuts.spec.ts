import { expect, test } from '@playwright/test';

const fixture = 'http://127.0.0.1:4175/cuts.html';

for (const width of [1000, 600, 400]) {
  test(`planar cuts, presets, T-junctions, breakouts, margins and RTL order hold at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width: 1200, height: 1800 });
    await page.goto(fixture);
    await page.evaluate(async (available) => {
      const entry = '/reader.ts';
      const { createReader } = await import(entry);
      for (const root of document.querySelectorAll<HTMLElement>('.enc-reader')) {
        root.style.width = `${available}px`;
        createReader(root);
      }
      await document.fonts.ready;
    }, width);

    const scale = width / 1000;
    const result = await page.evaluate((s) => {
      const parseLocalPolygon = (panel: HTMLElement) => {
        const box = panel.getBoundingClientRect();
        const origin = panel.closest<HTMLElement>('.enc-page')!.getBoundingClientRect();
        const px = (box.left - origin.left) / s;
        const py = (box.top - origin.top) / s;
        const pts = [...getComputedStyle(panel).clipPath.matchAll(/(-?\d+(?:\.\d+)?)px\s+(-?\d+(?:\.\d+)?)px/g)]
          .map((m) => ({ x: px + Number(m[1]), y: py + Number(m[2]) }));
        return { px, py, pw: box.width / s, ph: box.height / s, pts };
      };
      const ptSegDist = (p: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }) => {
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const l2 = dx * dx + dy * dy;
        const t = l2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
        return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t));
      };
      const clearance = (a: { x: number; y: number }[], b: { x: number; y: number }[]) => {
        let min = Infinity;
        for (const p of a) for (let i = 0; i < b.length; i++) min = Math.min(min, ptSegDist(p, b[i]!, b[(i + 1) % b.length]!));
        for (const p of b) for (let i = 0; i < a.length; i++) min = Math.min(min, ptSegDist(p, a[i]!, a[(i + 1) % a.length]!));
        return min;
      };

      const rowTop = parseLocalPolygon(document.querySelector<HTMLElement>('#row-top')!);
      const rowBottom = parseLocalPolygon(document.querySelector<HTMLElement>('#row-bottom')!);
      const colLeft = parseLocalPolygon(document.querySelector<HTMLElement>('#col-left')!);
      const colRight = parseLocalPolygon(document.querySelector<HTMLElement>('#col-right')!);
      const tUpper = parseLocalPolygon(document.querySelector<HTMLElement>('#t-upper')!);
      const tLeft = parseLocalPolygon(document.querySelector<HTMLElement>('#t-left')!);
      const tRight = parseLocalPolygon(document.querySelector<HTMLElement>('#t-right')!);
      const bentUpper = parseLocalPolygon(document.querySelector<HTMLElement>('#bent-upper')!);
      const bentLeft = parseLocalPolygon(document.querySelector<HTMLElement>('#bent-left')!);
      const bentRight = parseLocalPolygon(document.querySelector<HTMLElement>('#bent-right')!);
      const sparseFirst = parseLocalPolygon(document.querySelector<HTMLElement>('#sparse-first')!);
      const sparseThird = parseLocalPolygon(document.querySelector<HTMLElement>('#sparse-third')!);
      const rtl1 = parseLocalPolygon(document.querySelector<HTMLElement>('#rtl-1')!);
      const rtl2 = parseLocalPolygon(document.querySelector<HTMLElement>('#rtl-2')!);
      const rtl3 = parseLocalPolygon(document.querySelector<HTMLElement>('#rtl-3')!);

      // Verify breakout balloon crosses from #t-upper over the diagonal gutter onto #t-left.
      const tBreakout = document.querySelector<HTMLElement>('#t-breakout')!;
      tBreakout.scrollIntoView({ block: 'center' });
      const bRect = tBreakout.getBoundingClientRect();
      const tLeftRect = document.querySelector<HTMLElement>('#t-left')!.getBoundingClientRect();
      const overlapY = (Math.max(bRect.top, tLeftRect.top) + Math.min(bRect.bottom, tLeftRect.bottom)) / 2;
      const hitBreakout = document.elementFromPoint(bRect.left + bRect.width * 0.4, overlapY)?.closest('#t-breakout') !== null;

      // Verify anchor reference on cut panel #t-left resolves accurately in stage space.
      const cutsPageRect = document.querySelector<HTMLElement>('#cuts-page')!.getBoundingClientRect();
      const anchorRect = document.querySelector<HTMLElement>('#t-anchor')!.getBoundingClientRect();
      const anchorStage = {
        x: (anchorRect.left + anchorRect.width / 2 - cutsPageRect.left) / s,
        y: (anchorRect.top + anchorRect.height / 2 - cutsPageRect.top) / s,
      };

      // Verify empty middle region on #sparse-stage hits the stage itself, not a panel.
      const sparseStage = document.querySelector<HTMLElement>('#sparse-stage')!;
      sparseStage.scrollIntoView({ block: 'center' });
      const sRect = sparseStage.getBoundingClientRect();
      const middleHit = document.elementFromPoint(sRect.left + sRect.width * 0.5, sRect.top + sRect.height * 0.5);

      const allOutlined = [...document.querySelectorAll('#cuts-reader .enc-panel, #rtl-cuts-reader .enc-panel')]
        .every((el) => el.hasAttribute('data-enc-outlined') && el.querySelector('.enc-panel-frame path[d]') !== null);

      return {
        rowGutter: clearance(rowTop.pts, rowBottom.pts),
        colGutter: clearance(colLeft.pts, colRight.pts),
        tUpperLeftGutter: clearance(tUpper.pts, tLeft.pts),
        tUpperRightGutter: clearance(tUpper.pts, tRight.pts),
        tLeftRightGutter: clearance(tLeft.pts, tRight.pts),
        bentUpperLeftGutter: clearance(bentUpper.pts, bentLeft.pts),
        bentUpperRightGutter: clearance(bentUpper.pts, bentRight.pts),
        bentLeftRightGutter: clearance(bentLeft.pts, bentRight.pts),
        bentRightBox: { x: bentRight.px, y: bentRight.py, w: bentRight.pw, h: bentRight.ph },
        sparseFirstBox: { x: sparseFirst.px, y: sparseFirst.py, h: sparseFirst.ph },
        sparseThirdRight: sparseThird.px + sparseThird.pw,
        rtlOrderX: [rtl1.px, rtl2.px, rtl3.px],
        hitBreakout,
         tailOutlined: tBreakout.hasAttribute('data-enc-outlined'),
        anchorError: {
          x: Math.abs(anchorStage.x - (tLeft.px + tLeft.pw / 2)),
          y: Math.abs(anchorStage.y - (tLeft.py + tLeft.ph / 2)),
        },
        middleHitId: middleHit?.id ?? null,
        allOutlined,
      };
    }, scale);

    expect(result.rowGutter).toBeCloseTo(24, 1);
    expect(result.colGutter).toBeCloseTo(24, 1);
    expect(result.tUpperLeftGutter).toBeCloseTo(24, 1);
    expect(result.tUpperRightGutter).toBeCloseTo(24, 1);
    expect(result.tLeftRightGutter).toBeCloseTo(24, 1);
    expect(result.bentUpperLeftGutter).toBeCloseTo(24, 1);
    expect(result.bentUpperRightGutter).toBeCloseTo(24, 1);
    expect(result.bentLeftRightGutter).toBeCloseTo(24, 1);

    // Stage has 32px padding -> content width 936px, x starts at 32 + 468 + 12 = 512px
    expect(result.bentRightBox.x).toBeCloseTo(32 + 936 / 2 + 12, 1);
    expect(result.bentRightBox.w).toBeCloseTo(936 / 2 - 12, 1);

    // Sparse stage has 40px safe margin and 500px height -> usable 920 × 420 at (40, 40)
    expect(result.sparseFirstBox.x).toBeCloseTo(40, 1);
    expect(result.sparseFirstBox.y).toBeCloseTo(40, 1);
    expect(result.sparseFirstBox.h).toBeCloseTo(420, 1);
    expect(result.sparseThirdRight).toBeCloseTo(960, 1);
    expect(result.middleHitId).toBe('sparse-stage');

    // RTL orders first panel on the right, second in the middle, third on the left
    expect(result.rtlOrderX[0]!).toBeGreaterThan(result.rtlOrderX[1]!);
    expect(result.rtlOrderX[1]!).toBeGreaterThan(result.rtlOrderX[2]!);

    expect(result.hitBreakout).toBe(true);
    expect(result.tailOutlined).toBe(true);
    expect(result.anchorError.x).toBeLessThan(0.5);
    expect(result.anchorError.y).toBeLessThan(0.5);
    expect(result.allOutlined).toBe(true);
  });
}

test('live refresh, fallback toggle, diagnostics recovery, focus/selection and exact teardown hold', async ({ page }) => {
  await page.goto(fixture);
  const outcome = await page.evaluate(async () => {
    await document.fonts.ready;
    const root = document.querySelector<HTMLElement>('#cuts-reader')!;
    const original = root.outerHTML;
    const warnings: { reason: string; id: string }[] = [];
    root.addEventListener('enc:composition-warning', (event) => {
      const detail = (event as CustomEvent<{ reason: string; element: HTMLElement }>).detail;
      warnings.push({ reason: detail.reason, id: detail.element.id });
    });

    const link = root.querySelector<HTMLAnchorElement>('#t-breakout a')!;
    const selection = window.getSelection()!;
    link.focus({ preventScroll: true });
    const textNode = root.querySelector('#t-breakout')!.firstChild!;
    selection.setBaseAndExtent(textNode, 0, textNode, 7);
    const initialSelected = selection.toString();

    const entry = '/reader.ts';
    const { createReader } = await import(entry);
    const reader = createReader(root);
    const settle = () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));

    // Toggling --enc-cuts: none reverts the band cleanly to CSS Grid flow and removes frames.
    const rowBand = root.querySelector<HTMLElement>('#preset-row')!;
    const rowBandStyle = rowBand.getAttribute('style')!;
    rowBand.style.setProperty('--enc-cuts', 'none');
    reader.refresh();
    await settle();
    const deactivated = !rowBand.hasAttribute('data-enc-cuts-active')
      && !root.querySelector('#row-top')!.hasAttribute('data-enc-outlined');
    rowBand.setAttribute('style', rowBandStyle);
    reader.refresh();
    await settle();
    const reactivated = rowBand.hasAttribute('data-enc-cuts-active')
      && root.querySelector('#row-top')!.hasAttribute('data-enc-outlined');

    // Trigger invalid-cuts warning, then recover cleanly.
    const colBand = root.querySelector<HTMLElement>('#preset-col')!;
    const colBandStyle = colBand.getAttribute('style')!;
    colBand.style.setProperty('--enc-cuts', '0% 50%, 50% 50%');
    reader.refresh();
    await settle();
    const afterInvalidCount = warnings.length;
    const fallbackWhileInvalid = !colBand.hasAttribute('data-enc-cuts-active');

    colBand.setAttribute('style', colBandStyle);
    reader.refresh();
    await settle();
    const recovered = colBand.hasAttribute('data-enc-cuts-active');

    // Duplicate --enc-panel-region emits invalid-cuts on the offending panel.
    const sparseThird = root.querySelector<HTMLElement>('#sparse-third')!;
    const sparseThirdStyle = sparseThird.getAttribute('style')!;
    sparseThird.style.setProperty('--enc-panel-region', '1');
    reader.refresh();
    await settle();
    sparseThird.setAttribute('style', sparseThirdStyle);
    reader.refresh();
    await settle();

    const focusPreserved = document.activeElement === link;
    const selectionPreserved = selection.toString() === initialSelected;

    reader.destroy();
    const focusedAfterDestroy = document.activeElement === link;
    return {
      deactivated,
      reactivated,
      afterInvalidCount,
      fallbackWhileInvalid,
      recovered,
      warnings,
      focusPreserved,
      selectionPreserved,
      focusedAfterDestroy,
      restored: root.outerHTML === original,
    };
  });

  expect(outcome.deactivated).toBe(true);
  expect(outcome.reactivated).toBe(true);
  expect(outcome.afterInvalidCount).toBe(1);
  expect(outcome.fallbackWhileInvalid).toBe(true);
  expect(outcome.recovered).toBe(true);
  expect(outcome.warnings).toEqual([
    { reason: 'invalid-cuts', id: 'preset-col' },
    { reason: 'invalid-cuts', id: 'sparse-third' },
  ]);
  expect(outcome.focusPreserved).toBe(true);
  expect(outcome.selectionPreserved).toBe(true);
  expect(outcome.focusedAfterDestroy).toBe(true);
  expect(outcome.restored).toBe(true);
});
