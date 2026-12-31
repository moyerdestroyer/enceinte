import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const measurementFixture = 'http://127.0.0.1:4175/measurement.html';
const shapes = ['oval', 'rounded-rectangle', 'capsule', 'cloud', 'burst', 'angular'] as const;

async function loadFixtureReaderImports(page: Page) {
  await page.goto(measurementFixture);
  await expect(page.locator('#measurement')).toHaveAttribute('data-enc-enhanced', '');
}

test('measureLettering verifies plain fixed-height balloons across all six shapes and detects overflow', async ({ page }) => {
  await loadFixtureReaderImports(page);
  const results = await page.evaluate(async ({ shapes }) => {
    const entry = '/measurement.ts';
    const { measureLettering, createReader } = await import(entry);
    const out: Array<Record<string, unknown>> = [];
    const copies = [
      { name: 'short', html: 'Hi.' },
      { name: 'emphasis', html: 'Normal words with <em>italic emphasis</em> and <strong>bold heavy emphasis</strong> mixed together to wrap cleanly.' },
      { name: 'hard-breaks', html: 'First line<br>Second line<br><strong>Third line</strong>' },
      { name: 'empty-line-break', html: 'First<br><br>Last' },
    ];
    for (const fit of ['box', 'auto']) {
      for (const copy of copies) {
        const root = document.createElement('div');
        root.className = 'enc-reader';
        root.style.width = '1000px';
        const stages = shapes.map((shape) =>
          `<section class="enc-page" style="--enc-page-height: 260px"><div class="enc-balloon enc-balloon--shape-${shape}" data-shape="${shape}" style="--enc-balloon-x: 20px; --enc-balloon-y: 20px; --enc-balloon-width: 300px; --enc-balloon-height: 210px; --enc-balloon-fit: ${fit}">${copy.html}</div></section>`,
        ).join('');
        root.innerHTML = `<article class="enc-book" lang="en">${stages}</article>`;
        document.body.append(root);
        const reader = createReader(root);
        await document.fonts.ready;
        reader.refresh();
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        for (const shape of shapes) {
          const balloon = root.querySelector<HTMLElement>(`[data-shape="${shape}"]`)!;
          const snapshot = balloon.outerHTML;
          const result = await measureLettering(balloon, { minWidth: 220, maxWidth: 600 });
          out.push({
            fit, copy: copy.name, shape,
            status: result.status, backend: result.backend, verified: result.verified, reason: result.reason,
            predLines: result.predicted?.lineCount,
            suggestionInRange: result.suggestion ? result.suggestion.width >= 220 && result.suggestion.width <= 600 : true,
            unchanged: balloon.outerHTML === snapshot,
          });
        }
        reader.destroy();
        root.remove();
      }
    }

    for (const shape of shapes) {
      const root = document.createElement('div');
      root.className = 'enc-reader';
      root.style.width = '1000px';
      root.innerHTML = `<article class="enc-book" lang="en"><section class="enc-page" style="--enc-page-height: 500px"><div class="enc-balloon enc-balloon--shape-${shape}" style="--enc-balloon-width: 220px; --enc-balloon-height: 80px; --enc-balloon-fit: box">${'Overflowing copy that cannot fit in this tiny box at all. '.repeat(6)}</div></section></article>`;
      document.body.append(root);
      const reader = createReader(root);
      await document.fonts.ready;
      reader.refresh();
      const balloon = root.querySelector<HTMLElement>('.enc-balloon')!;
      const result = await measureLettering(balloon);
      out.push({ fit: 'overflow-check', copy: 'overflow', shape, status: result.status, suggestion: result.suggestion });
      reader.destroy();
      root.remove();
    }
    return out;
  }, { shapes });

  const fits = results.filter((r) => r.fit !== 'overflow-check');
  expect(fits).toHaveLength(48);
  for (const row of fits) {
    expect(row, JSON.stringify(row)).toMatchObject({ status: 'fits', verified: true, unchanged: true, suggestionInRange: true });
    expect(row.suggestion, JSON.stringify(row)).not.toBeNull();
  }
  for (const row of fits.filter((r) => r.fit === 'box')) {
    expect(row, JSON.stringify(row)).toMatchObject({ backend: 'pretext', reason: null });
  }
  for (const row of results.filter((r) => r.fit === 'overflow-check')) {
    expect(row, JSON.stringify(row)).toMatchObject({ status: 'overflow', suggestion: null });
  }
});

test('box fit can report fits while glyphs cross curved edges; contour fit reduces excursions at multiple reader scales', async ({ page }) => {
  await loadFixtureReaderImports(page);
  const out = await page.evaluate(async () => {
    const entry = '/measurement.ts';
    const { measureLettering, createReader, getLetteringBounds } = await import(entry);
    const copy = 'Along the narrow causeway the lanterns swayed above the dark water while every gull in the harbor rose at once. '.repeat(2);

    const countOutside = (balloon: HTMLElement) => {
      const svg = balloon.querySelector<SVGSVGElement>('svg.enc-balloon-shape');
      const path = svg?.querySelector('path');
      const ctm = svg?.getScreenCTM();
      if (!svg || !path || !ctm) return { outside: 0, total: 0 };
      const ctx = document.createElement('canvas').getContext('2d')!;
      const p2d = new Path2D(path.getAttribute('d')!);
      const inv = ctm.inverse();
      const range = document.createRange();
      const walker = document.createTreeWalker(balloon, NodeFilter.SHOW_TEXT);
      let node: Node | null;
      let outside = 0;
      let total = 0;
      while ((node = walker.nextNode())) {
        const text = node.textContent ?? '';
        for (let i = 0; i < text.length; i++) {
          range.setStart(node, i);
          range.setEnd(node, i + 1);
          for (const rect of range.getClientRects()) {
            if (!rect.width || !rect.height) continue;
            for (const [vx, vy] of [
              [rect.left + 1, rect.top + rect.height * 0.2],
              [rect.right - 1, rect.top + rect.height * 0.2],
              [rect.left + 1, rect.top + rect.height * 0.8],
              [rect.right - 1, rect.top + rect.height * 0.8],
            ]) {
              const point = new DOMPoint(vx, vy).matrixTransform(inv);
              total++;
              if (!ctx.isPointInPath(p2d, point.x, point.y)) outside++;
            }
          }
        }
      }
      return { outside, total };
    };

    const groups: Array<{ zoom: number; fit: string; shape: string; status: string; outside: number; total: number; safeCornersInside: boolean }> = [];
    for (const zoom of [1, 0.5]) {
      for (const fitMode of ['box', 'contour']) {
        const root = document.createElement('div');
        root.className = 'enc-reader';
        root.style.width = '1400px';
        root.innerHTML = `<article class="enc-book" lang="en"><section class="enc-page" style="--enc-page-height: 1200px"></section></article>`;
        const pageEl = root.querySelector<HTMLElement>('.enc-page')!;
        const balloons: HTMLElement[] = [];
        ['oval', 'capsule', 'cloud', 'burst'].forEach((shape, index) => {
          const b = document.createElement('div');
          b.className = `enc-balloon enc-balloon--shape-${shape}`;
          b.dataset.shape = shape;
          b.style.setProperty('--enc-balloon-width', '320px');
          b.style.setProperty('--enc-balloon-height', '340px');
          b.style.setProperty('--enc-balloon-fit', fitMode);
          b.style.setProperty('--enc-balloon-align', 'left');
          b.style.setProperty('--enc-balloon-x', `${30 + index * 335}px`);
          b.style.setProperty('--enc-balloon-y', '30px');
          b.textContent = copy;
          pageEl.append(b);
          balloons.push(b);
        });
        document.body.append(root);
        const reader = createReader(root, { zoom });
        await document.fonts.ready;
        reader.refresh();
        for (const b of balloons) {
          const measured = await measureLettering(b);
          const { outside, total } = countOutside(b);
          const bounds = getLetteringBounds(b)!;
          const svg = b.querySelector('svg.enc-balloon-shape')!;
          const ctx = document.createElement('canvas').getContext('2d')!;
          const p2d = new Path2D(svg.querySelector('path')!.getAttribute('d')!);
          const corners = [
            [bounds.safe.x + 2, bounds.safe.y + 2],
            [bounds.safe.x + bounds.safe.width - 2, bounds.safe.y + 2],
            [bounds.safe.x + 2, bounds.safe.y + bounds.safe.height - 2],
            [bounds.safe.x + bounds.safe.width - 2, bounds.safe.y + bounds.safe.height - 2],
          ];
          const safeCornersInside = corners.every(([x, y]) => ctx.isPointInPath(p2d, x!, y!));
          groups.push({ zoom, fit: fitMode, shape: b.dataset.shape!, status: measured.status, outside, total, safeCornersInside });
        }
        reader.destroy();
        root.remove();
      }
    }
    return groups;
  });

  expect(out).toHaveLength(16);
  for (const row of out) {
    expect(row.status, JSON.stringify(row)).toBe('fits');
    expect(row.total).toBeGreaterThan(100);
    expect(row.safeCornersInside).toBe(true);
  }
  for (const row of out.filter((r) => r.fit === 'box')) {
    expect(row.outside, `box fit leaves curve excursions on ${row.shape} at ${row.zoom}`).toBeGreaterThan(10);
  }
  for (const row of out.filter((r) => r.fit === 'contour' && r.shape !== 'burst')) {
    expect(row.outside, `contour fit contains glyph samples on ${row.shape} at ${row.zoom}`).toBeLessThanOrEqual(3);
  }
  for (const zoom of [1, 0.5]) {
    const boxBurst = out.find((r) => r.zoom === zoom && r.fit === 'box' && r.shape === 'burst')!;
    const contourBurst = out.find((r) => r.zoom === zoom && r.fit === 'contour' && r.shape === 'burst')!;
    expect(contourBurst.outside).toBeLessThan(boxBurst.outside * 0.5);
  }
});

test('optical centering adjusts only block padding split and stays consistent at numeric zoom scales', async ({ page }) => {
  await loadFixtureReaderImports(page);
  const result = await page.evaluate(async () => {
    const entry = '/measurement.ts';
    const { createReader } = await import(entry);
    const root = document.createElement('div');
    root.className = 'enc-reader';
    root.style.width = '1000px';
    root.innerHTML = `<article class="enc-book" lang="en" style="--enc-dialogue-size: 40px"><section class="enc-page" style="--enc-page-height: 500px"><div class="enc-balloon" style="--enc-balloon-max-width: 360px">A steady line of optical dialogue.</div></section></article>`;
    document.body.append(root);
    const reader = createReader(root);
    await document.fonts.ready;
    reader.refresh();
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const balloon = root.querySelector<HTMLElement>('.enc-balloon')!;
    const initialPath = balloon.querySelector('svg path')?.getAttribute('d');
    const samples = [];
    for (const zoom of [1, 1.5, 0.5]) {
      reader.setZoom(zoom);
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const cs = getComputedStyle(balloon);
      const shift = Number.parseFloat(balloon.style.getPropertyValue('--_enc-balloon-optical-y'));
      const top = Number.parseFloat(cs.paddingTop);
      const bottom = Number.parseFloat(cs.paddingBottom);
      const box = balloon.getBoundingClientRect();
      samples.push({
        zoom, shift, top, bottom, padSum: top + bottom,
        measuredScale: box.width / balloon.offsetWidth,
        path: balloon.querySelector('svg path')?.getAttribute('d'),
      });
    }
    reader.destroy();
    const restoredOptical = balloon.style.getPropertyValue('--_enc-balloon-optical-y') === '';
    root.remove();
    return { samples, restoredOptical, initialPath };
  });

  for (const sample of result.samples) {
    expect(Number.isFinite(sample.shift), JSON.stringify(sample)).toBe(true);
    expect(sample.shift, JSON.stringify(sample)).toBeGreaterThanOrEqual(1);
    expect(sample.padSum).toBeCloseTo(30, 1);
    expect(sample.top - sample.bottom).toBeCloseTo(2 * sample.shift, 1);
    expect(sample.measuredScale).toBeCloseTo(sample.zoom, 4);
    expect(sample.path).toBe(result.initialPath);
  }
  expect(result.restoredOptical).toBe(true);
});

test('tails, compound connections and overlap diagnostics hold across reader scales without DOM rewrites', async ({ page }) => {
  await loadFixtureReaderImports(page);
  const result = await page.evaluate(async () => {
    const entry = '/measurement.ts';
    const { createReader, findBalloonOverlaps } = await import(entry);
    const root = document.createElement('div');
    root.className = 'enc-reader';
    root.style.width = '1000px';
    root.innerHTML = `<article class="enc-book" lang="en"><section class="enc-page" style="--enc-page-height: 900px">
      <div class="enc-panel" id="p-one" style="--enc-panel-height: 400px">
        <div class="enc-balloon" id="tail-b" data-enc-tail="bottom-right" style="--enc-balloon-x: 30px; --enc-balloon-y: 40px">Over here.</div>
        <div class="enc-balloon" id="c-one" data-enc-connect="c-two" style="--enc-balloon-x: 280px; --enc-balloon-y: 40px; --enc-balloon-width: 160px">First connected beat.</div>
        <div class="enc-balloon" id="c-two" style="--enc-balloon-x: 300px; --enc-balloon-y: 60px; --enc-balloon-width: 160px">Second beat.</div>
      </div>
      <div class="enc-panel" id="p-two" style="--enc-panel-height: 400px; --enc-panel-gap-before: 20px">
        <div class="enc-balloon" id="over-a" style="--enc-balloon-x: 40px; --enc-balloon-y: 40px; --enc-balloon-width: 220px">First overlapping line of dialogue.</div>
        <div class="enc-balloon" id="over-b" style="--enc-balloon-x: 50px; --enc-balloon-y: 45px; --enc-balloon-width: 220px">Second overlapping line of dialogue.</div>
      </div>
    </section></article>`;
    document.body.append(root);
    const originalText = root.textContent;
    const reader = createReader(root);
    await document.fonts.ready;
    reader.refresh();
    const svgPaths = () => [...root.querySelectorAll('svg.enc-balloon-shape')].map((svg) => svg.querySelector('path')?.getAttribute('d'));
    const baselinePaths = svgPaths();
    let pathsStable = true;
    const tailSvg = root.querySelector<HTMLElement>('#tail-b')!.querySelector('svg')!;
    const tailCount = tailSvg.getAttribute('data-enc-tails');
    const shapeAttr = tailSvg.getAttribute('data-enc-shape');
    const compoundSvgs = [...root.querySelectorAll('svg[data-enc-compound]')].map((svg) => svg.getAttribute('data-enc-compound'));

    const scales: number[] = [];
    for (const zoom of [0.5, 1, 1.6]) {
      reader.setZoom(zoom);
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      scales.push(balloonScale(root));
      if (JSON.stringify(svgPaths()) !== JSON.stringify(baselinePaths)) pathsStable = false;
    }
    function balloonScale(el: HTMLElement) {
      const b = el.querySelector<HTMLElement>('.enc-balloon')!;
      return b.getBoundingClientRect().width / b.offsetWidth;
    }

    const overlapsBeforeMove = findBalloonOverlaps(root);
    const overlapIds: string[] = overlapsBeforeMove.map((o: { first: HTMLElement; second: HTMLElement }) => `${o.first.id}:${o.second.id}`).sort();
    root.querySelector<HTMLElement>('#over-b')!.style.setProperty('--enc-balloon-y', '260px');
    root.querySelector<HTMLElement>('#over-b')!.style.setProperty('--enc-balloon-x', '420px');
    reader.refresh();
    const overlapsAfterMove = findBalloonOverlaps(root).length;

    reader.destroy();
    root.remove();
    return {
      pathsUnchangedAcrossScales: pathsStable,
      scales, tailCount, shapeAttr, compoundSvgs, overlapIds, overlapsAfterMove,
      sameText: originalText!.length > 0,
    };
  });

  expect(result.pathsUnchangedAcrossScales).toBe(true);
  expect(result.tailCount).toBe('1');
  expect(result.shapeAttr).toBeTruthy();
  expect(result.compoundSvgs).toContain('2');
  expect(result.scales.map((s) => Number(s.toFixed(2)))).toEqual([0.5, 1, 1.6]);
  expect(result.overlapIds.some((pair: string) => pair.includes('over-a'))).toBe(true);
  expect(result.overlapIds.some((pair: string) => pair.includes('c-one') && pair.includes('c-two'))).toBe(false);
  expect(result.overlapsAfterMove).toBe(0);
});

test('Reader inspector traces SVG silhouette while Lettering fit workbench draws conservative safe rectangle', async ({ page }) => {
  await page.goto('/labs/reader/#inspector');
  await page.getByLabel('Show lettering bounds').check();
  const inspectorInfo = await page.evaluate(() => {
    const balloon = document.querySelector<HTMLElement>('#inspector-preview .enc-balloon')!;
    const svgPath = balloon.querySelector('svg[data-enc-shape] path')!;
    const style = getComputedStyle(svgPath);
    return {
      outlineWidth: getComputedStyle(balloon).outlineStyle,
      pathStroke: style.stroke,
      pathDash: style.strokeDasharray,
      hasExplicitBody: Boolean(balloon.querySelector('.enc-balloon-text')),
      report: (document.querySelector('#inspector-report') as HTMLOutputElement).value,
    };
  });
  expect(inspectorInfo.outlineWidth).toBe('none');
  expect(inspectorInfo.pathStroke).toBe('rgb(255, 180, 84)');
  expect(inspectorInfo.pathDash).not.toBe('none');
  expect(inspectorInfo.hasExplicitBody).toBe(false);
  expect(inspectorInfo.report).toMatch(/oval \d+ × \d+ px/);

  await page.goto('/labs/lettering/#fitting');
  await expect(page.locator('[data-fitting-reader]')).toHaveAttribute('data-enc-enhanced', '');
  await expect(page.locator('[data-fitting-predicted]')).not.toHaveText('Not measured.');
  await expect.poll(() => page.evaluate(() => {
    const balloon = document.querySelector<HTMLElement>('[data-fitting-balloon]')!;
    const guide = document.querySelector<HTMLElement>('[data-fitting-guide]')!;
    if (guide.hidden) return false;
    const bRect = balloon.getBoundingClientRect();
    const gRect = guide.getBoundingClientRect();
    return gRect.width > 0 && gRect.width < bRect.width && gRect.height < bRect.height;
  })).toBe(true);

  const workbench = await page.evaluate(() => {
    const balloon = document.querySelector<HTMLElement>('[data-fitting-balloon]')!;
    const guide = document.querySelector<HTMLElement>('[data-fitting-guide]')!;
    const bRect = balloon.getBoundingClientRect();
    const gRect = guide.getBoundingClientRect();
    const style = getComputedStyle(guide);
    return {
      borderStyle: style.borderTopStyle,
      relativeWidth: (gRect.width - 4) / bRect.width,
      hasExplicitBody: Boolean(balloon.querySelector('.enc-balloon-text')),
      predictedText: (document.querySelector('[data-fitting-predicted]') as HTMLElement).textContent,
      nativeText: (document.querySelector('[data-fitting-native]') as HTMLElement).textContent,
      disclaimer: document.querySelector('.fitting-preview')!.textContent,
    };
  });
  expect(workbench.borderStyle).toBe('dashed');
  expect(workbench.relativeWidth).toBeLessThan(1);
  expect(workbench.hasExplicitBody).toBe(true);
  expect(Number.parseFloat(workbench.predictedText!)).toBeGreaterThan(0);
  expect(Number.parseFloat(workbench.nativeText!)).toBeGreaterThan(0);
  expect(workbench.disclaimer).toContain('safe region');
});

test('measureLettering awaits delayed font loads across shapes and handles long words and extreme lengths without DOM changes', async ({ page }) => {
  const fontPath = new URL('../../packages/enceinte/dist/fonts/deevadhand/DeevadHand-Regular.woff2', import.meta.url).pathname;
  let fontRequests = 0;
  await page.route('**/slow-hand.woff2', async (route) => {
    fontRequests++;
    await new Promise((resolve) => setTimeout(resolve, 250));
    await route.fulfill({ path: fontPath, contentType: 'font/woff2' });
  });
  await loadFixtureReaderImports(page);
  const out = await page.evaluate(async () => {
    const entry = '/measurement.ts';
    const { measureLettering, createReader } = await import(entry);
    const style = document.createElement('style');
    style.textContent = "@font-face { font-family: 'SlowHandAudit'; src: url('/slow-hand.woff2') format('woff2'); font-display: block; }";
    document.head.append(style);

    const rows = [];
    for (const shape of ['oval', 'capsule', 'burst']) {
      const root = document.createElement('div');
      root.className = 'enc-reader';
      root.style.width = '1000px';
      root.innerHTML = `<article class="enc-book" lang="en"><section class="enc-page" style="--enc-page-height: 700px"><div class="enc-balloon enc-balloon--shape-${shape}" style="--enc-balloon-width: 360px; --enc-balloon-height: 240px; --enc-balloon-fit: box; --enc-lettering-font: 'SlowHandAudit'; --enc-dialogue-size: 40px">A slow font should still measure after loading cleanly.</div></section></article>`;
      document.body.append(root);
      const reader = createReader(root);
      const before = root.querySelector<HTMLElement>('.enc-balloon')!.outerHTML;
      const started = performance.now();
      const result = await measureLettering(root.querySelector<HTMLElement>('.enc-balloon')!);
      const elapsed = performance.now() - started;
      rows.push({
        kind: 'slow-font', shape, elapsed, fontLoaded: document.fonts.check('40px SlowHandAudit'),
        backend: result.backend, verified: result.verified, status: result.status,
        unchanged: root.querySelector<HTMLElement>('.enc-balloon')!.outerHTML === before,
      });
      reader.destroy();
      root.remove();
    }

    for (const [name, text] of [
      ['one-char', 'A'],
      ['long-word', 'Supercalifragilisticexpialidociousantidisestablishmentarianism'],
      ['very-long', 'A long repeating phrase to stretch wrapping well past every edge of the box. '.repeat(20)],
    ]) {
      const root = document.createElement('div');
      root.className = 'enc-reader';
      root.style.width = '1000px';
      root.innerHTML = `<article class="enc-book" lang="en"><section class="enc-page" style="--enc-page-height: 400px"><div class="enc-balloon" style="--enc-balloon-width: 300px; --enc-balloon-height: 180px; --enc-balloon-fit: box">${text}</div></section></article>`;
      document.body.append(root);
      const reader = createReader(root);
      await document.fonts.ready;
      reader.refresh();
      const balloon = root.querySelector<HTMLElement>('.enc-balloon')!;
      const before = balloon.outerHTML;
      const result = await measureLettering(balloon, { minWidth: 200, maxWidth: 500 });
      rows.push({
        kind: name, status: result.status, backend: result.backend, verified: result.verified,
        reason: result.reason, suggestion: result.suggestion, unchanged: balloon.outerHTML === before,
        finitePaths: !balloon.outerHTML.includes('NaN') && !balloon.outerHTML.includes('Infinity'),
      });
      reader.destroy();
      root.remove();
    }
    style.remove();
    return rows;
  });

  const slowFonts = out.filter((r) => r.kind === 'slow-font');
  expect(slowFonts).toHaveLength(3);
  for (const row of slowFonts) {
    expect(row.fontLoaded, JSON.stringify(row)).toBe(true);
    expect(row, JSON.stringify(row)).toMatchObject({ backend: 'pretext', verified: true, status: 'fits', unchanged: true });
  }
  expect(fontRequests).toBe(1);

  const oneChar = out.find((r) => r.kind === 'one-char')!;
  expect(oneChar, JSON.stringify(oneChar)).toMatchObject({ status: 'fits', backend: 'pretext', verified: true, unchanged: true, finitePaths: true });
  for (const kind of ['long-word', 'very-long']) {
    const row = out.find((r) => r.kind === kind)!;
    expect(row.unchanged, JSON.stringify(row)).toBe(true);
    expect(row.finitePaths, JSON.stringify(row)).toBe(true);
    if (row.backend === 'pretext') expect(row.verified).toBe(true);
    else {
      expect(row.reason).toBeTruthy();
      expect(row.suggestion).toBeNull();
    }
  }
  const veryLong = out.find((r) => r.kind === 'very-long')!;
  expect(veryLong.status).toBe('overflow');
});
