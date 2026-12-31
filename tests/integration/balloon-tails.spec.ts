import { expect, test } from '@playwright/test';

const fixture = 'http://127.0.0.1:4175/tails.html';

for (const width of [1000, 600, 400]) {
  test(`single, multi-tail, thought and rotated-breakout tails land on authored targets at ${width}px`, async ({ page }) => {
    await page.goto(fixture);
    await page.evaluate(async (readerWidth) => {
      const root = document.querySelector<HTMLElement>('#tails')!;
      root.style.width = `${readerWidth}px`;
      const entry = '/tails.ts';
      const { reader } = await import(entry);
      reader.refresh();
      await document.fonts.ready;
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    }, width);

    const data = await page.evaluate(async () => {
      const entry = '/tails.ts';
      const { warnings } = await import(entry);
      const screenCenter = (selector: string) => {
        const rect = document.querySelector<HTMLElement>(selector)!.getBoundingClientRect();
        return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      };
      // Check that the rendered SVG path passes within tolerance of the target anchor in screen space.
      const minDistanceToAnchor = (balloonSelector: string, anchorSelector: string) => {
        const svg = document.querySelector<SVGSVGElement>(`${balloonSelector} > svg.enc-balloon-shape`)!;
        const path = svg.querySelector<SVGPathElement>('path')!;
        const ctm = path.getScreenCTM()!;
        const anchor = screenCenter(anchorSelector);
        const total = path.getTotalLength();
        let best = Infinity;
        const steps = 400;
        for (let i = 0; i <= steps; i++) {
          const p = path.getPointAtLength((total * i) / steps);
          const sp = new DOMPoint(p.x, p.y).matrixTransform(ctm);
          const d = Math.hypot(sp.x - anchor.x, sp.y - anchor.y);
          if (d < best) best = d;
        }
        return best;
      };
      const pathMeta = (selector: string) => {
        const svg = document.querySelector<SVGSVGElement>(`${selector} > svg.enc-balloon-shape`)!;
        const d = svg.querySelector('path')!.getAttribute('d') ?? '';
        return {
          shape: svg.dataset.encShape,
          tails: svg.dataset.encTails,
          subpaths: (d.match(/\bM/g) ?? []).length,
          closes: (d.match(/Z\b/g) ?? []).length,
          dash: getComputedStyle(svg).strokeDasharray,
        };
      };
      return {
        warnings: warnings.length,
        local: pathMeta('#b-local'),
        whisper: pathMeta('#b-whisper'),
        thought: pathMeta('#b-thought'),
        shout: pathMeta('#b-shout'),
        multi: pathMeta('#b-multi'),
        rotLocal: pathMeta('#b-rot-local'),
        rotBreakout: pathMeta('#b-rot-breakout'),
        crossRot: pathMeta('#b-cross-rot'),
        breakoutParent: document.querySelector('#b-rot-breakout')!.parentElement!.id,
        distances: {
          local: minDistanceToAnchor('#b-local', '#ref-p1-local'),
          multiLeft: minDistanceToAnchor('#b-multi', '#ref-p1-multi'),
          multiRight: minDistanceToAnchor('#b-multi', '#ref-p2-multi'),
          rotLocal: minDistanceToAnchor('#b-rot-local', '#ref-p3-local'),
          rotBreakout: minDistanceToAnchor('#b-rot-breakout', '#ref-p3-breakout'),
          crossRot: minDistanceToAnchor('#b-cross-rot', '#ref-p4-cross'),
        },
      };
    });

    expect(data.warnings).toBe(0);
    // Ordinary auto-shape balloon with data-enc-tail renders a seamless oval + curved tail.
    expect(data.local).toMatchObject({ shape: 'oval', tails: '1', subpaths: 1, closes: 1 });
    // Whisper keeps dashed stroke and translucent fill in one continuous closed subpath.
    expect(data.whisper).toMatchObject({ shape: 'rounded-rectangle', tails: '1', subpaths: 1, closes: 1, dash: '8px, 6px' });
    // Thought balloon keeps its closed body plus detached trailing circles.
    expect(data.thought.shape).toBe('cloud');
    expect(data.thought.tails).toBe('1');
    expect(data.thought.subpaths).toBeGreaterThanOrEqual(3);
    // Shout, multi-tail, rotated local, hoisted breakout and cross-rotated all share one closed subpath.
    expect(data.shout).toMatchObject({ shape: 'burst', tails: '1', subpaths: 1, closes: 1 });
    expect(data.multi).toMatchObject({ shape: 'oval', tails: '2', subpaths: 1, closes: 1 });
    expect(data.rotLocal).toMatchObject({ shape: 'angular', tails: '1', subpaths: 1, closes: 1 });
    expect(data.rotBreakout).toMatchObject({ shape: 'oval', tails: '1', subpaths: 1, closes: 1 });
    expect(data.crossRot).toMatchObject({ shape: 'capsule', tails: '1', subpaths: 1, closes: 1 });
    // Nested breakout in rotated #p3 was hoisted to the stage while retaining #p3-local targeting.
    expect(data.breakoutParent).toBe('tails-stage');
    for (const [name, distance] of Object.entries(data.distances)) {
      expect(distance, `Tail tip drift for ${name} at ${width}px`).toBeLessThan(3);
    }
  });
}

test('invalid or impossible tail targets warn without bubbling, recover on refresh and tear down cleanly', async ({ page }) => {
  await page.goto(fixture);
  const result = await page.evaluate(async () => {
    const entry = '/tails.ts';
    const { createReader, reader } = await import(entry);
    const root = document.querySelector<HTMLElement>('#tails')!;
    let bubbled = false;
    document.body.addEventListener('enc:composition-warning', () => { bubbled = true; });
    const reasons: string[] = [];
    root.addEventListener('enc:composition-warning', (event) => {
      reasons.push((event as CustomEvent<{ reason: string }>).detail.reason);
    });

    const local = document.querySelector<HTMLElement>('#b-local')!;
    // Malformed / missing panel target emits once and deduplicates across refreshes.
    local.dataset.encTail = 'missing:50,50';
    reader.refresh();
    await new Promise((resolve) => requestAnimationFrame(resolve));
    reader.refresh();
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const afterMissing = [...reasons];
    const tailsWhenInvalid = local.querySelector<SVGSVGElement>('svg')!.dataset.encTails ?? null;

    // Fixing recovers; then an inside-balloon target triggers a fresh warning.
    local.dataset.encTail = '76,78';
    reader.refresh();
    await new Promise((resolve) => requestAnimationFrame(resolve));
    local.dataset.encTail = '25,15';
    reader.refresh();
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const afterInside = [...reasons];

    // Removing data-enc-tail from an auto-shape balloon removes its tail while keeping its SVG oval silhouette.
    delete local.dataset.encTail;
    reader.refresh();
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const autoReverted = !local.querySelector('svg')!.hasAttribute('data-enc-tails') && local.hasAttribute('data-enc-outlined');

    // Exact teardown check.
    local.dataset.encTail = '76,78';
    reader.destroy();
    const original = root.outerHTML;
    const second = createReader(root);
    second.refresh();
    second.destroy();
    second.destroy();
    return {
      bubbled,
      afterMissing,
      tailsWhenInvalid,
      afterInside,
      autoReverted,
      exactTeardown: root.outerHTML === original,
      generated: root.querySelectorAll('[data-enc-generated]').length,
    };
  });

  expect(result).toEqual({
    bubbled: false,
    afterMissing: ['invalid-tail-target'],
    tailsWhenInvalid: null,
    afterInside: ['invalid-tail-target', 'invalid-tail-target'],
    autoReverted: true,
    exactTeardown: true,
    generated: 0,
  });
});

test('Lettering Lab tails workbench controls and multi-tail scene work on mobile', async ({ page }) => {
  await page.goto('/labs/lettering/');
  const study = page.locator('[data-tail-study]');
  const balloon = study.locator('[data-tail-balloon]');
  await expect(balloon.locator('svg.enc-balloon-shape')).toHaveAttribute('data-enc-tails', '1');
  const initialPath = await balloon.locator('path').getAttribute('d');

  await study.getByRole('combobox', { name: 'Shape', exact: true }).selectOption('burst');
  await expect(balloon.locator('svg.enc-balloon-shape')).toHaveAttribute('data-enc-shape', 'burst');
  await expect.poll(() => balloon.locator('path').getAttribute('d')).not.toBe(initialPath);

  await study.getByRole('combobox', { name: 'Target preset', exact: true }).selectOption('50,10');
  await expect(balloon).toHaveAttribute('data-enc-tail', '50,10');
  await study.getByRole('combobox', { name: 'Target preset', exact: true }).selectOption('22,86');
  await expect(balloon).toHaveAttribute('data-enc-tail', '22,86');

  const padInline = study.getByLabel('Horizontal padding', { exact: true });
  await padInline.focus();
  await padInline.press('End');
  await expect(balloon).toHaveCSS('padding-left', '96px');

  await study.getByRole('combobox', { name: 'Tail style', exact: true }).selectOption('thought');
  await expect.poll(async () => ((await balloon.locator('path').getAttribute('d'))?.match(/\bM/g) ?? []).length)
    .toBeGreaterThanOrEqual(3);

  await study.getByLabel('Translucent fill (inspect seam)', { exact: true }).check();
  await expect(balloon).toHaveAttribute('data-tail-translucent', '');

  // Second specimen proves multi-tail, thought trail and rotated breakout together.
  await expect(page.locator('.tail-scene-shared > svg.enc-balloon-shape')).toHaveAttribute('data-enc-tails', '2');
  await expect(page.locator('.tail-scene-thought > svg.enc-balloon-shape')).toHaveAttribute('data-enc-tails', '1');
  await expect(page.locator('.tail-scene-breakout > svg.enc-balloon-shape')).toHaveAttribute('data-enc-tails', '1');

  await page.setViewportSize({ width: 375, height: 812 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});
