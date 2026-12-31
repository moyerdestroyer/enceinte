import { expect, test } from '@playwright/test';

const fixture = 'http://127.0.0.1:4175/gutters-shapes.html';

for (const width of [1000, 600, 400]) {
  test(`anisotropic gutters, mirrored spine margins, panel bleed and curved shapes hold at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width: 1200, height: 1600 });
    await page.goto(fixture);
    const outcome = await page.evaluate(async (available) => {
      const entry = '/reader.ts';
      const { createReader } = await import(entry);
      const ltrRoot = document.querySelector<HTMLElement>('#ltr-spread-reader')!;
      const rtlRoot = document.querySelector<HTMLElement>('#rtl-spread-reader')!;
      ltrRoot.style.width = `${available}px`;
      rtlRoot.style.width = `${available}px`;
      const ltrReader = createReader(ltrRoot);
      const rtlReader = createReader(rtlRoot);
      await document.fonts.ready;

      const s = available / 2000; // 2-page spread width = 2000px
      const rel = (el: Element, stage: Element) => {
        const b = el.getBoundingClientRect();
        const o = stage.getBoundingClientRect();
        return {
          x: (b.left - o.left) / s,
          y: (b.top - o.top) / s,
          w: b.width / s,
          h: b.height / s,
        };
      };

      const ltrLeft = document.querySelector<HTMLElement>('#ltr-left')!;
      const ltrRight = document.querySelector<HTMLElement>('#ltr-right')!;
      const gridBleedLeft = rel(document.querySelector('#grid-bleed-left')!, ltrLeft);
      const gridTR = rel(document.querySelector('#grid-tr')!, ltrLeft);
      const gridBL = rel(document.querySelector('#grid-bl')!, ltrLeft);

      const cutsBleedRight = rel(document.querySelector('#cuts-bleed-right')!, ltrRight);
      const cutsBL = rel(document.querySelector('#cuts-bl')!, ltrRight);
      const cutsBR = rel(document.querySelector('#cuts-br')!, ltrRight);

      const circlePath = document.querySelector('#panel-circle .enc-panel-frame path')?.getAttribute('d') ?? '';
      const roundedPath = document.querySelector('#panel-rounded .enc-panel-frame path')?.getAttribute('d') ?? '';
      const circleBreakout = document.querySelector<HTMLElement>('#circle-breakout')!;
      const circleHoisted = circleBreakout.parentElement?.id === 'curved-band';

      // RTL spread: first page sits on physical right (inner=left=14, outer=right=52); second on physical left (outer=left=52, inner=right=14)
      const rtlFirst = document.querySelector<HTMLElement>('#rtl-first-right')!;
      const rtlSecond = document.querySelector<HTMLElement>('#rtl-second-left')!;
      const rtlP1 = rel(document.querySelector('#rtl-p1')!, rtlFirst);
      const rtlP2 = rel(document.querySelector('#rtl-p2')!, rtlSecond);

      // Navigate to true 2x spread in LTR reader to verify outer margins (56px both sides) and ellipse/custom inset frames
      ltrReader.next();
      const trueSpread = document.querySelector<HTMLElement>('#true-spread-shapes')!;
      const trueEllipse = rel(document.querySelector('#true-ellipse')!, trueSpread);
      const trueInset = rel(document.querySelector('#true-inset')!, trueSpread);
      const ellipsePath = document.querySelector('#true-ellipse .enc-panel-frame path')?.getAttribute('d') ?? '';
      const insetPath = document.querySelector('#true-inset .enc-panel-frame path')?.getAttribute('d') ?? '';

      // Switching LTR reader to continuous removes data-enc-spread-side and reverts to symmetric --enc-page-margin: 40px
      ltrReader.setMode('continuous');
      const continuousPadLeft = Number.parseFloat(getComputedStyle(ltrLeft).paddingLeft);
      const continuousPadRight = Number.parseFloat(getComputedStyle(ltrLeft).paddingRight);
      const spreadSideRemoved = !ltrLeft.hasAttribute('data-enc-spread-side');

      rtlReader.destroy();
      ltrReader.destroy();

      return {
        gridBleedLeft,
        gridTR,
        gridBL,
        cutsBleedRight,
        cutsBL,
        cutsBR,
        circlePath,
        roundedPath,
        circleHoisted,
        rtlP1,
        rtlP2,
        trueEllipseX: trueEllipse.x,
        trueInsetRight: trueInset.x + trueInset.w,
        ellipsePath,
        insetPath,
        continuousPadLeft,
        continuousPadRight,
        spreadSideRemoved,
      };
    }, width);

    // LTR left page: outer-left = 56px, inner-right = 16px, usable width = 928px.
    // #grid-bleed-left punches 56px left to x = 0 while keeping 12px inline gutter before #grid-tr!
    expect(outcome.gridBleedLeft.x).toBeCloseTo(0, 1);
    expect(outcome.gridTR.x - (outcome.gridBleedLeft.x + outcome.gridBleedLeft.w)).toBeCloseTo(12, 1);
    // Block gutter is 36px, safe bottom-left stays at x = 56px
    expect(outcome.gridBL.x).toBeCloseTo(56, 1);
    expect(outcome.gridBL.y - (outcome.gridBleedLeft.y + outcome.gridBleedLeft.h)).toBeCloseTo(36, 1);

    // LTR right page: inner-left = 16px, outer-right = 56px -> #cuts-bleed-right reaches x + w = 1000!
    expect(outcome.cutsBleedRight.x).toBeCloseTo(16, 1);
    expect(outcome.cutsBleedRight.x + outcome.cutsBleedRight.w).toBeCloseTo(1000, 1);
    // Anisotropic planar cuts: vertical seam uses 12px inline gutter; horizontal seam uses 36px block gutter!
    expect(outcome.cutsBR.x - (outcome.cutsBL.x + outcome.cutsBL.w)).toBeCloseTo(12, 1);
    expect(outcome.cutsBL.y - (outcome.cutsBleedRight.y + outcome.cutsBleedRight.h)).toBeCloseTo(36, 1);

    // Curved SVG frames emit arc commands (`A...`) and breakout escapes circle panel
    expect(outcome.circlePath).toContain('A');
    expect(outcome.roundedPath).toContain('A36.00,36.00');
    expect(outcome.ellipsePath).toContain('A');
    expect(outcome.insetPath).toContain('A28.00,28.00');
    expect(outcome.circleHoisted).toBe(true);

    // RTL spread mirrors spine/outer margins accurately
    expect(outcome.rtlP1.x).toBeCloseTo(14, 1);
    expect(outcome.rtlP1.w).toBeCloseTo(1000 - 14 - 52, 1);
    expect(outcome.rtlP2.x).toBeCloseTo(52, 1);
    expect(outcome.rtlP2.w).toBeCloseTo(1000 - 52 - 14, 1);

    // True 2x spread uses --enc-page-margin-outer (56px) on both outer edges
    expect(outcome.trueEllipseX).toBeCloseTo(56, 1);
    expect(outcome.trueInsetRight).toBeCloseTo(2000 - 56, 1);

    // Continuous mode reverts to uniform --enc-page-margin (40px)
    expect(outcome.continuousPadLeft).toBeCloseTo(40, 1);
    expect(outcome.continuousPadRight).toBeCloseTo(40, 1);
    expect(outcome.spreadSideRemoved).toBe(true);
  });
}

test('gutters-shapes fixture restores exact DOM on destroy', async ({ page }) => {
  await page.goto(fixture);
  const restored = await page.evaluate(async () => {
    const root = document.querySelector<HTMLElement>('#ltr-spread-reader')!;
    const original = root.outerHTML;
    const entry = '/reader.ts';
    const { createReader } = await import(entry);
    const reader = createReader(root);
    reader.destroy();
    return root.outerHTML === original;
  });
  expect(restored).toBe(true);
});
