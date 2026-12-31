import { expect, test } from '@playwright/test';

const fixture = 'http://127.0.0.1:4175/compound.html';

for (const width of [1000, 600, 400]) {
  test(`merged, bridged, chained and rotated compound balloons render seamless outlines at ${width}px`, async ({ page }) => {
    await page.goto(fixture);
    await page.evaluate(async (readerWidth) => {
      const root = document.querySelector<HTMLElement>('#compound')!;
      root.style.width = `${readerWidth}px`;
      const entry = '/compound.ts';
      const { reader } = await import(entry);
      reader.refresh();
      await document.fonts.ready;
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    }, width);

    const data = await page.evaluate(async () => {
      const entry = '/compound.ts';
      const { warnings } = await import(entry);
      const screenCenter = (selector: string) => {
        const rect = document.querySelector<HTMLElement>(selector)!.getBoundingClientRect();
        return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      };
      const minDistanceToAnchor = (anchorBalloon: string, refSelector: string) => {
        const svg = document.querySelector<SVGSVGElement>(`${anchorBalloon} > svg.enc-balloon-shape`)!;
        const path = svg.querySelector<SVGPathElement>('path')!;
        const ctm = path.getScreenCTM()!;
        const anchor = screenCenter(refSelector);
        const total = path.getTotalLength();
        let best = Infinity;
        for (let i = 0; i <= 500; i++) {
          const p = path.getPointAtLength((total * i) / 500);
          const sp = new DOMPoint(p.x, p.y).matrixTransform(ctm);
          const d = Math.hypot(sp.x - anchor.x, sp.y - anchor.y);
          if (d < best) best = d;
        }
        return best;
      };
      const groupMeta = (anchorSelector: string, followers: string[]) => {
        const anchor = document.querySelector<HTMLElement>(anchorSelector)!;
        const svg = anchor.querySelector<SVGSVGElement>(':scope > svg.enc-balloon-shape')!;
        const d = svg.querySelector('path')!.getAttribute('d') ?? '';
        const followerStates = followers.map((sel) => {
          const el = document.querySelector<HTMLElement>(sel)!;
          return { outlined: el.hasAttribute('data-enc-outlined'), svgs: el.querySelectorAll(':scope > svg').length };
        });
        return {
          compound: svg.dataset.encCompound,
          tails: svg.dataset.encTails,
          subpaths: (d.match(/\bM/g) ?? []).length,
          closes: (d.match(/Z\b/g) ?? []).length,
          dash: getComputedStyle(svg).strokeDasharray,
          followers: followerStates,
        };
      };
      return {
        warnings: warnings.length,
        merged: groupMeta('#m1', ['#m2']),
        bridged: groupMeta('#br1', ['#br2']),
        chain: groupMeta('#c1', ['#c2', '#c3']),
        rotated: groupMeta('#r1', ['#r2']),
        distances: {
          merged: minDistanceToAnchor('#m1', '#ref-m2'),
          bridged: minDistanceToAnchor('#br1', '#ref-br1'),
          chain: minDistanceToAnchor('#c1', '#ref-c3'),
          rotated: minDistanceToAnchor('#r1', '#ref-r2'),
        },
      };
    });

    expect(data.warnings).toBe(0);
    expect(data.merged).toMatchObject({
      compound: '2', tails: '1', subpaths: 1, closes: 1,
      followers: [{ outlined: true, svgs: 0 }],
    });
    expect(data.bridged).toMatchObject({
      compound: '2', tails: '1', subpaths: 1, closes: 1, dash: '8px, 6px',
      followers: [{ outlined: true, svgs: 0 }],
    });
    expect(data.chain).toMatchObject({
      compound: '3', tails: '1', subpaths: 1, closes: 1,
      followers: [{ outlined: true, svgs: 0 }, { outlined: true, svgs: 0 }],
    });
    expect(data.rotated).toMatchObject({
      compound: '2', tails: '1', subpaths: 1, closes: 1,
      followers: [{ outlined: true, svgs: 0 }],
    });
    for (const [name, distance] of Object.entries(data.distances)) {
      expect(distance, `Compound tail tip drift for ${name} at ${width}px`).toBeLessThan(3);
    }
  });
}

test('invalid connections emit deduplicated warnings, disconnecting restores individual outlines and teardown is exact', async ({ page }) => {
  await page.goto(fixture);
  const result = await page.evaluate(async () => {
    const entry = '/compound.ts';
    const { createReader, reader } = await import(entry);
    const root = document.querySelector<HTMLElement>('#compound')!;
    const reasons: string[] = [];
    root.addEventListener('enc:composition-warning', (event) => {
      reasons.push((event as CustomEvent<{ reason: string }>).detail.reason);
    });

    const m2 = document.querySelector<HTMLElement>('#m2')!;
    // Cross-panel connection (cp1 -> cp2) emits invalid-balloon-connection once and falls back safely.
    m2.dataset.encConnect = 'br1';
    reader.refresh();
    await new Promise((resolve) => requestAnimationFrame(resolve));
    reader.refresh();
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const afterCrossPanel = [...reasons];
    const separatedSvgs = [
      document.querySelector('#m1')!.querySelectorAll(':scope > svg').length,
      m2.querySelectorAll(':scope > svg').length,
    ];

    // Disconnecting completely recovers cleanly.
    delete m2.dataset.encConnect;
    reader.refresh();
    await new Promise((resolve) => requestAnimationFrame(resolve));

    // Unknown ID triggers a fresh warning.
    m2.dataset.encConnect = 'does-not-exist';
    reader.refresh();
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const afterUnknown = [...reasons];

    // Restore valid connection and verify exact teardown.
    m2.dataset.encConnect = 'm1';
    reader.refresh();
    await new Promise((resolve) => requestAnimationFrame(resolve));
    reader.destroy();
    const original = root.outerHTML;
    const second = createReader(root);
    second.refresh();
    second.destroy();
    second.destroy();
    return {
      afterCrossPanel,
      separatedSvgs,
      afterUnknown,
      exactTeardown: root.outerHTML === original,
      generated: root.querySelectorAll('[data-enc-generated]').length,
    };
  });

  expect(result).toEqual({
    afterCrossPanel: ['invalid-balloon-connection'],
    separatedSvgs: [1, 1],
    afterUnknown: ['invalid-balloon-connection', 'invalid-balloon-connection'],
    exactTeardown: true,
    generated: 0,
  });
});

test('Lettering Lab compound workbench transitions between fused and bridged modes on mobile', async ({ page }) => {
  await page.goto('/labs/lettering/');
  const study = page.locator('[data-compound-study]');
  const anchor = study.locator('[data-compound-a]');
  const follower = study.locator('[data-compound-b]');
  await expect(anchor.locator(':scope > svg.enc-balloon-shape')).toHaveAttribute('data-enc-compound', '2');
  await expect(follower.locator(':scope > svg.enc-balloon-shape')).toHaveCount(0);
  const mergedPath = await anchor.locator('path').getAttribute('d');

  // Slide separation to max (+90px) -> bridged mode with one continuous outline.
  const gap = study.getByLabel('Separation', { exact: true });
  await gap.focus();
  await gap.press('End');
  await expect.poll(() => anchor.locator('path').getAttribute('d')).not.toBe(mergedPath);
  await expect.poll(async () => ((await anchor.locator('path').getAttribute('d'))?.match(/\bM/g) ?? []).length).toBe(1);

  await study.getByRole('combobox', { name: 'Voice', exact: true }).selectOption('whisper');
  await expect(anchor.locator(':scope > svg.enc-balloon-shape')).toHaveCSS('stroke-dasharray', '8px, 6px');

  // Second specimen proves 3-balloon chain and rotated whisper bridge.
  await expect(page.locator('#cg-a > svg.enc-balloon-shape')).toHaveAttribute('data-enc-compound', '3');
  await expect(page.locator('#cg-ra > svg.enc-balloon-shape')).toHaveAttribute('data-enc-compound', '2');

  await page.setViewportSize({ width: 375, height: 812 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});
