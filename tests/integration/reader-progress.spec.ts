import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('http://127.0.0.1:4175/reader-modes.html');
  await page.evaluate(async () => {
    const entry = '/reader-modes.ts';
    const { ltrReader, rtlReader } = await import(entry);
    ltrReader.destroy();
    rtlReader.destroy();
    document.body.innerHTML = '<div class="enc-reader"><article class="enc-book">' +
      ['one', 'two', 'part@10%雪'].map(id =>
        '<section class="enc-prose" style="height:2000px" id="' + id + '">' + id + '</section>').join('') +
      '</article></div>';
  });
});

test('window page turns expose the beginning and paged scroll updates progress', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const entry = '/reader-modes.ts';
    const { createReader } = await import(entry);
    const reader = createReader(document.querySelector('.enc-reader'), { mode: 'page' });
    scrollTo(0, 808);
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const offset = reader.position.offsetY;
    reader.next();
    return [offset, document.getElementById('two')!.getBoundingClientRect().top];
  });
  expect(result[0]).toBeCloseTo(0.4);
  expect(Math.abs(result[1]!)).toBeLessThan(2);
});

test('Back restores a hashless initial stop and reserved IDs survive reload', async ({ page }) => {
  const hash = await page.evaluate(async () => {
    const entry = '/reader-modes.ts';
    const { createReader } = await import(entry);
    history.replaceState({ host: 42 }, '', location.pathname);
    const root = document.querySelector('.enc-reader')!;
    const reader = createReader(root, { mode: 'page', hash: true });
    reader.next();
    reader.next();
    reader.destroy();
    const restored = createReader(root, { mode: 'page', hash: true });
    return [restored.position.pageId, history.state.host];
  });
  expect(hash).toEqual(['part@10%雪', 42]);
  await page.goBack();
  await expect(page.locator('#two')).toBeVisible();
  await page.goBack();
  await expect(page.locator('#one')).toBeVisible();
  await page.goForward();
  await expect(page.locator('#two')).toBeVisible();
});

test('data-enc-hash, data-enc-mode and data-enc-zoom initial attributes work and yield to explicit options', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const entry = '/reader-modes.ts';
    const { createReader } = await import(entry);
    history.replaceState(null, '', location.pathname + '#two@50');
    const root = document.querySelector<HTMLElement>('.enc-reader')!;
    root.setAttribute('data-enc-hash', '');
    root.setAttribute('data-enc-mode', 'page');
    root.setAttribute('data-enc-zoom', 'fit-composition');
    const fromAttributes = createReader(root);
    const attrState = {
      pageId: fromAttributes.position.pageId, offsetY: fromAttributes.position.offsetY,
      zoom: fromAttributes.zoom, mode: fromAttributes.mode,
    };
    fromAttributes.destroy();

    root.setAttribute('data-enc-zoom', 'fit-width');
    const overridden = createReader(root, { hash: false, zoom: 'actual' });
    const beforeHash = location.hash;
    overridden.goTo('one');
    overridden.goTo('two');
    const overrideState = {
      zoom: overridden.zoom, mode: overridden.mode, pageId: overridden.position.pageId,
      hashUnchanged: location.hash === beforeHash,
    };
    overridden.destroy();
    history.replaceState(null, '', location.pathname);
    root.removeAttribute('data-enc-hash');
    root.removeAttribute('data-enc-mode');
    root.removeAttribute('data-enc-zoom');
    return { attrState, overrideState };
  });
  expect(result.attrState.pageId).toBe('two');
  expect(result.attrState.offsetY).toBeCloseTo(0.5);
  expect(result.attrState.zoom).toBe('fit-composition');
  expect(result.attrState.mode).toBe('page');
  expect(result.overrideState).toEqual({ zoom: 'actual', mode: 'page', pageId: 'two', hashUnchanged: true });
});

test('short final section wins at the bottom of a scrolling reader', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const entry = '/reader-modes.ts';
    const { createReader } = await import(entry);
    const root = document.querySelector<HTMLElement>('.enc-reader')!;
    root.style.height = '600px';
    document.querySelector<HTMLElement>('section:last-child')!.style.height = '100px';
    const reader = createReader(root);
    reader.goTo('part@10%雪');
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    return reader.position;
  });
  expect(result.canNext).toBe(false);
  expect(result.pageId).toBe('part@10%雪');
});

test('continuous spread steps by row and retains an explicitly selected right page', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const entry = '/reader-modes.ts';
    const { createReader } = await import(entry);
    const root = document.querySelector<HTMLElement>('.enc-reader')!;
    root.style.height = '400px';
    for (const section of root.querySelectorAll('section')) section.className = 'enc-page';
    const reader = createReader(root, { mode: 'continuous-spread' });
    reader.goTo('two');
    root.scrollTop = 80;
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const selected = reader.position;
    reader.next();
    const last = reader.position;
    reader.previous();
    return [selected.pageId, selected.visibleIds, selected.canPrevious, last.stopIndex, reader.position.stopIndex];
  });
  expect(result).toEqual(['two', ['one', 'two'], false, 2, 0]);
});
