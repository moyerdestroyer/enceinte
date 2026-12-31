import { expect, test } from '@playwright/test';

type TestReader = {
  position: { pageId: string | null; stageIndex: number };
  next: () => boolean;
  goTo: (target: string) => boolean;
  destroy: () => void;
};

test.beforeEach(async ({ page }) => {
  await page.goto('http://127.0.0.1:4175/reader-modes.html');
  await page.evaluate(async () => {
    const entry = '/reader-modes.ts';
    const { ltrReader, rtlReader } = await import(entry);
    ltrReader.destroy();
    rtlReader.destroy();
    document.body.innerHTML = '';
    history.replaceState(null, '', location.pathname);
  });
});

test('prose-only books traverse all five modes, reject numeric stage jumps and restore exactly on destroy', async ({ page }) => {
  const out = await page.evaluate(async () => {
    const entry = '/reader-modes.ts';
    const { createReader } = await import(entry);
    const root = document.createElement('div');
    root.className = 'enc-reader';
    root.style.cssText = 'width: 600px; height: 420px; overflow: auto';
    root.innerHTML = '<article class="enc-book"><section class="enc-prose" id="pa"><p>Alpha</p></section>' +
      '<section class="enc-prose" id="pb"><p>Beta</p></section>' +
      '<section class="enc-prose" id="pc"><p>Gamma</p></section></article>';
    document.body.append(root);
    const savedOuter = root.outerHTML;
    const reader = createReader(root, { mode: 'page' });
    const modes = ['continuous', 'continuous-spread', 'page', 'spread', 'panel'] as const;
    const rows = [];
    for (const mode of modes) {
      reader.setMode(mode);
      reader.goTo('pa');
      const start = { ...reader.position };
      reader.next();
      const mid = { ...reader.position };
      reader.next();
      const end = { ...reader.position };
      const nextAtEnd = reader.next();
      reader.setZoom(0.6);
      rows.push({
        mode, stages: reader.stages.length, spreads: reader.spreads.length,
        start: [start.pageId, start.stageIndex, start.proseIndex, start.stopIndex, start.stopCount, start.canPrevious],
        mid: [mid.pageId, mid.proseIndex, mid.canPrevious, mid.canNext],
        end: [end.pageId, end.proseIndex, end.canNext], nextAtEnd,
        numericJump: reader.goTo(0), panelIndex: end.panelIndex,
        scaleAfterZoom: reader.scale,
      });
    }
    reader.goTo('pc');
    reader.setMode('panel');
    const proseInPanel = { ...reader.position };
    reader.destroy();
    return { rows, proseInPanel, restored: root.outerHTML === savedOuter, slotsLeft: document.querySelectorAll('.enc-stage-slot').length };
  });

  for (const row of out.rows) {
    expect(row.stages).toBe(0);
    expect(row.spreads).toBe(0);
    expect(row.start).toEqual(['pa', -1, 0, 0, 3, false]);
    expect(row.mid).toEqual(['pb', 1, true, true]);
    expect(row.end).toEqual(['pc', 2, false]);
    expect(row.nextAtEnd).toBe(false);
    expect(row.numericJump).toBe(false);
    expect(row.panelIndex).toBeUndefined();
    expect(Number.isFinite(row.scaleAfterZoom)).toBe(true);
  }
  expect(out.proseInPanel.pageId).toBe('pc');
  expect(out.proseInPanel.stageIndex).toBe(-1);
  expect(out.proseInPanel.panelIndex).toBeUndefined();
  expect(out.restored).toBe(true);
  expect(out.slotsLeft).toBe(0);
});

test('mixed comic, authored spread and prose traverse every stop in all five modes for LTR and RTL', async ({ page }) => {
  const out = await page.evaluate(async () => {
    const entry = '/reader-modes.ts';
    const { createReader } = await import(entry);
    const result = [];
    for (const direction of ['ltr', 'rtl']) {
      const root = document.createElement('div');
      root.className = 'enc-reader';
      root.style.cssText = 'width: 900px; height: 500px; overflow: auto';
      root.innerHTML = `<article class="enc-book" data-enc-direction="${direction}">
        <section class="enc-page" id="pa" data-enc-number="1" style="--enc-page-height: 800px"><div class="enc-panel" style="--enc-panel-height: 300px">A</div></section>
        <section class="enc-spread" id="wide" data-enc-number="2-3" style="--enc-page-height: 700px"><div class="enc-panel" style="--enc-panel-height: 300px">Wide</div></section>
        <section class="enc-prose" id="note"><p>Interlude paragraph.</p></section>
        <section class="enc-page" id="pb" data-enc-number="4" style="--enc-page-height: 800px"><div class="enc-panel" style="--enc-panel-height: 300px">B</div></section>
        <section class="enc-page" id="pc" data-enc-number="5" style="--enc-page-height: 800px"><div class="enc-panel" style="--enc-panel-height: 300px">C</div></section>
      </article>`;
      document.body.append(root);
      const savedOuter = root.outerHTML;
      const reader = createReader(root, { mode: 'continuous' });
      const spreads = reader.spreads.map((tuple: readonly number[]) => [...tuple]);
      const resolvedDirection = reader.direction;
      const modes = ['continuous', 'continuous-spread', 'page', 'spread', 'panel'] as const;
      const walks = [];
      for (const mode of modes) {
        reader.setMode(mode);
        reader.goTo({ stageIndex: 0 });
        const seenIds = new Set<string | null>(reader.position.visibleIds);
        const startIndex = reader.position.stopIndex;
        let forwardSteps = 0;
        while (reader.next() && forwardSteps < 40) {
          forwardSteps++;
          for (const id of reader.position.visibleIds) seenIds.add(id);
        }
        const canNextAtEnd = reader.position.canNext;
        const lastVisible = [...reader.position.visibleIds].sort();
        let backSteps = 0;
        while (reader.previous() && backSteps < 50) backSteps++;
        walks.push({
          mode, startIndex, canNextAtEnd, lastVisible,
          backAtStart: reader.position.stopIndex === 0 && !reader.position.canPrevious,
          previousAtStart: reader.previous(), forwardSteps,
          sawAllIds: ['pa', 'wide', 'note', 'pb', 'pc'].every((id) => seenIds.has(id)),
        });
      }
      reader.destroy();
      result.push({ direction, resolvedDirection, spreads, walks, restored: root.outerHTML === savedOuter });
      root.remove();
    }
    return result;
  });

  for (const run of out) {
    expect(run.restored).toBe(true);
    expect(run.resolvedDirection).toBe(run.direction);
    expect(run.spreads.at(-1)).toEqual([2, 3]);
    for (const walk of run.walks) {
      expect(walk.startIndex, `${run.direction} ${walk.mode}`).toBe(0);
      expect(walk.canNextAtEnd).toBe(false);
      expect(walk.backAtStart).toBe(true);
      expect(walk.previousAtStart).toBe(false);
      expect(walk.sawAllIds).toBe(true);
      expect(walk.lastVisible).toEqual(walk.mode === 'spread' || walk.mode === 'continuous-spread' ? ['pb', 'pc'].sort() : ['pc']);
      expect(walk.forwardSteps).toBeLessThan(40);
    }
  }
});

test('position fields across mode, zoom, panel and resize transitions match documented survival rules', async ({ page }) => {
  const out = await page.evaluate(async () => {
    const entry = '/reader-modes.ts';
    const { createReader } = await import(entry);
    const root = document.createElement('div');
    root.className = 'enc-reader';
    root.style.cssText = 'width: 800px; height: 500px; overflow: auto';
    root.innerHTML = `<article class="enc-book">
      <section class="enc-page" id="p1" style="--enc-page-height: 900px">
        <div class="enc-panel" style="--enc-panel-height: 200px"></div><div class="enc-panel" style="--enc-panel-height: 200px"></div>
        <div class="enc-panel" style="--enc-panel-height: 200px"></div><div class="enc-panel" style="--enc-panel-height: 200px"></div>
      </section>
      <section class="enc-page" id="p2" style="--enc-page-height: 900px">
        <div class="enc-panel" style="--enc-panel-height: 200px"></div><div class="enc-panel" style="--enc-panel-height: 200px"></div>
        <div class="enc-panel" style="--enc-panel-height: 200px"></div><div class="enc-panel" style="--enc-panel-height: 200px"></div>
      </section>
      <section class="enc-prose" id="note"><p>Notes</p></section>
    </article>`;
    document.body.append(root);
    const events: string[] = [];
    root.addEventListener('enc:position-change', () => events.push('position-change'));
    root.addEventListener('enc:page-enter', () => events.push('page-enter'));
    root.addEventListener('enc:page-exit', () => events.push('page-exit'));
    const reader = createReader(root, { mode: 'continuous' });
    reader.goTo({ pageId: 'p2', offsetY: 0.3 });
    const cont = { ...reader.position };

    reader.setMode('page');
    const paged = { ...reader.position };
    reader.setMode('panel');
    const panelStart = { ...reader.position };
    events.length = 0;
    const stepped = reader.next();
    const panelStep = { ...reader.position };
    const panelStepEvents = events.splice(0);

    reader.setZoom(1.5);
    const panelAfterZoom = { ...reader.position };
    reader.setMode('spread');
    const spreadAfterPanel = { ...reader.position };

    reader.goTo('note');
    reader.setMode('panel');
    const prosePanel = { ...reader.position };
    reader.setMode('continuous');
    reader.goTo({ pageId: 'p2', offsetY: 0.25 });
    const beforeResize = { ...reader.position };
    root.style.width = '600px';
    await new Promise((resolve) => setTimeout(resolve, 120));
    const afterResize = { ...reader.position };
    reader.destroy();
    root.remove();
    return { cont, paged, panelStart, stepped, panelStep, panelStepEvents, panelAfterZoom, spreadAfterPanel, prosePanel, beforeResize, afterResize };
  });

  expect(out.cont.pageId).toBe('p2');
  expect(out.paged.pageId).toBe('p2');
  expect(out.paged.stopIndex).toBe(out.cont.stopIndex);
  expect(out.panelStart.pageId).toBe('p2');
  expect(out.panelStart.panelIndex).toBe(0);
  expect(out.panelStart.panelCount).toBe(4);
  expect(out.stepped).toBe(true);
  expect(out.panelStep.panelIndex).toBe(1);
  expect(out.panelStep.pageId).toBe('p2');
  expect(out.panelStep.stopIndex).toBe(out.panelStart.stopIndex);
  expect(out.panelStepEvents).toEqual(['position-change']);
  expect(out.panelAfterZoom.panelIndex).toBe(1);
  expect(out.spreadAfterPanel.panelIndex).toBeUndefined();
  expect(out.prosePanel.pageId).toBe('note');
  expect(out.prosePanel.stageIndex).toBe(-1);
  expect(out.prosePanel.panelIndex).toBeUndefined();
  expect(out.afterResize.pageId).toBe(out.beforeResize.pageId);
  expect(Math.abs(out.afterResize.offsetY - out.beforeResize.offsetY)).toBeLessThan(0.12);
});

test('two readers stay keyboard-scoped and modifier chords, inputs, Home/End and teardown follow contract', async ({ page }) => {
  await page.evaluate(async () => {
    const entry = '/reader-modes.ts';
    const { createReader } = await import(entry);
    const build = (id: string) => {
      const root = document.createElement('div');
      root.className = 'enc-reader';
      root.id = id;
      root.tabIndex = 0;
      root.style.cssText = 'width: 500px; height: 400px; overflow: auto';
      root.innerHTML = `<article class="enc-book">
        <section class="enc-page" id="${id}-1" style="--enc-page-height: 600px"><div class="enc-panel" style="--enc-panel-height: 300px">First</div></section>
        <section class="enc-page" id="${id}-2" style="--enc-page-height: 600px"><div class="enc-panel" style="--enc-panel-height: 300px"><input aria-label="Field ${id}" type="text"> Second</div></section>
        <section class="enc-page" id="${id}-3" style="--enc-page-height: 600px"><div class="enc-panel" style="--enc-panel-height: 300px">Third</div></section>
      </article>`;
      document.body.append(root);
      return { root, saved: root.outerHTML };
    };
    const a = build('ra');
    const b = build('rb');
    const win = window as unknown as { __ra: TestReader; __rb: TestReader; __saved: [string, string] };
    win.__ra = createReader(a.root, { mode: 'page' });
    win.__rb = createReader(b.root, { mode: 'page' });
    win.__saved = [a.saved, b.saved];
    a.root.focus();
  });

  const posOf = (which: '__ra' | '__rb') => page.evaluate((key) => {
    const r = (window as unknown as Record<'__ra' | '__rb', TestReader>)[key]!;
    return r.position.pageId;
  }, which);

  await page.keyboard.press('ArrowRight');
  expect(await posOf('__ra')).toBe('ra-2');
  expect(await posOf('__rb')).toBe('rb-1');

  await page.locator('#ra').focus();
  for (const chord of ['Shift+ArrowRight', 'Shift+PageDown', 'Alt+ArrowRight', 'Control+ArrowRight', 'Meta+ArrowRight']) {
    await page.keyboard.press(chord);
  }
  expect(await posOf('__ra')).toBe('ra-2');

  await page.getByLabel('Field ra').focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('PageDown');
  expect(await posOf('__ra')).toBe('ra-2');

  await page.locator('#ra').focus();
  await page.keyboard.press('End');
  expect(await posOf('__ra')).toBe('ra-3');
  await page.keyboard.press('Home');
  expect(await posOf('__ra')).toBe('ra-1');

  const restored = await page.evaluate(() => {
    const win = window as unknown as { __ra: TestReader; __rb: TestReader; __saved: [string, string] };
    win.__ra.destroy();
    win.__rb.destroy();
    const current = [document.querySelector('#ra')!.outerHTML, document.querySelector('#rb')!.outerHTML];
    return current.join('|') === win.__saved.join('|');
  });
  expect(restored).toBe(true);
});

test('hash history fires one position-change per Back and un-id prose never writes a hash', async ({ page }) => {
  await page.evaluate(async () => {
    const entry = '/reader-modes.ts';
    const { createReader } = await import(entry);
    const root = document.createElement('div');
    root.className = 'enc-reader';
    root.style.cssText = 'width: 700px; height: 400px; overflow: auto';
    root.innerHTML = `<article class="enc-book">
      <section class="enc-page" id="ha" style="--enc-page-height: 1200px">A</section>
      <section class="enc-prose"><p>Un-id prose</p></section>
      <section class="enc-page" id="hb" style="--enc-page-height: 1200px">B</section>
    </article>`;
    document.body.append(root);
    const win = window as unknown as { __hr: TestReader; __hashEvents: number };
    win.__hr = createReader(root, { mode: 'page', hash: true }) as unknown as TestReader;
    win.__hashEvents = 0;
    root.addEventListener('enc:position-change', () => { win.__hashEvents++; });
    win.__hr.goTo('hb');
  });
  expect(await page.evaluate(() => location.hash)).toBe('#hb');

  await page.evaluate(() => {
    const win = window as unknown as { __hr: TestReader };
    win.__hr.goTo('ha');
    win.__hr.next();
  });
  expect(await page.evaluate(() => location.hash)).toBe('#ha');

  await page.evaluate(() => {
    const win = window as unknown as { __hr: TestReader; __hashEvents: number };
    win.__hr.goTo('hb');
    win.__hashEvents = 0;
  });
  await page.goBack();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __hr: TestReader }).__hr.position.pageId)).toBe('ha');
  expect(await page.evaluate(() => ({
    events: (window as unknown as { __hashEvents: number }).__hashEvents,
    hash: location.hash,
  }))).toEqual({ events: 1, hash: '#ha' });
});

test('panel-mode transitions disable under reader and OS reduced motion and focus recovers when a hidden control is left behind', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const result = await page.evaluate(async () => {
    const entry = '/reader-modes.ts';
    const { createReader } = await import(entry);
    const root = document.createElement('div');
    root.className = 'enc-reader';
    root.style.cssText = 'width: 700px; height: 500px';
    root.innerHTML = `<article class="enc-book">
      <section class="enc-page" id="m1" style="--enc-page-height: 800px"><div class="enc-panel" style="--enc-panel-height: 300px"><button id="btn-m1">Focusable</button></div></section>
      <section class="enc-page" id="m2" style="--enc-page-height: 800px"><div class="enc-panel" style="--enc-panel-height: 300px">Two</div></section>
    </article>`;
    document.body.append(root);
    const reader = createReader(root, { mode: 'panel' });
    const pageEl = root.querySelector<HTMLElement>('#m1')!;
    const initialTransition = getComputedStyle(pageEl).transitionDuration;
    reader.setMotion('reduced');
    const reducedByApi = getComputedStyle(pageEl).transitionDuration;
    reader.setMotion('auto');
    root.querySelector<HTMLElement>('#btn-m1')!.focus();
    const focusBefore = document.activeElement?.id;
    reader.next();
    const focusMovedToRoot = document.activeElement === root;
    const tempTabIndex = root.getAttribute('tabindex');
    reader.destroy();
    const tabIndexAfterDestroy = root.getAttribute('tabindex');
    root.remove();
    return { initialTransition, reducedByApi, focusBefore, focusMovedToRoot, tempTabIndex, tabIndexAfterDestroy };
  });
  expect(result.initialTransition).not.toBe('0s');
  expect(result.reducedByApi).toBe('0s');
  expect(result.focusBefore).toBe('btn-m1');
  expect(result.focusMovedToRoot).toBe(true);
  expect(result.tempTabIndex).toBe('-1');
  expect(result.tabIndexAfterDestroy).toBeNull();

  await page.emulateMedia({ reducedMotion: 'reduce' });
  const osTransition = await page.evaluate(async () => {
    const entry = '/reader-modes.ts';
    const { createReader } = await import(entry);
    const root = document.createElement('div');
    root.className = 'enc-reader';
    root.style.cssText = 'width: 700px; height: 500px';
    root.innerHTML = `<article class="enc-book"><section class="enc-page" style="--enc-page-height: 800px"><div class="enc-panel">One</div></section></article>`;
    document.body.append(root);
    const reader = createReader(root, { mode: 'panel', motion: 'auto' });
    const duration = getComputedStyle(root.querySelector<HTMLElement>('.enc-page')!).transitionDuration;
    const motion = reader.motion;
    reader.destroy();
    root.remove();
    return { duration, motion };
  });
  expect(osTransition.duration).toBe('0s');
  expect(osTransition.motion).toBe('reduced');
});

test('print media reveals hidden stages and removes scale transforms, then screen mode and destroy restore', async ({ page }) => {
  await page.goto('http://127.0.0.1:4175/reader-modes.html');
  await page.evaluate(async () => {
    const entry = '/reader-modes.ts';
    const { ltrReader, rtlReader, createReader } = await import(entry);
    ltrReader.destroy();
    rtlReader.destroy();
    const root = document.createElement('div');
    root.className = 'enc-reader';
    root.id = 'print-reader';
    root.style.cssText = 'width: 700px; height: 500px; overflow: auto';
    root.innerHTML = `<article class="enc-book" lang="en">
      <section class="enc-page" id="pr-a" style="--enc-page-height: 900px"><div class="enc-panel" style="--enc-panel-height: 300px">A</div></section>
      <section class="enc-spread enc-layout--cuts-column" id="pr-b" style="--enc-page-height: 900px">
        <div class="enc-panel" data-enc-effect="rise" data-enc-trigger="manual">
          <div class="enc-balloon-group" data-enc-tail="bottom"><p>B</p><p>Second</p></div>
        </div>
        <div class="enc-panel"></div>
      </section>
      <section class="enc-prose" id="pr-prose"><p>Print prose stop</p></section>
    </article>`;
    document.body.append(root);
    const win = window as unknown as { __pr?: { destroy: () => void; mode: string; position: { pageId: string | null } } };
    win.__pr = createReader(root, { mode: 'page' }) as unknown as { destroy: () => void; mode: string; position: { pageId: string | null } };
  });

  const screenState = async () => page.evaluate(() => {
    const slotB = document.querySelector<HTMLElement>('#pr-b')!.closest<HTMLElement>('.enc-stage-slot')!;
    const stageA = document.querySelector<HTMLElement>('#pr-a')!;
    const prose = document.querySelector<HTMLElement>('#pr-prose')!;
    return {
      slotBDisplay: getComputedStyle(slotB).display,
      proseDisplay: getComputedStyle(prose).display,
      transformA: getComputedStyle(stageA).transform,
      widthA: stageA.getBoundingClientRect().width,
      position: getComputedStyle(stageA).position,
    };
  });
  const before = await screenState();
  expect(before.slotBDisplay).toBe('none');
  expect(before.proseDisplay).toBe('none');
  expect(before.transformA).not.toBe('none');
  expect(before.widthA).toBeLessThan(1000);

  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('#pr-b .enc-panel-frame')).toHaveCount(2);
  await expect(page.locator('#pr-b [data-enc-compound="2"]')).toHaveCount(1);
  await expect(page.locator('#pr-b [data-enc-effect]')).toHaveCSS('opacity', '1');
  expect((await page.locator('#pr-b').boundingBox())!.width).toBeCloseTo(700, 0);
  const printed = await screenState();
  expect(printed.slotBDisplay).not.toBe('none');
  expect(printed.proseDisplay).toBe('block');
  expect(printed.transformA).toBe('none');
  expect(printed.widthA).toBeCloseTo(700, 0);
  expect(printed.position).toBe('relative');

  await page.emulateMedia({ media: 'screen' });
  await expect(page.locator('#pr-b')).toBeHidden();
  const backToScreen = await screenState();
  expect(backToScreen.slotBDisplay).toBe('none');
  expect(backToScreen.transformA).not.toBe('none');

  const afterDestroy = await page.evaluate(() => {
    (window as unknown as { __pr: { destroy: () => void; mode: string } }).__pr.destroy();
    return {
      slots: document.querySelectorAll('.enc-stage-slot').length,
      proseHidden: document.querySelector<HTMLElement>('#pr-prose')!.hasAttribute('data-enc-hidden'),
      enhanced: document.querySelector('#print-reader')!.hasAttribute('data-enc-enhanced'),
    };
  });
  expect(afterDestroy).toEqual({ slots: 0, proseHidden: false, enhanced: false });
});
