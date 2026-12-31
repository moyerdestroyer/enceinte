import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

// M0 architectural spike gate (tech-design.md §12). Design-space constants
// mirror fixtures/breakout.html; CSS performs the rendering, these assertions
// independently re-derive the expected geometry.
const PAGE = { width: 1000, height: 1400 };
const P3 = { x: 40, y: 400, width: 440, height: 320, rotate: -3 };
const P4 = { x: 520, y: 400, width: 440, height: 320 };
const ANCHOR_FLAT = { x: P4.x + P4.width, y: P4.y + P4.height / 2 };
const ANCHOR_ROTATED = (() => {
  const radians = (P3.rotate * Math.PI) / 180;
  const half = P3.width / 2;
  return {
    x: P3.x + P3.width / 2 + half * Math.cos(radians),
    y: P3.y + P3.height / 2 + half * Math.sin(radians),
  };
})();

async function init(page: Page, width: number) {
  await page.goto('http://127.0.0.1:4175/breakout.html');
  await page.evaluate(async (readerWidth) => {
    document.querySelector<HTMLElement>('#breakout')!.style.width = `${readerWidth}px`;
    const entry = '/breakout.ts';
    const { createReader } = await import(entry);
    createReader(document.querySelector('#breakout'));
    await document.fonts.ready;
  }, width);
  await expect(page.locator('#breakout')).toHaveAttribute('data-enc-enhanced', '');
}

async function pageOrigin(page: Page) {
  const rect = await page.locator('#gate-page').evaluate((element) => {
    const box = element.getBoundingClientRect();
    return { left: box.left, top: box.top };
  });
  return rect;
}

for (const width of [1000, 600, 400]) {
  test(`geometry is invariant and anchors resolve at ${width}px`, async ({ page }) => {
    await init(page, width);
    const scale = width / PAGE.width;
    const origin = await pageOrigin(page);

    // Authored layout sizes are untouched by display scale.
    await expect(page.locator('#p1')).toHaveJSProperty('offsetWidth', 440);
    await expect(page.locator('#p1')).toHaveJSProperty('offsetHeight', 300);
    await expect(page.locator('#p3')).toHaveJSProperty('offsetWidth', 440);

    // Displayed geometry scales uniformly.
    const p4 = await page.locator('#p4').evaluate((element) => {
      const box = element.getBoundingClientRect();
      return { left: box.left, top: box.top, width: box.width, height: box.height };
    });
    expect(p4.left - origin.left).toBeCloseTo(P4.x * scale, 0);
    expect(p4.top - origin.top).toBeCloseTo(P4.y * scale, 0);
    expect(p4.width).toBeCloseTo(P4.width * scale, 0);

    // The rotated panel keeps its authored center.
    const p3 = await page.locator('#p3').evaluate((element) => {
      const box = element.getBoundingClientRect();
      return { cx: box.left + box.width / 2, cy: box.top + box.height / 2 };
    });
    expect(p3.cx - origin.left).toBeCloseTo((P3.x + P3.width / 2) * scale, 0);
    expect(p3.cy - origin.top).toBeCloseTo((P3.y + P3.height / 2) * scale, 0);

    // The shaped panel's frame derives from the same --enc-panel-shape geometry.
    await expect(page.locator('#p2')).toHaveAttribute('data-enc-outlined', '');
    await expect(page.locator('#p2 .enc-panel-frame path')).toHaveAttribute('d', /^M[\d., L]+Z$/);

    // Reference points resolve through untransformed and rotated panel spaces.
    for (const [id, point] of [['#anchor-flat', ANCHOR_FLAT], ['#anchor-rotated', ANCHOR_ROTATED]] as const) {
      const anchor = await page.locator(id).evaluate((element) => {
        const box = element.getBoundingClientRect();
        return { cx: box.left + box.width / 2, cy: box.top + box.height / 2 };
      });
      expect(anchor.cx - origin.left, `${id} x`).toBeCloseTo(point.x * scale, 0);
      expect(anchor.cy - origin.top, `${id} y`).toBeCloseTo(point.y * scale, 0);
    }
  });
}

for (const width of [1000, 400]) {
  test(`clipping, masks and stacking resolve at ${width}px`, async ({ page }) => {
    await init(page, width);
    const scale = width / PAGE.width;
    const origin = await pageOrigin(page);
    const at = (x: number, y: number) => page.evaluate(
      ({ px, py }: { px: number; py: number }) => {
        const hit = document.elementFromPoint(px, py);
        return hit ? `${hit.tagName.toLowerCase()}#${hit.id || hit.className}` : 'none';
      },
      { px: origin.left + x * scale, py: origin.top + y * scale },
    );

    // The rotated, scaled artwork is clipped by its fixed frame: a point just
    // above the frame's top edge is covered by the transformed art box but
    // must hit the panel behind it, never the image.
    const frame = await page.locator('.enc-art-frame').evaluate((element) => {
      const box = element.getBoundingClientRect();
      return { left: box.left, top: box.top, width: box.width };
    });
    const above = await page.evaluate(
      ({ px, py }: { px: number; py: number }) => {
        const hit = document.elementFromPoint(px, py);
        return hit ? hit.closest('#tilted-art') === null : false;
      },
      { px: frame.left + frame.width / 2, py: frame.top - 6 * scale },
    );
    expect(above, 'art is masked by its frame').toBe(true);

    // The polygon clip removes the panel's top-left corner from hit testing.
    expect(await at(532, 52)).not.toContain('p2');
    expect(await at(740, 190)).toContain('p2');

    // Breakout art from the flat panel paints above the lower neighbor.
    // The probe point hugs the art's right edge, clear of lettering above it.
    const artOverlap = await page.evaluate((ratio) => {
      const art = document.querySelector('#overhang-art')!.getBoundingClientRect();
      const neighbor = document.querySelector('#p5')!.getBoundingClientRect();
      return { x: art.right - 30 * ratio, y: (neighbor.top + art.bottom) / 2, crossed: art.bottom > neighbor.top };
    }, scale);
    expect(artOverlap.crossed, 'art crosses into the neighbor').toBe(true);
    const artHit = await page.evaluate(
      ({ px, py }: { px: number; py: number }) => document.elementFromPoint(px, py)?.closest('#overhang-art') !== null,
      { px: artOverlap.x, py: artOverlap.y },
    );
    expect(artHit, 'breakout art paints above the neighbor panel').toBe(true);

    // Breakout balloon from the flat panel paints above the lower neighbor.
    // The probe sits inside its rounded right-bottom overlap, clear of the external balloon above it.
    const flatOverlap = await page.evaluate((ratio) => {
      const balloon = document.querySelector('#b-flat')!.getBoundingClientRect();
      const neighbor = document.querySelector('#p5')!.getBoundingClientRect();
      return { x: balloon.right - 32 * ratio, y: neighbor.top + 6 * ratio, crossed: balloon.bottom > neighbor.top };
    }, scale);
    expect(flatOverlap.crossed, 'balloon crosses into the neighbor').toBe(true);
    const flatHit = await page.evaluate(
      ({ px, py }: { px: number; py: number }) => document.elementFromPoint(px, py)?.closest('#b-flat') !== null,
      { px: flatOverlap.x, py: flatOverlap.y },
    );
    expect(flatHit, 'breakout balloon paints above the neighbor panel').toBe(true);

    // Nested breakout from the rotated panel paints above the flat neighbor.
    const transformedOverlap = await page.evaluate(() => {
      const balloon = document.querySelector('#b-transformed')!.getBoundingClientRect();
      const neighbor = document.querySelector('#p4')!.getBoundingClientRect();
      return { x: (neighbor.left + balloon.right) / 2, y: balloon.top + balloon.height / 2, crossed: balloon.right > neighbor.left };
    });
    expect(transformedOverlap.crossed, 'balloon overhangs the rotated panel').toBe(true);
    const transformedHit = await page.evaluate(
      ({ px, py }: { px: number; py: number }) => document.elementFromPoint(px, py)?.closest('#b-transformed') !== null,
      { px: transformedOverlap.x, py: transformedOverlap.y },
    );
    expect(transformedHit, 'breakout escapes the transformed panel').toBe(true);

    // The external balloon paints above both owned panels.
    const external = await page.evaluate(() => {
      const balloon = document.querySelector('#b-external')!.getBoundingClientRect();
      return { cx: balloon.left + balloon.width / 2, cy: balloon.top + balloon.height / 2 };
    });
    const externalHit = await page.evaluate(
      ({ px, py }: { px: number; py: number }) => document.elementFromPoint(px, py)?.closest('#b-external') !== null,
      { px: external.cx, py: external.cy },
    );
    expect(externalHit).toBe(true);
  });
}

test('narrative order, single text instances, focus, selection and teardown hold', async ({ page }) => {
  await page.goto('http://127.0.0.1:4175/breakout.html');
  const result = await page.evaluate(async () => {
    const root = document.querySelector<HTMLElement>('#breakout')!;
    const original = root.outerHTML;
    const entry = '/breakout.ts';
    const { createReader } = await import(entry);
    const reader = createReader(root);

    const count = (text: string) => root.textContent!.split(text).length - 1;
    const owners = [...document.querySelector('#b-external')!.getAttribute('data-enc-owner')!.split(' ')]
      .every((id) => document.querySelector(`#gate-page > #${id}`) !== null);

    const selection = window.getSelection()!;
    selection.selectAllChildren(document.querySelector('#b-flat')!);
    const selectable = selection.toString().toLowerCase().includes('over the neighbor');
    selection.removeAllRanges();

    const enhanced = {
      trapped: count('Trapped overhang?'),
      flat: count('Over the neighbor'),
      external: count('Shared line over both'),
      owners,
      selectable,
    };
    reader.destroy();
    return { ...enhanced, restored: root.outerHTML === original };
  });
  expect(result).toEqual({ trapped: 1, flat: 1, external: 1, owners: true, selectable: true, restored: true });

  // Keyboard focus follows the authored order across nested and external lettering.
  await init(page, 1000);
  const sequence: string[] = [];
  for (let index = 0; index < 3; index++) {
    await page.keyboard.press('Tab');
    sequence.push(await page.evaluate(() => document.activeElement!.closest('.enc-balloon')!.id));
  }
  expect(sequence).toEqual(['b-transformed', 'b-flat', 'b-external']);
});

for (const width of [1000, 600, 400]) {
  test(`rotated breakout boxes preserve authored geometry inside a bordered band at ${width}px`, async ({ page }) => {
    await page.goto('http://127.0.0.1:4175/breakout.html');
    const result = await page.evaluate(async (readerWidth) => {
      await document.fonts.ready;
      const root = document.querySelector<HTMLElement>('#breakout')!;
      const panel = root.querySelector<HTMLElement>('#p3')!;
      const band = document.createElement('div');
      band.className = 'enc-band';
      band.style.cssText = 'left: 100px; top: 80px; border: 5px solid; padding: 20px; --enc-band-width: 800px; --enc-band-height: 1000px';
      panel.before(band);
      band.append(panel);
      panel.style.transformOrigin = '20% 30%';
      panel.style.setProperty('--enc-lettering-size', '44px');
      panel.style.setProperty('--enc-paper', 'rgb(240, 220, 200)');
      const art = root.querySelector<HTMLElement>('#overhang-art')!.cloneNode(true) as HTMLElement;
      art.id = 'rotated-art';
      panel.append(art);
      const balloon = root.querySelector<HTMLElement>('#b-transformed')!;
      balloon.style.setProperty('--enc-balloon-fit', 'box');
      const stage = root.querySelector<HTMLElement>('#gate-page')!;
      const anchor = document.createElement('span');
      anchor.className = 'enc-anchor';
      anchor.dataset.encRef = 'p3:100,50';
      anchor.setAttribute('aria-hidden', 'true');
      stage.append(anchor);
      const sourcePanel = panel.getBoundingClientRect();
      const sourceStage = stage.getBoundingClientRect();
      const radians = -3 * Math.PI / 180;
      const expectedAnchor = {
        x: sourcePanel.x + sourcePanel.width / 2 + 220 * Math.cos(radians) - sourceStage.x,
        y: sourcePanel.y + sourcePanel.height / 2 + 220 * Math.sin(radians) - sourceStage.y,
      };
      const measure = () => {
        const origin = stage.getBoundingClientRect();
        const scale = origin.width / 1000;
        return [balloon, art].map((element) => {
          const rect = element.getBoundingClientRect();
          return { x: (rect.x - origin.x) / scale, y: (rect.y - origin.y) / scale,
            width: rect.width / scale, height: rect.height / scale };
        });
      };
      const before = measure();
      root.style.width = `${readerWidth}px`;
      const original = root.outerHTML;
      const entry = '/breakout.ts';
      const { createReader } = await import(entry);
      const reader = createReader(root);
      const after = measure();
      const anchorBox = anchor.getBoundingClientRect();
      const stageBox = stage.getBoundingClientRect();
      const scale = stageBox.width / 1000;
      const anchorError = {
        x: (anchorBox.x + anchorBox.width / 2 - stageBox.x) / scale - expectedAnchor.x,
        y: (anchorBox.y + anchorBox.height / 2 - stageBox.y) / scale - expectedAnchor.y,
      };
      reader.refresh();
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      const refreshed = measure();
      const inherited = { size: getComputedStyle(balloon).fontSize, paper: getComputedStyle(balloon.querySelector('svg')!).fill };
      const escaped = balloon.parentElement === band && art.parentElement === band;
      reader.destroy();
      return { before, after, refreshed, inherited, escaped, anchorError, restored: root.outerHTML === original };
    }, width);
    for (const boxes of [result.after, result.refreshed]) {
      boxes.forEach((box, index) => {
        for (const key of ['x', 'y', 'width', 'height'] as const) {
          expect(Math.abs(box[key] - result.before[index]![key]), `${index} ${key}`).toBeLessThan(0.1);
        }
      });
    }
    expect(result.inherited).toEqual({ size: '44px', paper: 'rgb(240, 220, 200)' });
    expect(result.escaped).toBe(true);
    expect(Math.abs(result.anchorError.x)).toBeLessThan(0.1);
    expect(Math.abs(result.anchorError.y)).toBeLessThan(0.1);
    expect(result.restored).toBe(true);
  });
}

test('initialization, refresh and resize retain focus, selection and updated panel-local percentages', async ({ page }) => {
  await page.goto('http://127.0.0.1:4175/breakout.html');
  const result = await page.evaluate(async () => {
    await document.fonts.ready;
    const root = document.querySelector<HTMLElement>('#breakout')!;
    const entry = '/breakout.ts';
    const { createReader } = await import(entry);
    const balloon = root.querySelector<HTMLElement>('#b-transformed')!;
    const link = balloon.querySelector<HTMLAnchorElement>('a')!;
    const selection = window.getSelection()!;
    link.focus({ preventScroll: true });
    const text = balloon.firstChild!;
    selection.setBaseAndExtent(text, 0, text, 7);
    const selected = selection.toString();
    const reader = createReader(root);
    const afterInitialization = { focused: document.activeElement === link, selected: selection.toString() };
    const settle = () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    reader.refresh(); await settle();
    const afterRefresh = { focused: document.activeElement === link, selected: selection.toString() };
    root.style.width = '400px';
    root.querySelector<HTMLElement>('#p3')!.style.setProperty('--enc-panel-width', '480px');
    await settle(); await settle();
    const afterResize = { focused: document.activeElement === link, selected: selection.toString(), width: Number.parseFloat(getComputedStyle(balloon).width) };
    reader.destroy();
    return { selected, afterInitialization, afterRefresh, afterResize, focusedAfterDestroy: document.activeElement === link };
  });
  expect(result.selected.length).toBeGreaterThan(0);
  expect(result.afterInitialization).toEqual({ focused: true, selected: result.selected });
  expect(result.afterRefresh).toEqual({ focused: true, selected: result.selected });
  expect(result.afterResize.focused).toBe(true);
  expect(result.afterResize.selected).toBe(result.selected);
  expect(result.afterResize.width).toBeCloseTo((480 - 6) * 0.7, 1);
  expect(result.focusedAfterDestroy).toBe(true);
});

test('unsafe narrative order retains source DOM and emits a scoped, deduplicated diagnostic', async ({ page }) => {
  await page.goto('http://127.0.0.1:4175/breakout.html');
  const result = await page.evaluate(async () => {
    const root = document.querySelector<HTMLElement>('#breakout')!;
    const panel = root.querySelector<HTMLElement>('#p3')!;
    panel.insertAdjacentHTML('beforeend', '<p class="enc-caption"><a href="#gate-page" id="later-line">Later local line</a></p>');
    const order = () => [...root.querySelectorAll('a')].map((link) => link.id || link.parentElement!.id);
    const before = order();
    const original = root.outerHTML;
    const warnings: { reason: string; element: string; owners: string[] }[] = [];
    root.addEventListener('enc:composition-warning', (event) => {
      const { reason, element, owners } = (event as CustomEvent<{ reason: string; element: HTMLElement; owners: HTMLElement[] }>).detail;
      warnings.push({ reason, element: element.id, owners: owners.map((owner) => owner.id) });
    });
    const entry = '/breakout.ts';
    const { createReader } = await import(entry);
    const reader = createReader(root);
    const after = order();
    reader.refresh();
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    const retained = root.querySelector('#b-transformed')!.parentElement === panel;
    reader.destroy();
    return { before, after, warnings, retained, restored: root.outerHTML === original };
  });
  expect(result.after).toEqual(result.before);
  expect(result.warnings).toEqual([{ reason: 'narrative-order', element: 'b-transformed', owners: ['p3'] }]);
  expect(result.retained).toBe(true);
  expect(result.restored).toBe(true);
});

test('unsupported geometry stays authored and reference/owner lookup stays within its stage', async ({ page }) => {
  await page.goto('http://127.0.0.1:4175/breakout.html');
  const result = await page.evaluate(async () => {
    const root = document.querySelector<HTMLElement>('#breakout')!;
    const book = root.querySelector('.enc-book')!;
    const balloon = root.querySelector<HTMLElement>('#b-transformed')!;
    balloon.style.transform = 'rotate(8deg)';
    balloon.dataset.encOwner = 'p3 foreign-panel';
    book.insertAdjacentHTML('beforeend', '<section class="enc-page" style="--enc-page-height: 100px"><div class="enc-panel" id="foreign-panel"></div></section>');
    const anchor = document.createElement('span');
    anchor.className = 'enc-anchor';
    anchor.dataset.encRef = 'foreign-panel:50,50';
    root.querySelector('#gate-page')!.append(anchor);
    const original = root.outerHTML;
    let bubbled = false;
    document.body.addEventListener('enc:composition-warning', () => { bubbled = true; });
    const warnings: { reason: string; owners: string[]; scoped: boolean }[] = [];
    root.addEventListener('enc:composition-warning', (event) => {
      const { reason, owners } = (event as CustomEvent<{ reason: string; owners: HTMLElement[] }>).detail;
      warnings.push({ reason, owners: owners.map((owner) => owner.id), scoped: event.target === root });
    });
    const entry = '/breakout.ts';
    const { createReader } = await import(entry);
    const reader = createReader(root);
    const retained = balloon.parentElement!.id === 'p3';
    const unresolved = anchor.style.insetInlineStart === '' && anchor.style.insetBlockStart === '';
    reader.destroy();
    return { warnings, retained, unresolved, bubbled, restored: root.outerHTML === original };
  });
  expect(result).toEqual({ warnings: [{ reason: 'unsupported-geometry', owners: ['p3'], scoped: true }], retained: true, unresolved: true, bubbled: false, restored: true });
});

test('inherited text shadows survive breakout normalization and refresh', async ({ page }) => {
  await page.goto('http://127.0.0.1:4175/breakout.html');
  const result = await page.evaluate(async () => {
    const root = document.querySelector<HTMLElement>('#breakout')!;
    const panel = root.querySelector<HTMLElement>('#p3')!;
    const balloon = root.querySelector<HTMLElement>('#b-transformed')!;
    panel.style.textShadow = '2px 3px 4px rgb(20 30 40 / 50%)';
    const original = root.outerHTML;
    const before = getComputedStyle(balloon).textShadow;
    const entry = '/breakout.ts';
    const { createReader } = await import(entry);
    const reader = createReader(root);
    const after = getComputedStyle(balloon).textShadow;
    panel.style.textShadow = '5px 6px 8px rgb(40 30 20 / 60%)';
    const expected = getComputedStyle(panel).textShadow;
    reader.refresh();
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    const refreshed = getComputedStyle(balloon).textShadow;
    reader.destroy();
    panel.style.textShadow = '2px 3px 4px rgb(20 30 40 / 50%)';
    return { before, after, expected, refreshed, restored: root.outerHTML === original };
  });
  expect(result.after).toBe(result.before);
  expect(result.refreshed).toBe(result.expected);
  expect(result.restored).toBe(true);
});

for (const [property, value] of [['opacity', '0.5'], ['filter', 'drop-shadow(8px 12px 8px black)'], ['mix-blend-mode', 'multiply']]) {
  for (const rotation of ['none', '-3deg']) {
    test(`breakout preserves the ${property} group at panel rotation ${rotation}`, async ({ page }) => {
      await page.goto('http://127.0.0.1:4175/breakout.html');
      const result = await page.evaluate(async ({ property, value, rotation }) => {
        const root = document.querySelector<HTMLElement>('#breakout')!;
        const panel = root.querySelector<HTMLElement>('#p3')!;
        panel.style.setProperty(property!, value!);
        panel.style.setProperty('--enc-panel-rotation', rotation);
        const original = root.outerHTML;
        const reasons: string[] = [];
        root.addEventListener('enc:composition-warning', (event) => reasons.push((event as CustomEvent<{ reason: string }>).detail.reason));
        const entry = '/breakout.ts';
        const { createReader } = await import(entry);
        const reader = createReader(root);
        const retained = root.querySelector('#b-transformed')!.parentElement === panel;
        reader.destroy();
        return { retained, reasons, restored: root.outerHTML === original };
      }, { property, value, rotation });
      expect(result).toEqual({ retained: true, reasons: ['unsupported-geometry'], restored: true });
    });
  }
}
