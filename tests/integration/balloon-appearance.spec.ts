import { expect, test } from '@playwright/test';

const fixture = 'http://127.0.0.1:4175/balloon-appearance.html';

for (const width of [1000, 600, 400]) {
  test(`automatic contour wrapping and public balloon appearance tokens hold at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width: 1200, height: 1400 });
    await page.goto(fixture);
    const outcome = await page.evaluate(async (available) => {
      const entry = '/reader.ts';
      const { createReader } = await import(entry);
      const root = document.querySelector<HTMLElement>('#balloon-appearance-reader')!;
      root.style.width = `${available}px`;
      const original = root.outerHTML;
      const reader = createReader(root);
      await document.fonts.ready;
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));

      // Measure rendered line widths inside a balloon by walking word ranges.
      const lineWidthsOf = (balloon: HTMLElement): number[] => {
        const walker = document.createTreeWalker(balloon, NodeFilter.SHOW_TEXT);
        const charRects: DOMRect[] = [];
        let node = walker.nextNode();
        while (node) {
          const text = node.textContent ?? '';
          for (let i = 0; i < text.length; i++) {
            if (/\s/.test(text[i]!)) continue;
            const range = document.createRange();
            range.setStart(node, i);
            range.setEnd(node, i + 1);
            const r = range.getBoundingClientRect();
            if (r.width > 0 && r.height > 0) charRects.push(r);
          }
          node = walker.nextNode();
        }
        const lines: { top: number; left: number; right: number }[] = [];
        for (const r of charRects) {
          const existing = lines.find((l) => Math.abs(l.top - r.top) < r.height * 0.5);
          if (existing) {
            existing.left = Math.min(existing.left, r.left);
            existing.right = Math.max(existing.right, r.right);
          } else {
            lines.push({ top: r.top, left: r.left, right: r.right });
          }
        }
        lines.sort((a, b) => a.top - b.top);
        return lines.map((l) => l.right - l.left);
      };

      const ovalContoured = document.querySelector<HTMLElement>('#oval-contoured')!;
      const ovalBox = document.querySelector<HTMLElement>('#oval-box-optout')!;
      const cloudContoured = document.querySelector<HTMLElement>('#cloud-contoured')!;
      const burstContoured = document.querySelector<HTMLElement>('#burst-contoured')!;
      const plainValign = document.querySelector<HTMLElement>('#plain-shadow-valign')!;
      const singleLine = document.querySelector<HTMLElement>('#single-line-oval')!;

      const ovalLines = lineWidthsOf(ovalContoured);
      const ovalSvg = ovalContoured.querySelector<SVGSVGElement>('svg.enc-balloon-shape')!;
      const ovalSvgStyle = getComputedStyle(ovalSvg);
      const ovalBoxStyle = getComputedStyle(ovalContoured);

      const plainStyle = getComputedStyle(plainValign);
      const plainEm = plainValign.querySelector('em')!.getBoundingClientRect();
      const plainLink = plainValign.querySelector('a')!.getBoundingClientRect();
      // Inline em and link share the same line or flow inline (not flex-column stacked on every node).
      const plainBox = plainValign.getBoundingClientRect();
      const firstLine = lineWidthsOf(plainValign);

      const status = {
        ovalContouredAttr: ovalContoured.hasAttribute('data-enc-contoured'),
        ovalBoxAttr: ovalBox.hasAttribute('data-enc-contoured'),
        cloudContouredAttr: cloudContoured.hasAttribute('data-enc-contoured'),
        burstContouredAttr: burstContoured.hasAttribute('data-enc-contoured'),
        singleLineContouredAttr: singleLine.hasAttribute('data-enc-contoured'),
        ovalLineCount: ovalLines.length,
        ovalFirstWidth: ovalLines[0] ?? 0,
        ovalMaxMidWidth: Math.max(...ovalLines.slice(1, -1)),
        ovalLastWidth: ovalLines[ovalLines.length - 1] ?? 0,
        svgFilter: ovalSvgStyle.filter,
        svgFillOpacity: Number.parseFloat(ovalSvgStyle.fillOpacity),
        outlinedBoxShadow: ovalBoxStyle.boxShadow,
        plainBoxShadow: plainStyle.boxShadow,
        plainTextAlign: plainStyle.textAlign,
        plainAlignContent: plainStyle.alignContent,
        plainCenteredTopOffset: (plainEm.top - plainBox.top) / plainBox.height,
        inlinePreserved: firstLine.length <= 3 && plainLink.width > 0,
      };

      reader.destroy();
      return { ...status, restored: root.outerHTML === original };
    }, width);

    expect(outcome.ovalContouredAttr).toBe(true);
    expect(outcome.ovalBoxAttr).toBe(false);
    expect(outcome.cloudContouredAttr).toBe(true);
    expect(outcome.burstContouredAttr).toBe(true);
    expect(outcome.singleLineContouredAttr).toBe(false);

    // Contoured multi-line oval wraps wider across the middle than at the top arc
    expect(outcome.ovalLineCount).toBeGreaterThanOrEqual(4);
    expect(outcome.ovalMaxMidWidth).toBeGreaterThan(outcome.ovalFirstWidth * 1.12);

    // Outlined balloon moves shadow to SVG drop-shadow() and suppresses rectangular box-shadow
    expect(outcome.svgFilter).toContain('drop-shadow');
    expect(outcome.svgFillOpacity).toBeCloseTo(0.85, 2);
    expect(outcome.outlinedBoxShadow).toBe('none');

    // Plain unoutlined balloon keeps CSS box-shadow, left text-align, and block vertical centering
    expect(outcome.plainBoxShadow).not.toBe('none');
    expect(outcome.plainTextAlign).toBe('left');
    expect(outcome.plainAlignContent).toBe('center');
    expect(outcome.plainCenteredTopOffset).toBeGreaterThan(0.18);
    expect(outcome.inlinePreserved).toBe(true);
    expect(outcome.restored).toBe(true);
  });
}

test('balloon hover defaults scale from the stem tip, honor reduced motion and tear down cleanly', async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 800 });
  await page.goto('/labs/motion/#hover-reading');
  await page.waitForFunction(() => Boolean(document.querySelector('[data-hover-reader] svg.enc-balloon-shape')));

  const stemmed = page.locator('[data-hover-reader] .hover-study-panel-a .enc-balloon').first();
  const group = page.locator('[data-hover-reader] .enc-balloon-group').first();

  const before = await page.evaluate(() => {
    const reader = document.querySelector<HTMLElement>('[data-hover-reader]')!;
    const b = reader.querySelector<HTMLElement>('.hover-study-panel-a .enc-balloon')!;
    const g = reader.querySelector<HTMLElement>('.enc-balloon-group')!;
    const bs = getComputedStyle(b);
    const gs = getComputedStyle(g);
    return {
      balloonOrigin: b.style.getPropertyValue('--_enc-balloon-hover-origin').trim(),
      balloonComputedOrigin: bs.transformOrigin,
      balloonHeight: b.offsetHeight,
      balloonDuration: bs.transitionDuration,
      groupOrigin: g.style.getPropertyValue('--_enc-balloon-hover-origin').trim(),
      groupHeight: g.offsetHeight,
      groupComputedOrigin: gs.transformOrigin,
    };
  });

  // Both stem tips project below their bottom edges (y > offsetHeight)
  expect(before.balloonOrigin).toMatch(/^\d+\.\d+px \d+\.\d+px$/);
  expect(Number.parseFloat(before.balloonOrigin.split(' ')[1]!)).toBeGreaterThan(before.balloonHeight);
  expect(before.balloonComputedOrigin).toBe(before.balloonOrigin.replace(/\.0px/g, 'px'));
  expect(before.balloonDuration).toBe('0.28s, 0.28s');

  expect(before.groupOrigin).toMatch(/^\d+\.\d+px \d+\.\d+px$/);
  expect(Number.parseFloat(before.groupOrigin.split(' ')[1]!)).toBeGreaterThan(before.groupHeight);
  expect(before.groupComputedOrigin).toBe(before.groupOrigin.replace(/\.0px/g, 'px'));

  await stemmed.hover();
  await expect.poll(() => stemmed.evaluate((el) => {
    const s = getComputedStyle(el);
    return { scale: s.scale, hasShadow: s.filter.includes('drop-shadow'), zIndex: s.zIndex };
  })).toEqual({ scale: '1.05', hasShadow: true, zIndex: '3001' });

  // A balloon with an active reveal effect (e.g. "Stock motion!" rise) still keeps its 280ms hover transitions
  const riseBalloon = page.locator('.fx-study-balloon');
  await riseBalloon.scrollIntoViewIfNeeded();
  await expect(riseBalloon).toHaveAttribute('data-enc-effect-state', 'active');
  const riseHover = await riseBalloon.evaluate((el) => {
    const s = getComputedStyle(el);
    return { properties: s.transitionProperty, durations: s.transitionDuration };
  });
  expect(riseHover.properties).toContain('scale');
  expect(riseHover.properties).toContain('filter');
  expect(riseHover.durations).toContain('0.28s');

  // Reduced motion suppresses hover scale and lift shadow
  await page.getByRole('button', { name: 'Simulate reduced hover' }).click();
  await group.locator('p').first().hover();
  const reduced = await group.evaluate((el) => {
    const s = getComputedStyle(el);
    return { scale: s.scale, filter: s.filter };
  });
  expect(reduced.scale).toBe('none');
  expect(reduced.filter).toBe('none');
});

test('armed groups ignore hover and completed pop and flash reveals release hover timing', async ({ page }) => {
  await page.goto('http://127.0.0.1:4175/host.html');
  await page.evaluate(() => {
    const book = document.querySelector('article')!;
    book.innerHTML = `<section class="enc-page" style="--enc-page-height: 600px">
      <div class="enc-balloon-group" data-enc-effect="pop" data-enc-trigger="manual"
        style="--enc-effect-duration: 60ms; --enc-effect-delay: 100ms"><p>Grouped</p><p>Again</p></div>
      <p class="enc-balloon" data-enc-effect="flash" data-enc-trigger="manual"
        style="--enc-balloon-x: 50%; --enc-balloon-y: 60%; --enc-effect-duration: 60ms; --enc-effect-delay: 100ms; --enc-balloon-shadow: 1px 2px 3px black">Flash</p>
    </section>`;
    window.mountBook();
  });
  const group = page.locator('.enc-balloon-group');
  await group.locator('p').first().hover();
  await expect(group).toHaveCSS('filter', 'none');
  await expect(group).toHaveCSS('z-index', '3000');
  await page.mouse.move(0, 0);
  await page.evaluate(async () => {
    const elements = [...document.querySelectorAll('[data-enc-effect]')];
    for (const element of elements) window.embedded.triggerEffect(element);
    await Promise.all(elements.flatMap(element => element.getAnimations().map(animation => animation.finished)));
  });
  for (const preset of ['pop', 'flash']) {
    const el = page.locator(`[data-enc-effect="${preset}"]`);
    await (preset === 'pop' ? el.locator('p').first() : el).hover();
    await expect(el).toHaveCSS('z-index', '3001');
    await expect(el).toHaveCSS('transition-duration', '0.28s, 0.28s');
    await expect(el).toHaveCSS('transition-delay', '0s, 0s');
    await expect(el.locator('svg')).toHaveCSS('filter', 'none');
  }
});
