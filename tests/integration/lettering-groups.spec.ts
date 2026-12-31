import { expect, test } from '@playwright/test';

const fixture = 'http://127.0.0.1:4175/measurement.html';

test('the Lettering Lab shows eight short stems and a single connected double balloon', async ({ page }) => {
  await page.goto('/labs/lettering/#groups');
  const study = page.locator('[data-balloon-groups]');
  await expect(study.locator('svg[data-enc-tails="1"]')).toHaveCount(9);
  await expect(study.locator('.enc-balloon-group svg')).toHaveAttribute('data-enc-compound', '2');
  await page.evaluate(() => document.fonts.ready);
  const clipped = await study.locator('svg path').evaluateAll(paths => paths.filter(path => {
    const box = path.getBoundingClientRect();
    const panel = path.closest('.enc-panel')!.getBoundingClientRect();
    return box.left < panel.left || box.top < panel.top || box.right > panel.right || box.bottom > panel.bottom;
  }).length);
  expect(clipped).toBe(0);
});

test('paragraphs stay live, share one outline and reflow together before and after zoom', async ({ page }) => {
  await page.goto(fixture);
  const result = await page.evaluate(async () => {
    const entry = '/measurement.ts';
    const { createReader, measureLettering } = await import(entry);
    const root = document.createElement('div');
    root.className = 'enc-reader';
    root.innerHTML = `<article class="enc-book"><section class="enc-page" style="--enc-page-height: 900px">
      <div class="enc-balloon-group" data-enc-tail="top bottom" style="--enc-balloon-tail-length: 48px">
        <p class="lead">Wait.</p>
        <p>The lights are still on <em>upstairs</em>. Did you hear the door open?</p>
      </div>
    </section></article>`;
    document.body.append(root);
    await document.fonts.ready;
    const original = root.outerHTML;
    const group = root.querySelector<HTMLElement>('.enc-balloon-group')!;
    const first = group.querySelector('p')!;
    const last = group.querySelector('p:last-child') as HTMLElement;
    const emphasis = last.querySelector('em')!;
    const reader = createReader(root, { zoom: 'actual' });
    await document.fonts.ready;
    const settled = () => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done())));
    await settled();
    const { rendered } = await measureLettering(last);
    await document.fonts.ready;
    await settled();
    const outline = group.querySelector('svg')!;
    const path = outline.querySelector('path')!;
    const box = path.getBBox();
    const initial = {
      outlines: group.querySelectorAll('svg').length,
      count: outline.dataset.encCompound,
      tails: outline.dataset.encTails,
      top: box.y,
      bottom: box.y + box.height - last.offsetTop - last.offsetHeight,
      stagger: last.offsetLeft - first.offsetLeft,
      gap: last.offsetTop - first.offsetHeight,
      wider: last.offsetWidth > first.offsetWidth,
      overflow: rendered.overflow,
      live: emphasis === last.querySelector('em'),
    };
    const before = path.getAttribute('d');
    reader.setZoom(0.6);
    await settled();
    const stable = before === path.getAttribute('d');
    const y = last.offsetTop;
    const extra = document.createTextNode(' There was a long silence before the next knock came.');
    first.append(extra);
    reader.refresh();
    await settled();
    const grew = last.offsetTop > y && last.offsetTop - first.offsetHeight === initial.gap;
    extra.remove();
    const third = document.createElement('p');
    third.textContent = 'Nothing.';
    group.append(third);
    group.setAttribute('data-enc-tail', '');
    reader.refresh();
    await settled();
    const triple = [outline.dataset.encCompound, group.querySelectorAll('svg').length, outline.hasAttribute('data-enc-tails'), third.offsetLeft];
    third.remove();
    group.setAttribute('data-enc-tail', 'top bottom');
    reader.refresh();
    await settled();
    const removed = third.outerHTML;
    reader.destroy();
    const restored = root.outerHTML === original;
    root.remove();
    return { initial, stable, grew, triple, removed, restored };
  });
  expect(result.initial).toMatchObject({ outlines: 1, count: '2', tails: '2', wider: true, overflow: false, live: true });
  expect(result.initial.top).toBeCloseTo(-46.5, 0);
  expect(Math.abs(result.initial.bottom - 46.5)).toBeLessThan(1);
  expect(result.initial.stagger).toBeGreaterThan(0);
  expect(result.initial.gap).toBeGreaterThan(0);
  expect(result.stable).toBe(true);
  expect(result.grew).toBe(true);
  expect(result.triple).toEqual(['3', 1, false, 0]);
  expect(result.removed).toBe('<p>Nothing.</p>');
  expect(result.restored).toBe(true);
});

test('groups accept speaker coordinates alongside directions and isolate invalid targets', async ({ page }) => {
  await page.goto(fixture);
  const result = await page.evaluate(async () => {
    const entry = '/measurement.ts';
    const { createReader } = await import(entry);
    const root = document.createElement('div');
    root.className = 'enc-reader';
    root.innerHTML = `<article class="enc-book"><section class="enc-page" style="--enc-page-height: 700px">
      <div class="enc-panel" id="room" style="--enc-panel-height: 700px">
        <div class="enc-balloon-group" data-enc-tail="top room:85,80"><p>One.</p><p>Two.</p></div>
        <div class="enc-balloon-group" style="--enc-balloon-x: 60%" data-enc-tail="left wrong 90,90"><p>Solo.</p></div>
      </div>
    </section></article>`;
    document.body.append(root);
    const warnings: string[] = [];
    root.addEventListener('enc:composition-warning', event => warnings.push((event as CustomEvent).detail.reason));
    const reader = createReader(root);
    const tails = [...root.querySelectorAll('svg')].map(svg => svg.dataset.encTails);
    reader.destroy();
    root.remove();
    return { tails, warnings };
  });
  expect(result.tails).toEqual(['2', '2']);
  expect(result.warnings).toEqual(['invalid-tail-target']);
});
