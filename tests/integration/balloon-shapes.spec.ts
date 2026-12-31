import { expect, test } from '@playwright/test';

const fixture = 'http://127.0.0.1:4175/lettering.html';
const shapes = ['oval', 'rounded-rectangle', 'capsule', 'cloud', 'burst', 'angular'];
const route = '/labs/lettering/';

for (const width of [1000, 600, 400]) {
  test(`isolated public-package shapes retain fractional geometry at ${width}px`, async ({ page }) => {
    await page.goto(fixture);
    const root = page.locator('#lettering');
    await expect(root).toHaveAttribute('data-enc-enhanced', '');
    await root.evaluate((element, size) => { (element as HTMLElement).style.width = `${size}px`; }, width);
    await expect.poll(() => root.locator('.enc-page').evaluate((element) => element.getBoundingClientRect().width)).toBeCloseTo(width, 0);
    await expect(root.locator('svg.enc-balloon-shape')).toHaveCount(6);
    const samples = await root.locator('.enc-balloon').evaluateAll((balloons) => balloons.map((balloon) => {
      const svg = balloon.querySelector('svg')!;
      const path = svg.querySelector('path')!;
      const frame = balloon.getBoundingClientRect();
      const paint = svg.getBoundingClientRect();
      const bounds = path.getBBox();
      const w = svg.viewBox.baseVal.width;
      const h = svg.viewBox.baseVal.height;
      const cornersInside = [[0.25, 0.25], [0.75, 0.25], [0.75, 0.75], [0.25, 0.75]].every(([x, y]) => {
        const point = svg.createSVGPoint(); point.x = x! * w; point.y = y! * h;
        return path.isPointInFill(point);
      });
      return { width: w, height: h, left: paint.left - frame.left, top: paint.top - frame.top,
        paintedWidth: paint.width, boxWidth: frame.width, cornersInside,
        strokeInside: bounds.x >= 2.5 && bounds.y >= 2.5 && bounds.x + bounds.width <= w - 2.5 && bounds.y + bounds.height <= h - 2.5,
        text: balloon.textContent, emphasis: balloon.querySelectorAll('em').length,
        hiddenDecoration: svg.getAttribute('aria-hidden') };
    }));
    for (const sample of samples) {
      expect(sample).toMatchObject({ width: 420.5, height: 220.25, cornersInside: true, strokeInside: true, emphasis: 1, hiddenDecoration: 'true' });
      expect(sample.text).toBe('Room for every story. Read');
      expect(sample.left).toBeCloseTo(0, 1);
      expect(sample.top).toBeCloseTo(0, 1);
      expect(sample.paintedWidth).toBeCloseTo(sample.boxWidth, 1);
    }
  });
}

test('shape and voice update in place without changing source nodes, selection or focus', async ({ page }) => {
  await page.goto(fixture);
  const result = await page.evaluate(async () => {
    const entry = '/lettering.ts';
    const { reader } = await import(entry);
    const root = document.querySelector('#lettering')!;
    const balloon = root.querySelector<HTMLElement>('#shape-oval')!;
    const emphasis = balloon.querySelector('em')!;
    const link = balloon.querySelector<HTMLAnchorElement>('a')!;
    const selection = window.getSelection()!;
    selection.selectAllChildren(emphasis);
    const selectedBefore = selection.toString();
    link.focus();
    const initialPath = balloon.querySelector('path')!.getAttribute('d');
    balloon.classList.add('enc-balloon--whisper');
    reader.refresh(); await new Promise(requestAnimationFrame);
    const voiceKeepsShape = balloon.querySelector('path')!.getAttribute('d') === initialPath;
    const dashes = getComputedStyle(balloon.querySelector('svg')!).strokeDasharray;
    balloon.classList.replace('enc-balloon--shape-oval', 'enc-balloon--shape-cloud');
    reader.refresh(); await new Promise(requestAnimationFrame);
    return { voiceKeepsShape, dashes, changedShape: balloon.querySelector('path')!.getAttribute('d') !== initialPath,
      sameEmphasis: balloon.querySelector('em') === emphasis, focus: document.activeElement === link,
      selected: selection.toString(), selectedBefore, outlines: balloon.querySelectorAll('svg').length,
      stages: root.querySelectorAll('.enc-stage-slot').length };
  });
  expect(result).toMatchObject({ voiceKeepsShape: true, changedShape: true, sameEmphasis: true, focus: true, outlines: 1, stages: 1 });
  expect(result.selected).toBe(result.selectedBefore);
  expect(result.selected.toLowerCase()).toBe('every');
  expect(result.dashes).not.toBe('none');
});

test('geometry responds to natural text height and resets inherited shape inputs locally', async ({ page }) => {
  await page.goto(fixture);
  const balloon = page.locator('#shape-rounded-rectangle');
  const before = await balloon.locator('svg').getAttribute('viewBox');
  await balloon.evaluate((element) => {
    const balloon = element as HTMLElement;
    balloon.style.height = 'auto';
    balloon.textContent = 'There is room for a much longer story, and the frame must follow its natural text height. '.repeat(3);
  });
  // A source edit may replace the generated node too; refresh rediscovers it.
  await page.evaluate(async () => { const entry = '/lettering.ts'; (await import(entry)).reader.refresh(); });
  await expect.poll(() => balloon.locator('svg').getAttribute('viewBox')).not.toBe(before);
  await balloon.evaluate((element) => {
    const child = document.createElement('div'); child.className = 'enc-balloon'; child.textContent = 'Nested speech';
    element.append(child);
  });
  await page.evaluate(async () => { const entry = '/lettering.ts'; (await import(entry)).reader.refresh(); });
  await expect(balloon.locator('.enc-balloon')).toHaveCSS('--enc-balloon-shape', 'auto');
  await expect(balloon.locator('.enc-balloon > svg')).toHaveAttribute('data-enc-shape', 'oval');
});

test('unknown shapes retain native borders; teardown is exact and queued work cannot return', async ({ page }) => {
  await page.goto(fixture);
  const result = await page.evaluate(async () => {
    const entry = '/lettering.ts'; const { createReader, reader } = await import(entry);
    reader.destroy();
    const root = document.querySelector<HTMLElement>('#lettering')!;
    const original = root.outerHTML;
    for (let cycle = 0; cycle < 3; cycle++) {
      const current = createReader(root); current.refresh(); current.destroy(); current.destroy();
    }
    await document.fonts.ready; await new Promise(requestAnimationFrame);
    const exact = root.outerHTML === original;
    const current = createReader(root);
    const balloon = root.querySelector<HTMLElement>('#shape-cloud')!;
    balloon.style.setProperty('--enc-balloon-shape', 'unknown');
    current.refresh(); await new Promise(requestAnimationFrame);
    const fallback = !balloon.hasAttribute('data-enc-outlined') && balloon.querySelectorAll('svg').length === 0;
    const background = getComputedStyle(balloon).backgroundColor;
    current.destroy();
    return { exact, fallback, background, generated: root.querySelectorAll('[data-enc-generated]').length };
  });
  expect(result).toMatchObject({ exact: true, fallback: true, generated: 0, background: 'rgb(245, 240, 230)' });
});

test('two readers keep their own shape updates and teardown', async ({ page }) => {
  await page.goto(fixture);
  const result = await page.evaluate(async () => {
    const entry = '/lettering.ts'; const { createReader, reader } = await import(entry);
    const first = document.querySelector<HTMLElement>('#lettering')!;
    const second = document.createElement('div'); second.className = 'enc-reader';
    second.innerHTML = '<article class="enc-book"><section class="enc-page"><div class="enc-balloon enc-balloon--shape-oval" style="--enc-balloon-width: 300px">Independent words.</div></section></article>';
    document.body.append(second); const other = createReader(second);
    reader.destroy();
    const independent = second.querySelectorAll('svg').length === 1 && second.hasAttribute('data-enc-enhanced');
    other.destroy();
    return { independent, first: first.querySelectorAll('svg').length, second: second.querySelectorAll('svg').length };
  });
  expect(result).toEqual({ independent: true, first: 0, second: 0 });
});

test('the live gallery exposes six silhouettes and independent voice/size controls', async ({ page }) => {
  await page.goto('/labs/lettering/');
  const study = page.locator('[data-shape-study]');
  await study.getByText('Adjust the comparison', { exact: true }).click();
  const balloons = study.locator('[data-shape-balloon]');
  await expect(balloons).toHaveCount(6);
  for (const shape of shapes) await expect(study.locator(`[data-shape-balloon="${shape}"] svg`)).toHaveAttribute('data-enc-shape', shape);
  const before = await balloons.locator('path').evaluateAll((paths) => paths.map((path) => path.getAttribute('d')));
  await study.getByRole('combobox', { name: 'Voice', exact: true }).selectOption('whisper');
  await expect(balloons.first()).toHaveCSS('font-style', 'italic');
  expect(await balloons.locator('path').evaluateAll((paths) => paths.map((path) => path.getAttribute('d')))).toEqual(before);
  await study.getByRole('textbox', { name: 'Words', exact: true }).fill('A quieter kind of burst.');
  await expect(study.locator('[data-shape-copy]').last()).toHaveText('A quieter kind of burst.');
  const radius = study.getByRole('slider', { name: 'Rectangle corner radius', exact: true });
  await radius.focus(); await radius.press('End');
  await expect.poll(() => study.locator('[data-shape-balloon="rounded-rectangle"] path').getAttribute('d')).not.toBe(before[1]);
  await study.getByRole('button', { name: 'Reset comparison', exact: true }).click();
  await expect(balloons.first()).toHaveCSS('font-style', 'normal');
  await expect(study.locator('[data-shape-copy]').first()).toHaveText('Room for every story.');
});

test('gallery source disclosure fits mobile without horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await page.goto(route);
  const study = page.locator('[data-shape-study]');
  await expect(study.locator('.enc-balloon-shape')).toHaveCount(6);
  await page.getByText('View shape markup and tokens', { exact: true }).click();
  await expect(page.locator('.shape-study-source pre code')).toContainText('enc-balloon--shape-rounded-rectangle');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('Pretext contour-aware auto-sizing balances straight and rotated oval balloons and restores on destroy', async ({ page }) => {
  await page.goto(fixture);
  const result = await page.evaluate(async () => {
    const entry = '/reader.ts';
    const { createReader } = await import(entry);
    const root = document.createElement('div');
    root.className = 'enc-reader';
    root.style.width = '1000px';
    root.innerHTML = `<article class="enc-book"><section class="enc-page" style="--enc-page-height: 600px;">
      <div class="enc-panel" style="--enc-panel-height: 560px;">
        <div id="straight" class="enc-balloon enc-balloon--shape-oval" style="--enc-balloon-x: 40px; --enc-balloon-y: 40px;">
          Every single line inside a curved dialogue balloon should taper smoothly without stranding a lone word.
        </div>
        <div id="tilted" class="enc-balloon enc-balloon--shape-oval" style="--enc-balloon-x: 420px; --enc-balloon-y: 40px; rotate: -6deg;">
          Every single line inside a curved dialogue balloon should taper smoothly without stranding a lone word.
        </div>
      </div>
    </section></article>`;
    document.body.append(root);
    const saved = root.outerHTML;
    const reader = createReader(root);
    await document.fonts.ready;
    reader.refresh();
    const straight = root.querySelector<HTMLElement>('#straight')!;
    const tilted = root.querySelector<HTMLElement>('#tilted')!;
    const metrics = {
      straightW: straight.offsetWidth,
      straightH: straight.offsetHeight,
      tiltedW: tilted.offsetWidth,
      tiltedH: tilted.offsetHeight,
      contoured: straight.hasAttribute('data-enc-contoured') && tilted.hasAttribute('data-enc-contoured'),
    };
    reader.destroy();
    const restored = root.outerHTML === saved;
    root.remove();
    return { metrics, restored };
  });
  expect(result.restored).toBe(true);
  expect(result.metrics.contoured).toBe(true);
  expect(result.metrics.straightW).toBeGreaterThan(160);
  expect(result.metrics.straightW).toBeLessThan(360);
  expect(result.metrics.tiltedW).toBe(result.metrics.straightW);
  expect(result.metrics.tiltedH).toBe(result.metrics.straightH);
});

test('rich inline emphasis, explicit line breaks and optical centering balance balloons and restore on destroy', async ({ page }) => {
  await page.goto(fixture);
  const result = await page.evaluate(async () => {
    const entry = '/reader.ts';
    const { createReader } = await import(entry);
    const root = document.createElement('div');
    root.className = 'enc-reader';
    root.style.width = '1000px';
    root.innerHTML = `<article class="enc-book"><section class="enc-page" style="--enc-page-height: 600px;">
      <div class="enc-panel" style="--enc-panel-height: 560px;">
        <div id="rich" class="enc-balloon enc-balloon--shape-oval" style="--enc-balloon-x: 40px; --enc-balloon-y: 40px;">
          We <strong>never</strong> thought the <em>other side</em> of the wall would look quite like this.
        </div>
        <div id="manual" class="enc-balloon enc-balloon--shape-oval" style="--enc-balloon-x: 420px; --enc-balloon-y: 40px;">
          Wait.<br><strong>Did you hear that?</strong>
        </div>
      </div>
    </section></article>`;
    document.body.append(root);
    const saved = root.outerHTML;
    const reader = createReader(root);
    await document.fonts.ready;
    reader.refresh();
    const rich = root.querySelector<HTMLElement>('#rich')!;
    const manual = root.querySelector<HTMLElement>('#manual')!;
    const richStyle = getComputedStyle(rich);
    const padSum = Number.parseFloat(richStyle.paddingTop) + Number.parseFloat(richStyle.paddingBottom);
    const metrics = {
      richW: rich.offsetWidth,
      manualW: manual.offsetWidth,
      contoured: rich.hasAttribute('data-enc-contoured'),
      padSum,
    };
    reader.destroy();
    const restored = root.outerHTML === saved;
    root.remove();
    return { metrics, restored };
  });
  expect(result.restored).toBe(true);
  expect(result.metrics.contoured).toBe(true);
  expect(result.metrics.richW).toBeGreaterThan(160);
  expect(result.metrics.richW).toBeLessThan(360);
  expect(result.metrics.manualW).toBeGreaterThan(140);
  expect(result.metrics.manualW).toBeLessThan(360);
  expect(result.metrics.padSum).toBeCloseTo(30, 1);
});

test('multi-line captions auto-balance via Pretext and optical drop caps align and restore on destroy', async ({ page }) => {
  await page.goto(fixture);
  const result = await page.evaluate(async () => {
    const entry = '/reader.ts';
    const { createReader } = await import(entry);
    const root = document.createElement('div');
    root.className = 'enc-reader';
    root.style.width = '1000px';
    root.innerHTML = `<article class="enc-book">
      <section class="enc-page" style="--enc-page-height: 400px;">
        <div class="enc-panel" style="--enc-panel-height: 360px;">
          <p id="narration" class="enc-caption enc-caption--top-start">Three days after the harbor froze, the lighthouse keeper finally stopped watching the ferry slip.</p>
          <p id="short-cap" class="enc-caption enc-caption--bottom-start">Dawn.</p>
        </div>
      </section>
      <section class="enc-prose">
        <p id="lead" class="enc-drop-cap">For years the wall had been the margin of every map—a neat gray border everyone agreed not to cross.</p>
      </section>
    </article>`;
    document.body.append(root);
    const saved = root.outerHTML;
    const reader = createReader(root);
    await document.fonts.ready;
    reader.refresh();
    const narration = root.querySelector<HTMLElement>('#narration')!;
    const shortCap = root.querySelector<HTMLElement>('#short-cap')!;
    const lead = root.querySelector<HTMLElement>('#lead')!;
    const metrics = {
      narrationW: narration.offsetWidth,
      shortUntouched: !shortCap.style.width,
      dropCapSize: Number.parseFloat(lead.style.getPropertyValue('--_enc-drop-cap-size')),
      dropCapTop: lead.style.getPropertyValue('--_enc-drop-cap-top'),
    };
    reader.destroy();
    const restored = root.outerHTML === saved;
    root.remove();
    return { metrics, restored };
  });
  expect(result.restored).toBe(true);
  expect(result.metrics.shortUntouched).toBe(true);
  expect(result.metrics.narrationW).toBeGreaterThan(180);
  expect(result.metrics.narrationW).toBeLessThan(430);
  expect(result.metrics.dropCapSize).toBeGreaterThan(50);
  expect(result.metrics.dropCapSize).toBeLessThan(150);
  expect(result.metrics.dropCapTop).toMatch(/px$/);
});

test('findBalloonOverlaps flags unconnected overlaps, ignores connected pairs, and hidden stages decorate lazily', async ({ page }) => {
  await page.goto(fixture);
  const result = await page.evaluate(async () => {
    const entry = '/reader.ts';
    const { createReader, findBalloonOverlaps } = await import(entry);
    const root = document.createElement('div');
    root.className = 'enc-reader';
    root.style.width = '1000px';
    root.innerHTML = `<article class="enc-book">
      <section class="enc-page" id="ov-1" style="--enc-page-height: 500px;">
        <div class="enc-panel" style="--enc-panel-height: 460px;">
          <div id="ov-a" class="enc-balloon enc-balloon--shape-oval" style="--enc-balloon-x: 40px; --enc-balloon-y: 40px;">First overlapping line.</div>
          <div id="ov-b" class="enc-balloon enc-balloon--shape-oval" style="--enc-balloon-x: 70px; --enc-balloon-y: 55px;">Second overlapping line.</div>
        </div>
      </section>
      <section class="enc-page" id="ov-2" style="--enc-page-height: 500px;">
        <div class="enc-panel" style="--enc-panel-height: 460px;">
          <div id="ov-c" class="enc-balloon enc-balloon--shape-oval" style="--enc-balloon-x: 40px; --enc-balloon-y: 40px;">Second page dialogue.</div>
        </div>
      </section>
    </article>`;
    document.body.append(root);
    const reader = createReader(root, { mode: 'page' });
    const hiddenSvgBeforeTurn = root.querySelectorAll('#ov-2 svg.enc-balloon-shape').length;
    const overlapsBefore = findBalloonOverlaps(root).length;

    root.querySelector<HTMLElement>('#ov-b')!.dataset.encConnect = 'ov-a';
    reader.refresh();
    const overlapsAfterConnect = findBalloonOverlaps(root).length;

    reader.next();
    const visibleSvgAfterTurn = root.querySelectorAll('#ov-2 svg.enc-balloon-shape').length;
    reader.destroy();
    root.remove();
    return { hiddenSvgBeforeTurn, overlapsBefore, overlapsAfterConnect, visibleSvgAfterTurn };
  });
  expect(result).toEqual({
    hiddenSvgBeforeTurn: 0,
    overlapsBefore: 1,
    overlapsAfterConnect: 0,
    visibleSvgAfterTurn: 1,
  });
});

test('curved SFX arcs, Pretext message shrink-wrap, shaped inset halos and owner coordinates render and restore cleanly', async ({ page }) => {
  await page.goto(fixture);
  const result = await page.evaluate(async () => {
    const entry = '/reader.ts';
    const { createReader } = await import(entry);
    const root = document.createElement('div');
    root.className = 'enc-reader';
    root.style.width = '1000px';
    root.innerHTML = `<article class="enc-book"><section class="enc-page enc-layout--freeform" style="--enc-page-height: 700px;">
      <div id="owner-panel" class="enc-panel enc-panel--absolute" style="--enc-panel-border: 4px; --enc-panel-x: 100px; --enc-panel-y: 80px; --enc-panel-width: 800px; --enc-panel-height: 540px;">
        <ol class="enc-messages" style="width: 380px;">
          <li id="msg-wrap" class="enc-message enc-message--received">You've been home for ten whole minutes, are you coming?</li>
        </ol>
        <div id="circle-inset" class="enc-panel enc-panel--inset enc-panel--shape-circle" data-enc-callout="owner-panel:20,30,4" style="--enc-panel-x: 560px; --enc-panel-y: 260px; --enc-panel-width: 180px; --enc-panel-height: 180px;"></div>
        <span id="curved-sfx" class="enc-sfx" style="--enc-sfx-x: 340px; --enc-sfx-y: 40px; --enc-sfx-arc: 28deg; --enc-sfx-outline-width: 4px;">KRA-KOOM!</span>
      </div>
      <div id="owner-balloon" class="enc-balloon" data-enc-owner="owner-panel" data-enc-coords="owner" style="--enc-balloon-x: 50%; --enc-balloon-y: 25%; --enc-balloon-width: 220px;">Owner-projected line.</div>
    </section></article>`;
    document.body.append(root);
    const saved = root.outerHTML;
    const reader = createReader(root);
    await document.fonts.ready;
    reader.refresh();
    await new Promise((resolve) => requestAnimationFrame(resolve));

    const msg = root.querySelector<HTMLElement>('#msg-wrap')!;
    const sfx = root.querySelector<HTMLElement>('#curved-sfx')!;
    const halo = root.querySelector<SVGSVGElement>('.enc-panel-halo');
    const callout = root.querySelector<SVGSVGElement>('.enc-zoom-callout');
    const ownerBalloon = root.querySelector<HTMLElement>('#owner-balloon')!;

    const metrics = {
      msgWidth: msg.offsetWidth,
      sfxHasSvg: sfx.querySelector('svg.enc-sfx-svg textPath') !== null,
      sfxTextCount: (sfx.textContent ?? '').split('KRA-KOOM!').length - 1,
      hasHalo: halo !== null && halo.getAttribute('viewBox') === '0 0 180 180',
      hasCallout: callout !== null,
      balloonLeft: Number.parseFloat(ownerBalloon.style.left),
      balloonTop: Number.parseFloat(ownerBalloon.style.top),
    };
    reader.destroy();
    const restored = root.outerHTML === saved;
    root.remove();
    return { metrics, restored };
  });

  expect(result.restored).toBe(true);
  // 78% of 340px content box is ~265px; Pretext tight-wraps the 2-line bubble narrower with zero orphans.
  expect(result.metrics.msgWidth).toBeLessThan(255);
  expect(result.metrics.sfxHasSvg).toBe(true);
  expect(result.metrics.sfxTextCount).toBe(1);
  expect(result.metrics.hasHalo).toBe(true);
  expect(result.metrics.hasCallout).toBe(true);
  // 100px + 50% of 800px = 500px; 80px + 4px border + 25% of 532px = 217px.
  expect(result.metrics.balloonLeft).toBeCloseTo(500, 1);
  expect(result.metrics.balloonTop).toBeCloseTo(217, 1);
});
