import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('http://127.0.0.1:4175/host.html');
  await page.evaluate(() => {
    const root = document.querySelector<HTMLElement>('.enc-reader')!;
    root.style.cssText = 'height:600px;width:1000px';
    root.innerHTML = '<article class="enc-book">' + ['a', 'b', 'c', 'd'].map(id =>
      '<section class="enc-page" id="' + id + '" style="--enc-page-height:2000px"><button>Inside</button></section>').join('') + '</article>';
  });
});

test('same stop jumps use top offsets for history, events and clamped destinations', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const reader = window.mountBook({ hash: true });
    const root = document.querySelector('.enc-reader')!;
    const events: number[] = [];
    root.addEventListener('enc:position-change', event => events.push((event as CustomEvent).detail.position.offsetY));
    root.scrollTop = 400;
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const moved = reader.goTo({ pageId: 'a', offsetY: 0.305 });
    const jump = [moved, root.scrollTop, location.hash, reader.position.offsetY];
    const end = { pageId: 'd', offsetY: 0.9 };
    reader.goTo(end);
    const repeated = reader.goTo(end);
    return { jump, repeated, events, final: reader.position.offsetY };
  });
  expect(result).toEqual({ jump: [true, 610, '#a@31', 0.305], repeated: false, events: [0.305, 0.712], final: 0.712 });
});

for (const mode of ['continuous', 'page', 'spread', 'continuous-spread'] as const) {
  test(`${mode} preserves a tall page on zoom, host resize and mode changes`, async ({ page }) => {
    await page.evaluate(mode => {
      const reader = window.mountBook({ mode });
      reader.goTo({ pageId: 'b', offsetY: 0.25 });
      reader.setZoom(2);
    }, mode);
    const actual = () => page.evaluate(() => {
      const reader = window.embedded;
      const rect = document.querySelector('#b')!.getBoundingClientRect();
      const top = document.querySelector('.enc-reader')!.getBoundingClientRect().top;
      return [reader.position.pageId, reader.position.offsetY, (top - rect.top) / rect.height];
    });
    await expect.poll(actual).toEqual(['b', 0.25, 0.25]);
    await page.evaluate(() => {
      window.embedded.setMode('continuous');
      window.embedded.setZoom('fit-width');
      document.querySelector<HTMLElement>('.enc-reader')!.style.width = '700px';
    });
    await expect(page.locator('#b')).toHaveCSS('transform', 'matrix(0.7, 0, 0, 0.7, 0, 0)');
    await expect.poll(actual).toEqual(['b', 0.25, 0.25]);
    await page.evaluate(() => window.embedded.setMode('page'));
    await expect.poll(actual).toEqual(['b', 0.25, 0.25]);
  });
}

for (const dir of ['ltr', 'rtl']) {
  for (const mode of ['page', 'spread'] as const) {
    test(`${dir} ${mode} keyboard turns keep focus inside the reader`, async ({ page }) => {
      await page.evaluate(({ mode, dir }) => {
        document.querySelector('article')!.dataset.encDirection = dir;
        window.mountBook({ mode });
      }, { mode, dir });
      const key = dir === 'ltr' ? 'ArrowRight' : 'ArrowLeft';
      await page.locator('#a button').focus();
      await page.keyboard.press(key);
      await expect(page.locator('.enc-reader')).toBeFocused();
      await page.keyboard.press(dir === 'ltr' ? 'ArrowLeft' : 'ArrowRight');
      await expect(page.locator('#a')).toBeVisible();
      await page.locator('header button').focus();
      await page.evaluate(() => window.embedded.next());
      await expect(page.locator('header button')).toBeFocused();
    });
  }

  test(`${dir} oversized spread gap keeps both pages readable`, async ({ page }) => {
    await page.evaluate(dir => {
      document.querySelector('article')!.dataset.encDirection = dir;
      document.querySelector<HTMLElement>('.enc-reader')!.style.cssText = 'width:400px;--enc-spread-gap:500px';
      window.mountBook({ mode: 'spread' });
    }, dir);
    await expect(page.locator('#a')).toBeVisible();
    await expect(page.locator('#b')).toBeVisible();
    expect(await page.locator('.enc-reader').evaluate(el => el.scrollWidth)).toBe(400);
  });
}

test('rejects a comic inside a standalone prose stop before mutation', async ({ page }) => {
  const clean = await page.evaluate(() => {
    const root = document.querySelector('.enc-reader')!;
    root.querySelector('article')!.innerHTML = '<section class="enc-prose"><div class="enc-page">Nested</div></section>';
    const before = root.outerHTML;
    try { window.mountBook(); } catch (error) {
      return /prose/i.test(String(error)) && before === root.outerHTML;
    }
    return false;
  });
  expect(clean).toBe(true);
});

test('compound balloons on hidden stages wait for geometry without spurious warnings', async ({ page }) => {
  const result = await page.evaluate(() => {
    const warnings: string[] = [];
    document.querySelector('.enc-reader')!.addEventListener('enc:composition-warning', e => warnings.push((e as CustomEvent).detail.reason));
    document.querySelector('#b')!.innerHTML = '<div class="enc-balloon" data-enc-connect="second">First</div>' +
      '<div class="enc-balloon" id="second" style="--enc-balloon-x:500px">Second</div>';
    const reader = window.mountBook({ mode: 'page' });
    reader.next();
    const fused = !!document.querySelector('[data-enc-compound]');
    reader.previous();
    return { warnings, fused };
  });
  expect(result).toEqual({ warnings: [], fused: true });
});

for (const mode of ['page', 'continuous'] as const) {
  test(`${mode} stage fades resume after OS and reader motion changes`, async ({ page }) => {
    await page.evaluate(mode => {
      document.querySelector('#a')!.innerHTML = '<p data-enc-trigger="stage" data-enc-effect="fade">Visible</p>';
      window.mountBook({ mode });
    }, mode);
    const text = page.locator('#a p');
    await expect(text).toHaveAttribute('data-enc-effect-state', 'active');
    await page.evaluate(() => window.embedded.setMotion('reduced'));
    await expect(text).toHaveCSS('opacity', '1');
    await page.evaluate(() => window.embedded.setMotion('auto'));
    await expect(text).toHaveAttribute('data-enc-effect-state', 'active');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(text).not.toHaveAttribute('data-enc-effect-state');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expect(text).toHaveCSS('opacity', '1');
    await expect(text).toHaveAttribute('data-enc-effect-state', 'active');
  });
}

test('offscreen replay waits for intersection, refresh never replays', async ({ page }) => {
  await page.evaluate(() => {
    const root = document.querySelector<HTMLElement>('.enc-reader')!;
    document.querySelector('#b')!.innerHTML = '<p data-enc-effect="fade" data-enc-effect-replay>Later</p>';
    let count = 0;
    root.addEventListener('enc:effect-enter', () => { root.dataset.count = String(++count); });
    window.mountBook();
  });
  const root = page.locator('.enc-reader');
  await expect(page.locator('#b p')).toHaveAttribute('data-enc-effect-state', 'armed');
  await page.evaluate(() => window.embedded.goTo('b'));
  await expect(root).toHaveAttribute('data-count', '1');
  await page.evaluate(async () => {
    window.embedded.refresh();
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  await expect(root).toHaveAttribute('data-count', '1');
  await page.evaluate(() => window.embedded.goTo('a'));
  await expect(page.locator('#b p')).toHaveAttribute('data-enc-effect-state', 'armed');
  await page.evaluate(() => window.embedded.goTo('b'));
  await expect(root).toHaveAttribute('data-count', '2');
});

test('restores reader mute while leaving manual and authored muted video intact', async ({ page }) => {
  await page.evaluate(() => {
    document.querySelector('#a')!.innerHTML = '<video data-enc-play="visible"></video><video muted data-enc-play="enter"></video><video data-enc-play="manual"></video>';
    window.mountBook();
  });
  const mutes = () => page.locator('video').evaluateAll(items => items.map(el => (el as HTMLVideoElement).muted));
  await expect.poll(mutes).toEqual([true, true, false]);
  await page.evaluate(() => window.embedded.destroy());
  expect(await mutes()).toEqual([false, true, false]);
});

test('rise and shake compose with the resting parallax displacement', async ({ page }) => {
  await page.evaluate(() => {
    document.querySelector('#a')!.innerHTML = '<div class="enc-panel" style="--enc-panel-height:200px">' +
      '<div data-enc-effect="rise" data-enc-trigger="manual" data-enc-parallax="1">Rise</div>' +
      '<div data-enc-effect="shake" data-enc-trigger="manual" data-enc-parallax="1">Shake</div></div>';
    window.mountBook();
  });
  const rise = page.locator('[data-enc-effect="rise"]');
  await expect.poll(() => rise.evaluate(el => (el as HTMLElement).style.getPropertyValue('--_enc-parallax-y'))).toMatch(/px$/);
  const result = await page.evaluate(() => {
    const rise = document.querySelector<HTMLElement>('[data-enc-effect="rise"]')!;
    const shake = document.querySelector('[data-enc-effect="shake"]')!;
    window.embedded.triggerEffect(shake);
    const animation = shake.getAnimations()[0]!;
    animation.pause();
    animation.currentTime = 0;
    const displacement = (el: HTMLElement) =>
      el.getBoundingClientRect().top - el.offsetParent!.getBoundingClientRect().top
      - (el.offsetParent!.clientTop + el.offsetTop);
    const shift = parseFloat(getComputedStyle(rise).getPropertyValue('--_enc-parallax-y'));
    return [displacement(rise) - shift, displacement(shake as HTMLElement) - shift];
  });
  expect(Math.abs(result[0]! - 18)).toBeLessThan(1);
  expect(Math.abs(result[1]!)).toBeLessThan(1);
});

test('invalid JavaScript jump targets leave position and history untouched', async ({ page }) => {
  const result = await page.evaluate(() => {
    const reader = window.mountBook({ hash: true, mode: 'page' });
    const jump = reader.goTo as (target: unknown) => boolean;
    const invalid = [null, {}, { pageId: 'b', stageIndex: 2 }, { stageIndex: '1' }, { stageIndex: -1 }, { pageId: null }];
    return [invalid.some(target => jump(target)), reader.position.pageId, location.hash];
  });
  expect(result).toEqual([false, 'a', '']);
});

test('standalone prose stays readable with a stage trigger and no surrounding comic', async ({ page }) => {
  await page.evaluate(() => {
    document.querySelector('article')!.innerHTML =
      '<section class="enc-prose"><p data-enc-effect="fade" data-enc-trigger="stage">Always readable</p></section>';
    window.mountBook();
  });
  await expect(page.locator('.enc-prose p')).toHaveCSS('opacity', '1');
  await expect(page.locator('.enc-prose p')).not.toHaveAttribute('data-enc-effect-state');
});

test('a window-scrolled book keeps its viewport top through zoom and a page turn', async ({ page }) => {
  await page.evaluate(() => {
    document.querySelector<HTMLElement>('.enc-reader')!.style.height = 'auto';
    const reader = window.mountBook();
    reader.goTo({ pageId: 'b', offsetY: 0.25 });
    reader.setZoom(1.5);
  });
  await expect.poll(() => page.locator('#b').evaluate(el => el.getBoundingClientRect().top)).toBe(-750);
  await page.evaluate(() => window.embedded.setMode('page'));
  await expect.poll(() => page.locator('#b').evaluate(el => el.getBoundingClientRect().top)).toBe(-750);
  await page.evaluate(() => window.embedded.next());
  await expect.poll(() => page.locator('#c').evaluate(el => el.getBoundingClientRect().top)).toBe(0);
});

test('page mode lets PageDown scroll tall stops and ArrowRight pan zoomed stages before turning', async ({ page }) => {
  await page.evaluate(() => {
    const reader = window.mountBook({ mode: 'page' });
    reader.setZoom(2);
  });
  const root = page.locator('.enc-reader');
  await root.focus();
  await page.keyboard.press('PageDown');
  await expect.poll(() => page.evaluate(() => window.embedded.position.pageId)).toBe('a');
  await page.evaluate(() => {
    const el = document.querySelector<HTMLElement>('.enc-reader')!;
    el.scrollTop = el.scrollHeight;
  });
  await page.keyboard.press('PageDown');
  await expect.poll(() => page.evaluate(() => window.embedded.position.pageId)).toBe('b');

  await page.keyboard.press('ArrowRight');
  await expect.poll(() => page.evaluate(() => window.embedded.position.pageId)).toBe('b');
  await page.evaluate(() => {
    const el = document.querySelector<HTMLElement>('.enc-reader')!;
    el.scrollLeft = el.scrollWidth;
  });
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => page.evaluate(() => window.embedded.position.pageId)).toBe('c');
});

test('focus recovery works even when .enc-reader omits tabindex and restores cleanly on destroy', async ({ page }) => {
  const result = await page.evaluate(() => {
    const root = document.querySelector<HTMLElement>('.enc-reader')!;
    root.removeAttribute('tabindex');
    const reader = window.mountBook({ mode: 'page' });
    root.querySelector<HTMLButtonElement>('#a button')!.focus();
    reader.next();
    const focused = document.activeElement === root && root.getAttribute('tabindex') === '-1';
    reader.destroy();
    return { focused, tabIndexAfterDestroy: root.getAttribute('tabindex') };
  });
  expect(result).toEqual({ focused: true, tabIndexAfterDestroy: null });
});

test('guided panel mode frames each panel at larger mobile scale, crosses stops and restores cleanly', async ({ page }) => {
  const result = await page.evaluate(() => {
    const root = document.querySelector<HTMLElement>('.enc-reader')!;
    root.style.cssText = 'width: 375px; height: 600px;';
    root.innerHTML = `<article class="enc-book">
      <section class="enc-page enc-layout--grid-2x2" id="p1" style="--enc-page-height: 1200px;">
        <div class="enc-panel" id="p1-a" style="--enc-panel-area: a;">Panel A</div>
        <div class="enc-panel" id="p1-b" style="--enc-panel-area: b;">Panel B</div>
        <div class="enc-panel" id="p1-c" style="--enc-panel-area: c;">Panel C</div>
        <div class="enc-panel" id="p1-d" style="--enc-panel-area: d;">Panel D</div>
      </section>
      <section class="enc-prose" id="interlude"><p>Between pages.</p></section>
      <section class="enc-page" id="p2" style="--enc-page-height: 600px;">
        <div class="enc-panel" id="p2-a" style="--enc-panel-height: 560px;">Page 2 panel</div>
      </section>
    </article>`;
    const saved = root.outerHTML;
    const reader = window.mountBook({ mode: 'page' });
    const pageScale = reader.scale;
    reader.setMode('panel');
    const panelScale = reader.scale;
    const first = { ...reader.position };
    reader.next();
    const second = { ...reader.position };
    reader.next();
    reader.next();
    const fourth = { ...reader.position };
    reader.next();
    const prose = { ...reader.position };
    reader.previous();
    const backToFourth = { ...reader.position };
    reader.destroy();
    return {
      pageScale,
      panelScale,
      first: [first.pageId, first.panelIndex, first.panelCount, first.canPrevious, first.canNext],
      second: [second.pageId, second.panelIndex, second.canPrevious],
      fourth: [fourth.pageId, fourth.panelIndex, fourth.panelCount],
      prose: [prose.pageId, prose.panelIndex],
      backToFourth: [backToFourth.pageId, backToFourth.panelIndex],
      restored: root.outerHTML === saved,
    };
  });
  expect(result.panelScale).toBeGreaterThan(result.pageScale * 1.4);
  expect(result.first).toEqual(['p1', 0, 4, false, true]);
  expect(result.second).toEqual(['p1', 1, true]);
  expect(result.fourth).toEqual(['p1', 3, 4]);
  expect(result.prose).toEqual(['interlude', undefined]);
  expect(result.backToFourth).toEqual(['p1', 3]);
  expect(result.restored).toBe(true);
});

for (const direction of ['ltr', 'rtl'] as const) {
  test(`zoomed ${direction} pages open and turn at the leading edge in an LTR host`, async ({ page }) => {
    const report = await page.evaluate(direction => {
      const root = document.querySelector<HTMLElement>('.enc-reader')!;
      root.querySelector('article')!.dataset.encDirection = direction;
      const reader = window.mountBook({ mode: 'page' });
      reader.setZoom(1.5);
      const initial = root.scrollLeft;
      const key = direction === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
      const press = () => root.dispatchEvent(new KeyboardEvent('keydown', { key, cancelable: true }));
      const canPan = press();
      root.scrollLeft = direction === 'rtl' ? 0 : root.scrollWidth;
      press();
      return { initial, canPan, next: root.scrollLeft, id: reader.position.pageId };
    }, direction);
    const edge = direction === 'rtl' ? 500 : 0;
    expect(report).toEqual({ initial: edge, canPan: true, next: edge, id: 'b' });
  });
}

test('refresh reconciles media, stagger, parallax and changed lettering without losing authored widths', async ({ page }) => {
  await page.evaluate(() => {
    document.querySelector('#a')!.innerHTML = `
      <div id="stagger" data-enc-effect-children="pop" data-enc-trigger="manual" style="--enc-effect-stagger: 0.2s">
        <div class="enc-balloon">Hello</div>
        <div id="chat" class="enc-balloon" data-enc-tail="right">This is a much longer line of dialogue.</div>
      </div>
      <span class="enc-sfx" style="--enc-sfx-width: 50%; --enc-sfx-arc: 30deg; --enc-sfx-outline-width: 3px">Arc</span>
      <video data-enc-play="manual"></video>`;
    window.mountBook();
  });
  const chat = page.locator('#chat');
  await expect(chat).toHaveCSS('--enc-effect-delay', '0.2s');
  await expect(page.locator('.enc-sfx-svg')).toHaveCSS('width', '500px');
  await expect(page.locator('.enc-sfx-svg text')).toHaveCSS('-webkit-text-stroke-width', '0px');
  const widths = await chat.evaluate(el => {
    const reader = window.embedded;
    const before = el.style.width;
    reader.setMotion('reduced');
    const reduced = el.style.width;
    reader.setMotion('auto');
    el.style.width = '251px';
    document.querySelector<HTMLElement>('#stagger')!.style.setProperty('--enc-effect-stagger', '0.4s');
    document.querySelector('.enc-sfx')!.classList.remove('enc-sfx');
    document.querySelector('video')!.dataset.encPlay = 'visible';
    document.querySelector('#a')!.setAttribute('data-enc-parallax', '0.3');
    reader.refresh();
    return { before, reduced };
  });
  expect(widths.before).toMatch(/px$/);
  expect(widths.reduced).toBe(widths.before);
  await expect(page.locator('.enc-sfx-svg')).toHaveCount(0);
  await expect(chat).toHaveCSS('--enc-effect-delay', '0.4s');
  await expect(chat).toHaveCSS('width', '251px');
  await expect(page.locator('video')).toHaveJSProperty('muted', true);
  await expect(page.locator('#a')).toHaveAttribute('data-enc-parallax-active', '');
  await page.evaluate(() => window.embedded.destroy());
  expect(await chat.evaluate(el => el.style.width)).toBe('251px');
});

test('a mixed group retains panel coordinates and horizontal tails attach to the last member', async ({ page }) => {
  const result = await page.evaluate(async () => {
    document.querySelector('#a')!.innerHTML = `
      <div class="enc-band" style="--enc-band-height:500px">
        <div class="enc-panel enc-panel--shape-rounded" style="--enc-panel-width:600px">
          <div class="enc-balloon-group enc-balloon--breakout" data-enc-tail="90deg">
            <div class="enc-balloon">One</div><p>Two</p>
          </div>
        </div>
      </div>`;
    const reader = window.mountBook();
    const group = document.querySelector<HTMLElement>('.enc-balloon-group')!;
    const last = group.querySelector('p')!;
    const tips = [];
    for (const direction of ['90deg', '-90deg', 'right', '270deg']) {
      group.dataset.encTail = direction;
      reader.refresh();
      await new Promise(requestAnimationFrame);
      tips.push(parseFloat(group.style.getPropertyValue('--_enc-balloon-hover-origin').split(' ')[1]!));
    }
    group.removeAttribute('data-enc-tail');
    last.dataset.encTail = '90,80';
    reader.refresh();
    await new Promise(requestAnimationFrame);
    const point = group.style.getPropertyValue('--_enc-balloon-hover-origin').split(' ').map(parseFloat);
    const panel = document.querySelector<HTMLElement>('.enc-panel')!;
    return {
      count: group.querySelector('svg')?.dataset.encCompound, indent: last.offsetLeft,
      lastTop: last.offsetTop, tips, y: point[1]! + group.offsetTop, target: panel.offsetHeight * 0.8,
    };
  });
  expect(result.count).toBe('2');
  expect(result.target).toBe(400);
  expect(result.indent).toBeGreaterThan(0);
  for (const tip of result.tips) expect(tip).toBeGreaterThan(result.lastTop);
  expect(result.y).toBeCloseTo(result.target, 0);
});

test('a shaped inset mirrors reveal and parallax onto both sibling SVGs', async ({ page }) => {
  await page.evaluate(() => {
    document.querySelector('#a')!.innerHTML = `
      <div class="enc-panel" style="--enc-panel-height: 450px">
        <div class="enc-panel enc-panel--inset" data-enc-callout="20,30,4" data-enc-parallax="0.5"
          data-enc-effect="rise" data-enc-trigger="manual"
          style="--enc-panel-shape: circle(); --enc-panel-x: 60%; --enc-panel-width: 180px; --enc-panel-height: 180px; --enc-effect-duration: 40ms; --enc-effect-delay: 60ms"></div>
      </div>`;
    window.mountBook();
  });
  for (const selector of ['.enc-panel-halo', '.enc-zoom-callout']) {
    await expect(page.locator(selector)).toHaveCSS('opacity', '0');
  }
  await page.evaluate(() => window.embedded.triggerEffect(document.querySelector('.enc-panel--inset')!));
  await expect(page.locator('.enc-panel-halo')).toHaveCSS('opacity', '1');
  await page.evaluate(() => { document.querySelector('.enc-reader')!.scrollTop = 120; });
  await expect.poll(() => page.evaluate(() => {
    const layers = [...document.querySelectorAll('.enc-panel--inset, .enc-panel-halo, .enc-zoom-callout')];
    const styles = layers.map(el => getComputedStyle(el));
    return styles.every(style => style.translate === styles[0]!.translate &&
      !!style.getPropertyValue('--_enc-parallax-y') && !style.transitionProperty.includes('translate'));
  })).toBe(true);
});

test('curved and calculated panel clips diagnose lettering outside the painted face', async ({ page }) => {
  const clipped = await page.evaluate(() => {
    const root = document.querySelector('.enc-reader')!;
    const warnings: string[] = [];
    root.addEventListener('enc:composition-warning', e => {
      const { reason, element } = (e as CustomEvent).detail;
      if (reason === 'balloon-clipped-by-panel') warnings.push(element.id);
    });
    document.querySelector('#a')!.innerHTML = ['shape-circle', 'shape-ellipse', 'shape-rounded', 'shaped'].map(shape =>
      '<div class="enc-panel enc-panel--' + shape + '" style="--enc-panel-height: 300px; --enc-panel-radius: 80px">' +
      '<p class="enc-balloon" id="clip-' + shape + '">Corner</p></div>').join('');
    const polygon = document.querySelector<HTMLElement>('.enc-panel--shaped')!;
    polygon.style.setProperty('--enc-panel-shape', 'polygon(calc(10% + 10px) 0, 100% 0, 100% 100%, 0 100%)');
    window.mountBook();
    return warnings;
  });
  expect(clipped).toEqual(['clip-shape-circle', 'clip-shape-ellipse', 'clip-shape-rounded', 'clip-shaped']);
});

test('panel framing includes rotated breakout bounds and adjacent unowned narrative', async ({ page }) => {
  const framed = await page.evaluate(() => {
    const stage = document.querySelector<HTMLElement>('#a')!;
    stage.innerHTML = `
      <h2 style="position:absolute;left:100px;top:0;margin:0">Heading</h2>
      <div class="enc-panel enc-panel--absolute" style="--enc-panel-width:360px;--enc-panel-height:300px;--enc-panel-x:200px;--enc-panel-y:200px;--enc-panel-rotation:24deg">
        <p class="enc-balloon enc-balloon--breakout" style="--enc-balloon-x:85%;--enc-balloon-y:60%">Across the gutter</p>
      </div>
      <p class="enc-caption" style="--enc-caption-x:220px;--enc-caption-y:750px">Closing time.</p>
      <div class="enc-panel enc-panel--absolute" style="--enc-panel-width:300px;--enc-panel-height:200px;--enc-panel-y:1600px"></div>`;
    window.mountBook({ mode: 'panel', motion: 'reduced' });
    const slot = stage.parentElement!.getBoundingClientRect();
    return [...stage.querySelectorAll('h2, .enc-panel:first-of-type, .enc-balloon, .enc-caption')].map(el => {
      const box = el.getBoundingClientRect();
      return box.left >= slot.left - 1 && box.right <= slot.right + 1 &&
        box.top >= slot.top - 1 && box.bottom <= slot.bottom + 1;
    });
  });
  expect(framed).toEqual([true, true, true, true]);
});

test('rotated speech keeps its resting geometry, local RTL width and independent hover timing', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const stage = document.querySelector<HTMLElement>('#a')!;
    stage.innerHTML = `
      <div class="enc-panel" dir="rtl" style="--enc-panel-width:400px;--enc-panel-height:500px;--enc-panel-rotation:15deg;--enc-panel-border:4px">
        <p class="enc-balloon enc-balloon--breakout" data-enc-tail="bottom" style="--enc-balloon-x:10%;--enc-balloon-y:10%;--enc-balloon-max-width:45%">This fairly long line should wrap into a narrow balloon.</p>
      </div>
      <div class="enc-balloon" id="tilt" data-enc-tail="88,39" style="rotate:20deg;--enc-balloon-x:500px;--enc-balloon-y:100px;--enc-balloon-width:180px;--enc-balloon-fit:box;--enc-balloon-shadow:0 1px 2px 3px rgba(0,0,0,.4), 2px 2px red">Tilt</div>`;
    const tilt = document.querySelector<HTMLElement>('#tilt')!;
    const speech = document.querySelector<HTMLElement>('.enc-balloon--breakout')!;
    const panel = document.querySelector<HTMLElement>('.enc-panel')!;
    await document.fonts.ready;
    const pos = () => {
      const box = tilt.getBoundingClientRect();
      return [box.x, box.y];
    };
    const before = pos();
    const reader = window.mountBook();
    const first = pos();
    reader.refresh();
    await new Promise(requestAnimationFrame);
    const after = pos();
    const origin = getComputedStyle(speech).transformOrigin;
    const rect = speech.getBoundingClientRect();
    const bounds = panel.getBoundingClientRect();
    const dx = rect.x + rect.width / 2 - bounds.x - bounds.width / 2;
    const dy = rect.y + rect.height / 2 - bounds.y - bounds.height / 2;
    const angle = Math.PI / 12;
    const right = dx * Math.cos(angle) + dy * Math.sin(angle) + speech.offsetWidth / 2;
    return {
      before, first, after, width: speech.offsetWidth, right, origin,
      hoisted: speech.parentElement === stage,
      shadow: getComputedStyle(tilt.querySelector('svg')!).filter,
    };
  });
  expect(result.hoisted).toBe(true);
  expect(result.origin).not.toBe('0px 0px');
  expect(result.width).toBeLessThanOrEqual(177);
  expect(Math.abs(result.right - 392 * 0.4)).toBeLessThan(1);
  expect(result.shadow.match(/drop-shadow/g)).toHaveLength(2);
  for (let axis = 0; axis < 2; axis++) {
    expect(result.first[axis]).toBeCloseTo(result.before[axis]!, 0);
    expect(result.after[axis]).toBeCloseTo(result.before[axis]!, 0);
  }
});

test('safe bands use all four margins and an opt-in panel clips its direct crop', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const stage = document.querySelector<HTMLElement>('#a')!;
    stage.style.setProperty('--enc-page-margin', '20px 30px 40px 50px');
    stage.innerHTML = `
      <div class="enc-band enc-band--safe">
        <div class="enc-panel enc-panel--clip">
          <img class="enc-art enc-art--layer" width="1200" height="800" src="/assets/plate.svg"
            style="--enc-art-crop: 10% 20% 50% 60%" alt="Art">
        </div>
      </div>`;
    const panel = stage.querySelector<HTMLElement>('.enc-panel')!;
    const band = panel.parentElement!;
    const img = panel.querySelector('img')!;
    await img.decode();
    const reader = window.mountBook();
    const box = [band.offsetLeft, band.offsetTop, panel.offsetWidth, panel.offsetHeight];
    const overflow = getComputedStyle(panel).overflow;
    const cropped = img.offsetWidth > panel.offsetWidth;
    stage.style.setProperty('--enc-page-margin', '100px');
    reader.refresh();
    await new Promise(requestAnimationFrame);
    return { box, cropped, overflow, newWidth: panel.offsetWidth };
  });
  expect(result).toEqual({ box: [50, 20, 920, 1940], cropped: true, overflow: 'clip', newWidth: 800 });
});

test('explicit ownership overrides panel ancestry and projects inside a rotated border', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const stage = document.querySelector<HTMLElement>('#a')!;
    stage.innerHTML = `
      <div class="enc-panel" style="--enc-panel-height:400px;--enc-panel-width:400px">
        <p class="enc-balloon" data-enc-owner="speaker" data-enc-tail="50,50">Over here</p>
      </div>
      <div id="speaker" class="enc-panel enc-panel--absolute" style="--enc-panel-x:500px;--enc-panel-y:100px;--enc-panel-width:300px;--enc-panel-height:400px;--enc-panel-border:10px;--enc-panel-rotation:90deg"></div>
      <div class="enc-caption" data-enc-owner="speaker" data-enc-coords="owner" style="--enc-caption-x:25%;--enc-caption-y:0%">A reply</div>`;
    const reader = window.mountBook();
    const caption = stage.querySelector<HTMLElement>('.enc-caption')!;
    const speech = stage.querySelector<HTMLElement>('.enc-balloon')!;
    const tip = () => speech.style.getPropertyValue('--_enc-balloon-hover-origin');
    const implicit = tip();
    speech.dataset.encTail = 'speaker:50,50';
    caption.style.setProperty('--enc-effect-delay', '0.25s');
    reader.refresh();
    await new Promise(requestAnimationFrame);
    const coords = [caption.offsetLeft, caption.offsetTop];
    const explicit = tip();
    reader.destroy();
    return { implicit, explicit, coords, delay: caption.style.getPropertyValue('--enc-effect-delay') };
  });
  expect(result.implicit).toBeTruthy();
  expect(result.implicit).toBe(result.explicit);
  expect(result.coords).toEqual([840, 230]);
  expect(result.delay).toBe('0.25s');
});
