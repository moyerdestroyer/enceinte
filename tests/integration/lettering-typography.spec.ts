import { expect, test } from '@playwright/test';

const fixture = 'http://127.0.0.1:4175/measurement.html';

test('percentage and calculated lettering limits use the unscaled containing block', async ({ page }) => {
  await page.goto(fixture);
  const results = await page.evaluate(async () => {
    const entry = '/measurement.ts';
    const { createReader } = await import(entry);
    const root = document.createElement('div');
    root.className = 'enc-reader';
    root.style.width = '400px';
    const copy = 'The lights are still on upstairs. Did you hear the door open?';
    root.innerHTML = `<article class="enc-book"><section class="enc-page">
      <div class="enc-band" style="--enc-band-width: 500px; --enc-band-height: 600px;">
        ${['balloon', 'caption'].map(kind => ['36%', '180px', 'calc(40% - 20px)'].map(limit =>
          `<div class="enc-${kind}" style="--enc-${kind}-x: 80px; --enc-${kind}-max-width: ${limit};">${copy}</div>`,
        ).join('')).join('')}
      </div>
    </section></article>`;
    document.body.append(root);
    await document.fonts.ready;
    const reader = createReader(root);
    const sizes = (kind: string) => [...root.querySelectorAll<HTMLElement>('.enc-' + kind)]
      .map(el => [el.offsetWidth, el.offsetHeight, el.style.width]);
    const result = { scale: reader.scale, balloons: sizes('balloon'), captions: sizes('caption') };
    reader.destroy();
    root.remove();
    return result;
  });

  expect(results.scale).toBeCloseTo(0.4);
  for (const [percent, pixels, calc] of [results.balloons, results.captions]) {
    expect(percent).toEqual(pixels);
    expect(calc).toEqual(pixels);
    expect(pixels![0]).toBeGreaterThan(130);
    expect(pixels![0]).toBeLessThanOrEqual(180);
  }
});

test('unusable language tags preserve sizing, measurement, curved SFX and teardown', async ({ page }) => {
  await page.goto(fixture);
  const results = await page.evaluate(async () => {
    const entry = '/measurement.ts';
    const { createReader, measureLettering } = await import(entry);
    const root = document.createElement('div');
    root.className = 'enc-reader';
    root.innerHTML = `<article class="enc-book"><section class="enc-page" style="--enc-page-height: 500px;">
      <div class="enc-balloon enc-balloon--shape-oval">We <em>made</em> it.</div>
      <div class="enc-sfx" style="--enc-sfx-arc: 30deg;">Bam!</div>
    </section></article>`;
    document.body.append(root);
    const balloon = root.querySelector<HTMLElement>('.enc-balloon')!;
    const measured = document.querySelector<HTMLElement>('#measured-balloon')!;
    await document.fonts.ready;
    const rows = [];
    for (const lang of ['en', 'en_US', 'x-comic']) {
      root.lang = lang;
      measured.lang = lang;
      const original = root.outerHTML;
      const reader = createReader(root);
      const fit = await measureLettering(measured);
      const width = balloon.style.width;
      const arc = root.querySelector('textPath')?.textContent;
      reader.destroy();
      rows.push({ width, arc, backend: fit.backend, verified: fit.verified, restored: root.outerHTML === original });
    }
    root.remove();
    return rows;
  });
  expect(results[0]).toMatchObject({ width: expect.stringMatching(/px$/), arc: 'Bam!', backend: 'pretext', verified: true, restored: true });
  expect(results[1]).toEqual(results[0]);
  expect(results[2]).toEqual(results[0]);
});

test('unsupported inline metrics keep native widths and DOM diagnostics', async ({ page }) => {
  await page.goto(fixture);
  const result = await page.evaluate(async () => {
    const entry = '/measurement.ts';
    const { createReader, measureLettering, reader } = await import(entry);
    reader.destroy();
    const root = document.querySelector<HTMLElement>('#measurement')!;
    const balloon = root.querySelector<HTMLElement>('.enc-balloon')!;
    balloon.removeAttribute('style');
    balloon.innerHTML = 'Wait for <em style="font-feature-settings: &quot;liga&quot; 0">me</em>.';
    const next = createReader(root);
    await document.fonts.ready;
    const { backend, reason, suggestion } = await measureLettering(balloon);
    const width = balloon.style.width;
    next.destroy();
    return { width, backend, reason, suggestion };
  });
  expect(result).toEqual({ width: '', backend: 'dom', reason: 'unsupported-font-settings', suggestion: null });
});

test('auto balloons reserve intact words before outlining and honor authored limits', async ({ page }) => {
  await page.goto(fixture);
  const result = await page.evaluate(async () => {
    const entry = '/measurement.ts';
    const { createReader } = await import(entry);
    const root = document.createElement('div');
    root.className = 'enc-reader';
    root.innerHTML = `<article class="enc-book"><section class="enc-page" style="--enc-page-height: 700px;">
      <div class="enc-balloon">Communication.</div>
      <div class="enc-balloon">No more <em>disappear</em>ing.</div>
      <div class="enc-balloon" style="--enc-balloon-max-width: 120px;">Communication.</div>
      <div class="enc-balloon" style="--enc-balloon-width: 230px; --enc-balloon-height: 110px;">Hi.</div>
    </section></article>`;
    document.body.append(root);
    await document.fonts.ready;
    const saved = root.outerHTML;
    const reader = createReader(root);
    const samples = [...root.querySelectorAll<HTMLElement>('.enc-balloon')].map(el => {
      const box = el.getBoundingClientRect();
      const range = document.createRange();
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      const fragments: DOMRect[] = [];
      while (walker.nextNode()) {
        range.selectNodeContents(walker.currentNode);
        fragments.push(...range.getClientRects());
      }
      const path = el.querySelector('path')!;
      const inverse = path.getScreenCTM()!.inverse();
      const inside = fragments.every(rect => [rect.left, rect.right].every(x =>
        path.isPointInFill(new DOMPoint(x, rect.top + rect.height / 2).matrixTransform(inverse))));
      return {
        inside, width: el.offsetWidth, height: el.offsetHeight, inline: el.style.width,
        fragments: fragments.length, bottoms: fragments.map(rect => Math.round(rect.bottom - box.top)),
      };
    });
    reader.destroy();
    const restored = root.outerHTML === saved;
    root.remove();
    return { samples, restored };
  });
  expect(result.restored).toBe(true);
  const [plain, rich, capped, custom] = result.samples;
  expect(plain).toMatchObject({ inside: true, fragments: 1 });
  expect(rich).toMatchObject({ inside: true, fragments: 3 });
  expect(Math.abs(rich!.bottoms[1]! - rich!.bottoms[2]!)).toBeLessThan(4);
  expect(capped!.width).toBeLessThanOrEqual(120);
  expect(capped!.fragments).toBeGreaterThan(1);
  expect(custom).toMatchObject({ width: 230, height: 110, inline: '' });
});

test('live text measurements exclude decorative SVG, compound neighbors and contour rails', async ({ page }) => {
  await page.goto(fixture);
  const rows = await page.evaluate(async () => {
    const entry = '/measurement.ts';
    const { createReader, getLetteringBounds, measureLettering } = await import(entry);
    const root = document.createElement('div');
    root.className = 'enc-reader';
    root.style.width = '400px';
    root.innerHTML = `<article class="enc-book"><section class="enc-page" style="--enc-page-height: 900px;">
      <div class="enc-balloon" style="--enc-balloon-width: 240px;">Hello</div>
      <div class="enc-balloon" data-enc-tail="90,90" data-enc-connect="other">One.</div>
      <div class="enc-balloon" id="other" style="--enc-balloon-x: 200px;">Two.</div>
      <div class="enc-balloon" style="--enc-balloon-width: 220px;">The lights are still on upstairs. Did you hear the door open?</div>
      <div class="enc-balloon" style="--enc-balloon-width: 150px; --enc-balloon-height: 60px;">Far too many lines to fit into this tiny space.</div>
    </section></article>`;
    document.body.append(root);
    const reader = createReader(root);
    await document.fonts.ready;
    const results = [];
    for (const balloon of root.querySelectorAll<HTMLElement>('.enc-balloon')) {
      const before = balloon.outerHTML;
      const { status, rendered, backend } = await measureLettering(balloon);
      results.push({ status, shape: getLetteringBounds(balloon)?.shape, overflow: rendered.overflow, backend, unchanged: before === balloon.outerHTML,
        compound: !!balloon.querySelector('[data-enc-compound]'), rails: !!balloon.querySelector('.enc-balloon-rail') });
    }
    reader.destroy();
    root.remove();
    return results;
  });
  expect(rows[0]!.backend).toBe('pretext');
  expect(rows[1]!.compound).toBe(true);
  expect(rows[3]!.rails).toBe(true);
  for (const row of rows.slice(0, 4)) expect(row).toMatchObject({ status: 'fits', shape: 'oval', overflow: false, unchanged: true });
  expect(rows[4]).toMatchObject({ status: 'overflow', overflow: true, unchanged: true });
});

test('uniform zoom only updates presentation and cannot consume a queued typography refresh', async ({ page }) => {
  await page.goto(fixture);
  const result = await page.evaluate(async () => {
    const entry = '/measurement.ts';
    const { createReader } = await import(entry);
    const root = document.createElement('div');
    root.className = 'enc-reader';
    root.style.width = '600px';
    root.innerHTML = `<article class="enc-book"><section class="enc-page" style="--enc-page-height: 700px;">
      <div class="enc-balloon">The lights are still on upstairs.</div>
    </section></article>`;
    document.body.append(root);
    const reader = createReader(root, { zoom: 'actual' });
    await document.fonts.ready;
    const frames = () => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
    await frames();
    const balloon = root.querySelector<HTMLElement>('.enc-balloon')!;
    const before = balloon.getBoundingClientRect().width;
    let changes = 0;
    const observer = new MutationObserver(records => { changes += records.length; });
    observer.observe(balloon, { attributes: true, childList: true, subtree: true });
    reader.setZoom(1.25);
    await frames();
    const enlarged = balloon.getBoundingClientRect().width;
    const slot = root.querySelector<HTMLElement>('.enc-stage-slot')!.offsetHeight;
    reader.setZoom('fit-width');
    await frames();
    observer.disconnect();
    const fitted = balloon.getBoundingClientRect().width;
    balloon.style.setProperty('--enc-lettering-size', '32px');
    reader.refresh();
    reader.setZoom('actual');
    const relettered = balloon.getBoundingClientRect().width;
    reader.destroy();
    root.remove();
    return { before, changes, enlarged, slot, fitted, relettered };
  });
  expect(result.changes).toBe(0);
  expect(result.enlarged).toBeCloseTo(result.before * 1.25, 1);
  expect(result.slot).toBe(875);
  expect(result.fitted).toBeCloseTo(result.before * 0.6, 1);
  expect(result.relettered).toBeGreaterThan(result.before);
});
