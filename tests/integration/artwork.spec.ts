import { expect, test } from '@playwright/test';

const fixture = 'http://127.0.0.1:4175/artwork.html';

/** Independent expected 2D matrix for rotate(r) skew(sx, sy) scale(s * kx, s * ky). */
function expectedMatrix(
  rotationDeg: number, skewXDeg: number, skewYDeg: number,
  scale: number, scaleX: number, scaleY: number,
): [number, number, number, number, number, number] {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const r = rad(rotationDeg);
  const cos = Math.cos(r);
  const sin = Math.sin(r);
  const tx = Math.tan(rad(skewXDeg));
  const ty = Math.tan(rad(skewYDeg));
  const u = scale * scaleX;
  const v = scale * scaleY;
  return [
    u * (cos - sin * ty),
    u * (sin + cos * ty),
    v * (cos * tx - sin),
    v * (sin * tx + cos),
    0,
    0,
  ];
}

function parseMatrix(raw: string): [number, number, number, number, number, number] {
  const match = /^matrix\(([^)]+)\)$/.exec(raw.trim());
  if (!match) throw new Error(`Expected 2D matrix(), got "${raw}"`);
  const values = match[1]!.split(',').map((part) => Number.parseFloat(part.trim()));
  if (values.length !== 6) throw new Error(`Expected 6 matrix entries, got "${raw}"`);
  return values as [number, number, number, number, number, number];
}

for (const width of [1000, 600, 400]) {
  test(`artwork transforms compose rotate, skew, scale and origin accurately at ${width}px`, async ({ page }) => {
    await page.goto(fixture);
    await page.evaluate(async (available) => {
      const entry = '/reader.ts';
      const { createReader } = await import(entry);
      const root = document.querySelector<HTMLElement>('#artwork-reader')!;
      root.style.width = `${available}px`;
      createReader(root);
    }, width);

    const scale = width / 1000;
    const data = await page.evaluate(() => {
      const read = (id: string) => {
        const element = document.querySelector<HTMLElement>(`#${id}`)!;
        const style = getComputedStyle(element);
        return { transform: style.transform, origin: style.transformOrigin, rect: element.getBoundingClientRect() };
      };
      const panelIdentity = document.querySelector<HTMLElement>('#panel-identity')!;
      const panelComposed = document.querySelector<HTMLElement>('#panel-composed')!;
      const captionIdentity = document.querySelector<HTMLElement>('#caption-identity')!;
      const captionComposed = document.querySelector<HTMLElement>('#caption-composed')!;
      const pictureImg = document.querySelector<HTMLImageElement>('#art-picture > img')!;
      const shapedFrame = document.querySelector<SVGSVGElement>('#panel-shaped > .enc-panel-frame');

      return {
        identity: read('art-identity'),
        mirror: read('art-mirror'),
        composed: read('art-composed'),
        picture: read('art-picture'),
        pictureFit: getComputedStyle(pictureImg).objectFit,
        reset: read('art-reset'),
        frameOverflow: getComputedStyle(document.querySelector('#frame-composed')!).overflow,
        shapedFrameCount: shapedFrame ? 1 : 0,
        panelIdentitySize: { w: panelIdentity.offsetWidth, h: panelIdentity.offsetHeight },
        panelComposedSize: { w: panelComposed.offsetWidth, h: panelComposed.offsetHeight },
        captionIdentityPos: { x: captionIdentity.offsetLeft, y: captionIdentity.offsetTop },
        captionComposedPos: { x: captionComposed.offsetLeft, y: captionComposed.offsetTop },
      };
    });

    const expectCloseMatrix = (raw: string, expected: number[], label: string) => {
      const actual = parseMatrix(raw);
      actual.forEach((value, index) => expect(value, `${label}[${index}]`).toBeCloseTo(expected[index]!, 4));
    };

    // Identity, mirrored, composed, picture and locally reset layers match exact 2D affine matrices.
    expectCloseMatrix(data.identity.transform, expectedMatrix(0, 0, 0, 1, 1, 1), 'identity');
    expectCloseMatrix(data.mirror.transform, expectedMatrix(0, 0, 0, 1.2, -1, -1), 'mirror');
    expectCloseMatrix(data.composed.transform, expectedMatrix(-15, -10, 5, 1.2, 1.1, 0.9), 'composed');
    expectCloseMatrix(data.picture.transform, expectedMatrix(12, 0, 0, 1, -1, 1), 'picture');
    expectCloseMatrix(data.reset.transform, expectedMatrix(0, 0, 0, 1, 1, 1), 'reset');

    // Transform origins resolve against unscaled design dimensions (400 x 280 frame).
    expect(data.identity.origin).toBe('200px 140px');
    expect(data.composed.origin).toBe('80px 224px');
    expect(data.reset.origin).toBe('457px 137px');

    // Picture inherits object-fit, frame clips transformed art, polygon panel keeps its enhanced frame.
    expect(data.pictureFit).toBe('contain');
    expect(data.frameOverflow).toBe('hidden');
    expect(data.shapedFrameCount).toBe(1);

    // Transforming artwork never resizes the panel or shifts sibling lettering.
    expect(data.panelComposedSize).toEqual(data.panelIdentitySize);
    expect(data.captionComposedPos).toEqual(data.captionIdentityPos);
    expect(data.panelComposedSize.w * scale).toBeCloseTo(450 * scale, 1);
  });
}

test('changing transform origin shifts rotated bounds while keeping panel, caption and teardown exact', async ({ page }) => {
  await page.goto(fixture);
  const original = await page.locator('#artwork-reader').evaluate((element) => element.outerHTML);
  await page.evaluate(async () => {
    const entry = '/reader.ts';
    const { createReader } = await import(entry);
    createReader(document.querySelector('#artwork-reader'));
  });

  const before = await page.evaluate(() => {
    const art = document.querySelector<HTMLElement>('#art-identity')!;
    const panel = document.querySelector<HTMLElement>('#panel-identity')!;
    const caption = document.querySelector<HTMLElement>('#caption-identity')!;
    art.style.setProperty('--enc-art-rotation', '20deg');
    art.style.setProperty('--enc-art-origin', '50% 50%');
    return {
      rect: art.getBoundingClientRect(),
      panel: { w: panel.offsetWidth, h: panel.offsetHeight },
      caption: { x: caption.offsetLeft, y: caption.offsetTop },
    };
  });

  const after = await page.evaluate(() => {
    const art = document.querySelector<HTMLElement>('#art-identity')!;
    const panel = document.querySelector<HTMLElement>('#panel-identity')!;
    const caption = document.querySelector<HTMLElement>('#caption-identity')!;
    art.style.setProperty('--enc-art-origin', '0% 0%');
    return {
      rect: art.getBoundingClientRect(),
      panel: { w: panel.offsetWidth, h: panel.offsetHeight },
      caption: { x: caption.offsetLeft, y: caption.offsetTop },
    };
  });

  expect(Math.abs(after.rect.left - before.rect.left)).toBeGreaterThan(20);
  expect(after.panel).toEqual(before.panel);
  expect(after.caption).toEqual(before.caption);

  await page.evaluate(async () => {
    const entry = '/reader.ts';
    const { createReader } = await import(entry);
    document.querySelector<HTMLElement>('#art-identity')!.removeAttribute('style');
    createReader(document.querySelector('#artwork-reader')).destroy();
  });
  expect(await page.locator('#artwork-reader').evaluate((element) => element.outerHTML)).toBe(original);
});

test('Layout Lab artwork workbench updates transform tokens without moving panel or lettering', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/labs/layout/');
  await page.getByRole('link', { name: 'Artwork transforms', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Artwork transforms inside fixed masks', exact: true })).toBeVisible();
  await expect(page.locator('.art-study-reader[data-enc-enhanced]')).toHaveCount(1);

  const snapshot = () => page.evaluate(() => {
    const target = document.querySelector<HTMLElement>('#art-workbench-target')!;
    const panel = document.querySelector<HTMLElement>('#art-workbench-panel')!;
    const caption = document.querySelector<HTMLElement>('#art-workbench-caption')!;
    const style = getComputedStyle(target);
    return {
      transform: style.transform,
      origin: style.transformOrigin,
      fit: style.objectFit,
      panel: { w: panel.offsetWidth, h: panel.offsetHeight },
      caption: { x: caption.offsetLeft, y: caption.offsetTop },
    };
  });

  const initial = await snapshot();
  expect(initial.panel).toEqual({ w: 880, h: 580 });
  expect(initial.caption).toEqual({ x: 28, y: 28 });

  await page.locator('[data-art-preset="mirror"]').click();
  const mirrored = await snapshot();
  parseMatrix(mirrored.transform).forEach((value, index) => {
    expect(value).toBeCloseTo(expectedMatrix(0, 0, 0, 1, -1, 1)[index]!, 4);
  });
  expect(mirrored.fit).toBe('contain');
  expect(mirrored.panel).toEqual(initial.panel);
  expect(mirrored.caption).toEqual(initial.caption);

  await page.locator('[data-art-preset="skew"]').click();
  const skewed = await snapshot();
  parseMatrix(skewed.transform).forEach((value, index) => {
    expect(value).toBeCloseTo(expectedMatrix(-4, -12, 4, 1.25, 1.1, 1)[index]!, 4);
  });
  expect(skewed.panel).toEqual(initial.panel);
  expect(skewed.caption).toEqual(initial.caption);

  await page.locator('[data-art-preset="pivot"]').click();
  const pivoted = await snapshot();
  expect(pivoted.origin).toBe('174.4px 457.6px');

  await page.setViewportSize({ width: 375, height: 812 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
});
