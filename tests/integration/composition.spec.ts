import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

async function initialize(page: Page, width: number) {
  await page.setViewportSize({ width: 1200, height: 1600 });
  await page.goto('http://127.0.0.1:4175/composition.html');
  await page.evaluate(async (size) => {
    const entry = '/composition.ts';
    const { createReader } = await import(entry);
    document.querySelectorAll<HTMLElement>('.enc-reader').forEach((root) => {
      root.style.width = `${size}px`;
      createReader(root);
    });
    await document.fonts.ready;
  }, width);
  await expect(page.locator('[data-enc-enhanced]')).toHaveCount(6);
}

for (const width of [1000, 600, 400]) {
  test(`rows, spanning grids and freeform bounds share one stage at ${width}px`, async ({ page }) => {
    await initialize(page, width);
    const geometry = await page.evaluate(() => {
      const measure = (stageId: string) => {
        const stage = document.querySelector<HTMLElement>(stageId)!;
        const rect = stage.getBoundingClientRect();
        const scale = rect.width / stage.offsetWidth;
        return {
          width: stage.offsetWidth, height: stage.offsetHeight,
          displayedWidth: rect.width,
          reservedHeight: stage.parentElement!.getBoundingClientRect().height,
          displayedHeight: rect.height,
          panels: [...stage.querySelectorAll<HTMLElement>('.enc-panel')].map((panel) => {
            const box = panel.getBoundingClientRect();
            return { x: (box.left - rect.left) / scale, y: (box.top - rect.top) / scale, width: box.width / scale, height: box.height / scale };
          }),
        };
      };
      return { rows: measure('#proof-rows'), grid: measure('#proof-grid'), diagonal: measure('#proof-diagonal') };
    });
    for (const stage of Object.values(geometry)) {
      expect(stage.width).toBe(1000);
      expect(stage.height).toBe(1200);
      expect(stage.displayedWidth).toBeCloseTo(width, 1);
      expect(stage.reservedHeight).toBeCloseTo(stage.displayedHeight, 1);
    }
    expect(geometry.rows.panels.map((panel) => Math.round(panel.height))).toEqual([278, 834, 834]);
    expect(geometry.rows.panels.map((panel) => Math.round(panel.width))).toEqual([936, 456, 456]);
    const column = (936 - 2 * 24) / 3;
    const row = (1136 - 2 * 24) / 3;
    const expected = [
      [32, 32, 2 * column + 24, row],
      [32 + 2 * (column + 24), 32, column, 2 * row + 24],
      [32, 32 + row + 24, column, 2 * row + 24],
      [32 + column + 24, 32 + row + 24, column, row],
      [32 + column + 24, 32 + 2 * (row + 24), 2 * column + 24, row],
    ];
    geometry.grid.panels.forEach((panel, index) => {
      Object.values(panel).forEach((value, axis) => expect(value).toBeCloseTo(expected[index]![axis]!, 1));
    });
    const [upper, left, right, bottom] = geometry.diagonal.panels;
    expect(left!.y).toBe(upper!.y); // Bounds overlap; the silhouettes remain separate.
    expect(right!.x - (left!.x + left!.width)).toBeCloseTo(24, 1);
    expect(right!.y - (upper!.y + upper!.height)).toBeCloseTo(24, 1);
    expect(bottom!.y - (left!.y + left!.height)).toBeCloseTo(24, 1);
  });

  test(`diagonal gutters, exact frames and safe lettering hold at ${width}px`, async ({ page }) => {
    await initialize(page, width);
    await page.locator('#proof-diagonal').scrollIntoViewIfNeeded();
    const result = await page.locator('#proof-diagonal').evaluate((stage) => {
      const stageBox = stage.getBoundingClientRect();
      const scale = stageBox.width / 1000;
      const shaped = [...stage.querySelectorAll<HTMLElement>('.enc-panel--shaped')];
      const polygons = shaped.map((panel) => {
        const width = panel.offsetWidth;
        const height = panel.offsetHeight;
        return [...getComputedStyle(panel).clipPath.matchAll(/(-?\d+(?:\.\d+)?)(%|px)/g)].map((match, index) => {
          const value = Number(match[1]);
          return match[2] === '%' ? value / 100 * (index % 2 === 0 ? width : height) : value;
        });
      });
      const [upper, lower] = polygons;
      const slope = (upper![5]! - upper![9]!) / upper![6]!;
      const normalLength = Math.hypot(1, slope);
      const distance = (lower![1]! - upper![9]!) / normalLength;
      const hit = (x: number, y: number) => document.elementFromPoint(stageBox.left + x * scale, stageBox.top + y * scale)?.closest('.enc-panel')?.id ?? null;
      const hits = [40, 220, 400].map((x) => {
        const y = 180 + x * slope;
        const point = (offset: number) => hit(32 + x - offset * slope / normalLength, 32 + y + offset / normalLength);
        return [point(-8), point(12), point(32)];
      });
      const frames = shaped.map((panel, index) => {
        const svg = panel.querySelector<SVGSVGElement>('.enc-panel-frame')!;
        const box = panel.getBoundingClientRect();
        const frame = svg.getBoundingClientRect();
        const coordinates = [...svg.querySelector('path')!.getAttribute('d')!.matchAll(/-?\d+(?:\.\d+)?/g)].map((value) => Number(value[0]));
        return {
          differences: [frame.left - box.left, frame.top - box.top, frame.width - box.width, frame.height - box.height],
          coordinateErrors: coordinates.map((value, axis) => Math.abs(value - polygons[index]![axis]!)),
          viewport: svg.getAttribute('viewBox'),
          z: Number(getComputedStyle(svg).zIndex),
          artZ: Number(getComputedStyle(panel.querySelector('img')!).zIndex) || 0,
          textZ: Number(getComputedStyle(panel.querySelector('.enc-caption')!).zIndex),
        };
      });
      const safe = [...stage.querySelectorAll<HTMLElement>('.enc-caption')].every((caption) => {
        const box = caption.getBoundingClientRect();
        return [[box.left + 1, box.top + 1], [box.right - 1, box.top + 1], [box.left + 1, box.bottom - 1], [box.right - 1, box.bottom - 1]]
          .every(([x, y]) => document.elementFromPoint(x!, y!)?.closest('.enc-caption') === caption);
      });
      const order = [...stage.querySelectorAll('.enc-caption')].map((caption) => caption.textContent!.trim().charAt(0));
      const selection = window.getSelection()!;
      selection.selectAllChildren(stage.querySelector('.proof-left .enc-caption')!);
      const selected = selection.toString();
      selection.removeAllRanges();
      return { distance, parallelSlope: (lower![3]! - lower![1]!) / lower![2]!, slope, hits, frames, safe, order, selected };
    });
    expect(result.distance).toBeCloseTo(24, 2);
    expect(result.parallelSlope).toBeCloseTo(result.slope, 4);
    expect(result.hits).toEqual(Array.from({ length: 3 }, () => ['proof-diagonal-a', null, 'proof-diagonal-b']));
    for (const frame of result.frames) {
      frame.differences.forEach((difference) => expect(Math.abs(difference)).toBeLessThan(0.05));
      frame.coordinateErrors.forEach((error) => expect(error).toBeLessThanOrEqual(0.011));
      expect(frame.z).toBeGreaterThan(frame.artZ);
      expect(frame.textZ).toBeGreaterThan(frame.z);
    }
    expect(result.safe).toBe(true);
    expect(result.order).toEqual(['A', 'B', 'C', 'D', 'E']);
    expect(result.selected.toLowerCase()).toContain('parallel upper edge');
  });
}

test('grid inputs and local panel geometry reset without leaking from parents', async ({ page }) => {
  await initialize(page, 1000);
  const nested = page.locator('#proof-nested-band');
  await expect(nested).toHaveCSS('grid-template-areas', 'none');
  await expect(nested).toHaveCSS('--enc-grid-rows', 'none');
  const widths = await nested.locator('.enc-panel').evaluateAll((panels) => panels.map((panel) => panel.getBoundingClientRect().width));
  expect(widths).toEqual([95, 285]);
  const local = page.locator('#proof-local-defaults');
  await expect(local).toHaveCSS('aspect-ratio', 'auto');
  await expect(local).toHaveCSS('--enc-panel-width', 'auto');
  await expect(local).toHaveCSS('--enc-panel-x', '0px');
  await expect(local).toHaveCSS('--enc-panel-y', '0px');
  const flow = await page.locator('#proof-flow').evaluate((stage) => [...stage.querySelectorAll<HTMLElement>(':scope > .enc-panel')].map((panel) => ({x:panel.offsetLeft,width:panel.offsetWidth,height:parseFloat(getComputedStyle(panel).height)})));
  expect(flow.map((panel) => panel.x)).toEqual([40, 270, 270]);
  expect(flow.map((panel) => panel.width)).toEqual([460, 460, 690]);
  expect(flow[2]!.height).toBeCloseTo(690 * 9 / 21, 1);
});

test('artwork modes keep unsized panels intrinsic and honor fit utilities', async ({ page }) => {
  await initialize(page, 1000);
  const metrics = await page.evaluate(() => {
    const intrinsic = document.querySelector<HTMLElement>('#proof-art-intrinsic')!;
    const flow = document.querySelector<HTMLElement>('#proof-art-flow-panel')!;
    const fill = document.querySelector<HTMLElement>('#proof-art-fill')!;
    const panel = fill.parentElement!;
    return {
      intrinsicHeight: intrinsic.getBoundingClientRect().height,
      flowHeight: flow.getBoundingClientRect().height,
      fillFit: getComputedStyle(fill).objectFit,
      fillHeight: fill.getBoundingClientRect().height,
      contentHeight: panel.clientHeight,
    };
  });
  expect(metrics.intrinsicHeight).toBeGreaterThan(100);
  expect(metrics.flowHeight).toBeCloseTo(metrics.intrinsicHeight, 1);
  expect(metrics.fillFit).toBe('contain');
  expect(metrics.fillHeight).toBeCloseTo(metrics.contentHeight, 1);
});

test('freeform layout positions overlapping absolute panels without JavaScript', async ({ page }) => {
  await page.goto('http://127.0.0.1:4175/composition.html');
  const result = await page.evaluate(() => {
    const stage = document.querySelector<HTMLElement>('#proof-freeform')!;
    const a = document.querySelector<HTMLElement>('#proof-freeform-a')!;
    const b = document.querySelector<HTMLElement>('#proof-freeform-b')!;
    const aBox = a.getBoundingClientRect();
    const bBox = b.getBoundingClientRect();
    return {
      height: stage.offsetHeight,
      width: stage.offsetWidth,
      overflow: getComputedStyle(stage).overflow,
      position: getComputedStyle(stage).position,
      a: { x: a.offsetLeft, y: a.offsetTop, z: getComputedStyle(a).zIndex },
      b: { x: b.offsetLeft, y: b.offsetTop, z: getComputedStyle(b).zIndex, bottom: b.offsetTop + b.offsetHeight },
      order: [...stage.querySelectorAll('.enc-panel')].map((panel) => panel.id),
      overlap: aBox.right > bBox.left && aBox.bottom > bBox.top,
    };
  });
  expect(result.position).toBe('relative');
  expect(result.overflow).toBe('visible');
  expect(result.height).toBe(480);
  expect(result.a.x).toBe(0);
  expect(result.a.y).toBe(0);
  expect(result.b.x).toBeCloseTo(result.width * 0.3, 1);
  expect(result.b.y).toBe(200);
  expect(result.b.z).toBe('2');
  expect(result.b.bottom).toBeGreaterThan(480);
  expect(result.overlap).toBe(true);
  expect(result.order).toEqual(['proof-freeform-a', 'proof-freeform-b']);
});

test('composition enhancement tears down exactly and readers remain independent', async ({ page }) => {
  await page.goto('http://127.0.0.1:4175/composition.html');
  const result = await page.evaluate(async () => {
    const entry = '/composition.ts';
    const { createReader } = await import(entry);
    const roots = [...document.querySelectorAll<HTMLElement>('.enc-reader')];
    const original = roots.map((root) => root.outerHTML);
    const readers = roots.map((root) => createReader(root));
    readers[2]!.destroy();
    const independent = roots[0]!.hasAttribute('data-enc-enhanced') && !roots[2]!.hasAttribute('data-enc-enhanced');
    readers.forEach((reader) => reader.destroy());
    return { independent, restored: roots.every((root, index) => root.outerHTML === original[index]) };
  });
  expect(result).toEqual({ independent: true, restored: true });
});

test('polygon frames retain fractional bounds and customized border widths', async ({ page }) => {
  await initialize(page, 600);
  for (const border of [0, 8]) {
    await page.evaluate(async (size) => {
      const panel = document.querySelector<HTMLElement>('#proof-diagonal-a')!;
      panel.style.setProperty('--enc-panel-width','936.5px');
      panel.style.setProperty('--enc-panel-height','380.5px');
      panel.style.setProperty('--enc-panel-border',`${size}px`);
      const entry='/composition.ts';
      const {createReader}=await import(entry);
      createReader(document.querySelector('#proof-diagonal-reader')).refresh();
      await new Promise<void>((resolve)=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
    },border);
    const frame=page.locator('#proof-diagonal-a .enc-panel-frame');
    await expect(frame).toHaveAttribute('viewBox','0 0 936.5 380.5');
    const differences=await frame.evaluate((svg)=>{
      const parent=svg.parentElement!.getBoundingClientRect();
      const box=svg.getBoundingClientRect();
      return [box.left-parent.left,box.top-parent.top,box.width-parent.width,box.height-parent.height];
    });
    differences.forEach((difference)=>expect(Math.abs(difference)).toBeLessThan(0.05));
  }
});

test('comparison controls and public source work on a narrow screen', async ({ page }) => {
  await page.setViewportSize({width:375,height:812});
  await page.goto('/labs/layout/#composition');
  const section = page.locator('[data-composition-studies]');
  await expect(section.locator('[data-composition-reader][data-enc-enhanced]')).toHaveCount(3);
  const width = section.getByLabel('Available width limit', {exact:true});
  await width.focus();
  await width.press('Home');
  for (const stage of ['rows','grid','diagonal']) {
    await expect.poll(() => page.locator(`#comparison-${stage}`).evaluate((element) => element.getBoundingClientRect().width)).toBeCloseTo(320,0);
  }
  await expect(section.locator('.enc-stage-slot')).toHaveCount(3);
  await section.getByText('View grid HTML',{exact:true}).click();
  await expect(section.locator('details').nth(1).locator('code')).toContainText('enc-layout--grid');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});
