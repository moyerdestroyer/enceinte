import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const fixture = 'http://127.0.0.1:4175/effects.html';
const studyRoute = '/labs/motion/';

// Simulate the browser visibility signal without relying on headless tab focus.
async function setDocumentHidden(page: Page, hidden: boolean) {
  await page.evaluate((value) => {
    Object.defineProperty(document, 'hidden', { configurable: true, value });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
}

for (const policy of ['visible', 'enter'] as const) {
  test(`looping ${policy} video survives layout syncs and resumes after visibility and motion pauses`, async ({ page }) => {
    await page.setViewportSize({ width: 1200, height: 700 });
    await page.goto(fixture);
    await page.evaluate(async (value) => {
      const entry = '/effects.ts';
      const { reader, createReader } = await import(entry);
      reader.destroy();
      document.querySelector<HTMLVideoElement>('#fx-video')!.dataset.encPlay = value;
      createReader(document.querySelector('#fx-reader'));
    }, policy);
    const video = page.locator('#fx-video');
    await video.scrollIntoViewIfNeeded();
    await expect(video).toHaveJSProperty('paused', false);
    await expect(video).toHaveJSProperty('loop', true);
    await expect(video).toHaveJSProperty('muted', true);

    const calls = await page.evaluate(async () => {
      const entry = '/effects.ts';
      const { createReader, videoCalls } = await import(entry);
      const before = [...videoCalls];
      const reader = createReader(document.querySelector('#fx-reader'));
      reader.refresh();
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      reader.refresh();
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      return { before, after: [...videoCalls] };
    });
    expect(calls.after).toEqual(calls.before);
    await expect(video).toHaveJSProperty('paused', false);

    await setDocumentHidden(page, true);
    await expect(video).toHaveJSProperty('paused', true);
    await setDocumentHidden(page, false);
    await expect(video).toHaveJSProperty('paused', false);

    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(video).toHaveJSProperty('paused', true);
    await video.scrollIntoViewIfNeeded();
    await expect(video).toHaveJSProperty('paused', false);

    await page.evaluate(async () => {
      const entry = '/effects.ts';
      (await import(entry)).createReader(document.querySelector('#fx-reader')).setMotion('reduced');
    });
    await expect(video).toHaveJSProperty('paused', true);
    await page.evaluate(async () => {
      const entry = '/effects.ts';
      (await import(entry)).createReader(document.querySelector('#fx-reader')).setMotion('auto');
    });
    await expect(video).toHaveJSProperty('paused', false);

    await page.evaluate(async () => {
      const entry = '/effects.ts';
      (await import(entry)).createReader(document.querySelector('#fx-reader')).destroy();
    });
    await expect(video).toHaveJSProperty('paused', true);
    await setDocumentHidden(page, true);
    await setDocumentHidden(page, false);
    await expect(video).toHaveJSProperty('paused', true);
  });
}

test('opt-in non-looping enter video stays completed across later layout and viewport changes', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 700 });
  await page.goto(fixture);
  await page.evaluate(async () => {
    const entry = '/effects.ts';
    const { reader, createReader } = await import(entry);
    reader.destroy();
    const video = document.querySelector<HTMLVideoElement>('#fx-video')!;
    video.loop = false;
    video.dataset.encPlay = 'enter';
    createReader(document.querySelector('#fx-reader'));
  });
  const video = page.locator('#fx-video');
  await video.scrollIntoViewIfNeeded();
  await expect(video).toHaveJSProperty('paused', false);
  await page.evaluate(async () => {
    const entry = '/effects.ts';
    const { createReader } = await import(entry);
    const video = document.querySelector<HTMLVideoElement>('#fx-video')!;
    // The fixture stubs playback; simulate native completion without a codec dependency.
    video.pause();
    Object.defineProperty(video, 'ended', { configurable: true, value: true });
    video.dispatchEvent(new Event('ended'));
    createReader(document.querySelector('#fx-reader')).refresh();
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  });
  await expect(video).toHaveJSProperty('paused', true);
  await page.evaluate(() => window.scrollTo(0, 0));
  await video.scrollIntoViewIfNeeded();
  await setDocumentHidden(page, true);
  await setDocumentHidden(page, false);
  await expect(video).toHaveJSProperty('paused', true);
});

test('atmosphere and parallax restore visibility state after tab return and release it on teardown', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 700 });
  await page.goto(fixture);
  const rain = page.locator('#fx-rain');
  const mist = page.locator('#fx-stage-2 .enc-effect--mist');
  const parallax = page.locator('#fx-parallax-bg');
  await expect(rain).toHaveCSS('animation-play-state', 'running');
  await expect(mist).toHaveCSS('animation-play-state', 'paused');
  await expect(parallax).toHaveCSS('will-change', 'auto');
  await setDocumentHidden(page, true);
  await expect(rain).toHaveCSS('animation-play-state', 'paused');
  await setDocumentHidden(page, false);
  await expect(rain).toHaveCSS('animation-play-state', 'running');
  await expect(mist).toHaveCSS('animation-play-state', 'paused');

  await page.locator('#fx-panel-parallax').scrollIntoViewIfNeeded();
  await expect(parallax).toHaveAttribute('data-enc-parallax-active', '');
  await expect(parallax).toHaveCSS('will-change', 'translate');
  await setDocumentHidden(page, true);
  await expect(parallax).not.toHaveAttribute('data-enc-parallax-active');
  await expect(parallax).toHaveCSS('will-change', 'auto');
  await setDocumentHidden(page, false);
  await expect(parallax).toHaveCSS('will-change', 'translate');

  await page.evaluate(async () => {
    const entry = '/effects.ts';
    (await import(entry)).reader.setMotion('reduced');
  });
  await expect(parallax).not.toHaveAttribute('data-enc-parallax-active');
  await expect(parallax).toHaveCSS('will-change', 'auto');
  await page.evaluate(async () => {
    const entry = '/effects.ts';
    (await import(entry)).reader.setMotion('auto');
  });
  await expect(parallax).toHaveCSS('will-change', 'translate');
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(parallax).not.toHaveAttribute('data-enc-parallax-active');
  await expect(parallax).toHaveCSS('will-change', 'auto');
  await page.locator('#fx-panel-parallax').scrollIntoViewIfNeeded();
  await expect(parallax).toHaveCSS('will-change', 'translate');

  await page.evaluate(async () => {
    const entry = '/effects.ts';
    (await import(entry)).reader.destroy();
  });
  await expect(page.locator('[data-enc-parallax-active]')).toHaveCount(0);
  await setDocumentHidden(page, true);
  await expect(page.locator('[data-enc-effect-paused], [data-enc-parallax-active]')).toHaveCount(0);
});

test('M4 reveals, manual trigger, invalid warning, parallax transform composition, overlays and visible-only video', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 700 });
  await page.goto(fixture);

  // Stage 1 is onscreen: enter-triggered presets activate while manual stays armed and invalid stays static + warns.
  await expect(page.locator('#fx-fade')).toHaveAttribute('data-enc-effect-state', 'active');
  await expect(page.locator('#fx-rise')).toHaveAttribute('data-enc-effect-state', 'active');
  await expect(page.locator('#fx-pop')).toHaveAttribute('data-enc-effect-state', 'active');
  await expect(page.locator('#fx-flash')).toHaveAttribute('data-enc-effect-state', 'active');
  await expect(page.locator('#fx-shake')).toHaveAttribute('data-enc-effect-state', 'active');
  await expect(page.locator('#fx-wipe')).toHaveAttribute('data-enc-effect-state', 'active');
  await expect(page.locator('#fx-manual')).toHaveAttribute('data-enc-effect-state', 'armed');
  await expect(page.locator('#fx-invalid')).not.toHaveAttribute('data-enc-effect-state');
  await expect(page.locator('#fx-invalid')).toHaveCSS('opacity', '1');
  await expect(page.locator('#fx-rain')).not.toHaveAttribute('data-enc-effect-paused', '');

  // Trigger manual effect explicitly via reader.triggerEffect().
  const afterManual = await page.evaluate(async () => {
    const entry = '/effects.ts';
    const { reader, warnings, effectEvents } = await import(entry);
    let bubbledToBody = false;
    const onBody = () => { bubbledToBody = true; };
    document.body.addEventListener('enc:effect-enter', onBody);
    const triggered = reader.triggerEffect(document.querySelector('#fx-manual')!);
    document.body.removeEventListener('enc:effect-enter', onBody);
    const parentParallax = document.createElement('div');
    parentParallax.setAttribute('data-enc-parallax', '1');
    parentParallax.style.setProperty('--_enc-parallax-y', '24px');
    const childParallax = document.createElement('div');
    childParallax.setAttribute('data-enc-parallax', '1');
    parentParallax.append(childParallax);
    document.querySelector('#fx-reader')!.append(parentParallax);
    const childTranslate = getComputedStyle(childParallax).translate;
    parentParallax.remove();
    return {
      triggered,
      bubbledToBody,
      childTranslate,
      manualState: document.querySelector('#fx-manual')!.getAttribute('data-enc-effect-state'),
      warnings,
      hasManualEvent: effectEvents.some((e: { id: string; trigger: string }) => e.id === 'fx-manual' && e.trigger === 'manual'),
    };
  });
  expect(afterManual.triggered).toBe(true);
  expect(afterManual.bubbledToBody).toBe(false);
  expect(['none', '0px']).toContain(afterManual.childTranslate);
  expect(afterManual.manualState).toBe('active');
  expect(afterManual.warnings).toEqual([{ reason: 'invalid-effect', id: 'fx-invalid' }]);
  expect(afterManual.hasManualEvent).toBe(true);

  // Scroll to Stage 2: rain on Stage 1 pauses offscreen, stage-triggered caption activates, parallax moves without clobbering authored rotate/scale, and video plays muted.
  await page.locator('#fx-stage-2').scrollIntoViewIfNeeded();
  await expect(page.locator('#fx-stage-caption')).toHaveAttribute('data-enc-effect-state', 'active');
  await expect(page.locator('#fx-rain')).toHaveAttribute('data-enc-effect-paused', '');

  await page.locator('#fx-panel-video').scrollIntoViewIfNeeded();
  await expect.poll(() => page.evaluate(async () => {
    const entry = '/effects.ts';
    return (await import(entry)).videoCalls;
  })).toContain('play');

  const parallaxCheck = await page.evaluate(() => {
    const bg = document.querySelector<HTMLElement>('#fx-parallax-bg')!;
    const fg = document.querySelector<HTMLElement>('#fx-parallax-fg')!;
    const bgStyle = getComputedStyle(bg);
    return {
      // Authored transform (-4deg rotation + 1.15 scale) stays intact while parallax uses --_enc-parallax-y / translate.
      authoredTransform: bgStyle.transform,
      bgParallaxY: bg.style.getPropertyValue('--_enc-parallax-y'),
      fgParallaxY: fg.style.getPropertyValue('--_enc-parallax-y'),
      videoMuted: document.querySelector<HTMLVideoElement>('#fx-video')!.muted,
    };
  });
  expect(parallaxCheck.authoredTransform).toMatch(/^matrix\(/);
  expect(parallaxCheck.authoredTransform).not.toBe('matrix(1, 0, 0, 1, 0, 0)');
  expect(parallaxCheck.bgParallaxY).toMatch(/^-?\d+(?:\.\d+)?px$/);
  expect(parallaxCheck.fgParallaxY).toMatch(/^-?\d+(?:\.\d+)?px$/);
  expect(parallaxCheck.videoMuted).toBe(true);

  // Scroll back to top: Stage 2 video pauses when offscreen.
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect.poll(() => page.evaluate(async () => {
    const entry = '/effects.ts';
    return (await import(entry)).videoCalls;
  })).toContain('pause');
});

test('M4 respects setMotion(reduced), prefers-reduced-motion and exact destroy() teardown', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 700 });
  await page.goto(fixture);
  await expect(page.locator('#fx-manual')).toHaveAttribute('data-enc-effect-state', 'armed');

  // Switching to reduced motion via API exposes armed elements, clears parallax and marks root reduced.
  const reduced = await page.evaluate(async () => {
    const entry = '/effects.ts';
    const { reader } = await import(entry);
    reader.setMotion('reduced');
    return {
      motion: reader.motion,
      rootAttr: document.querySelector('#fx-reader')!.getAttribute('data-enc-motion'),
      manualState: document.querySelector('#fx-manual')!.getAttribute('data-enc-effect-state'),
      manualOpacity: getComputedStyle(document.querySelector('#fx-manual')!).opacity,
    };
  });
  expect(reduced).toEqual({
    motion: 'reduced',
    rootAttr: 'reduced',
    manualState: null,
    manualOpacity: '1',
  });

  // Restore auto, then test OS reduced-motion media query + exact DOM teardown.
  await page.evaluate(async () => {
    const entry = '/effects.ts';
    (await import(entry)).reader.setMotion('auto');
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.locator('#fx-reader')).toHaveAttribute('data-enc-motion', 'reduced');
  await expect(page.locator('#fx-manual')).not.toHaveAttribute('data-enc-effect-state');

  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const teardown = await page.evaluate(async () => {
    const entry = '/effects.ts';
    const { createReader, reader } = await import(entry);
    reader.destroy();
    const root = document.querySelector<HTMLElement>('#fx-reader')!;
    const original = root.outerHTML;
    const second = createReader(root);
    second.triggerEffect(root.querySelector('#fx-manual')!);
    second.destroy();
    second.destroy();
    return {
      exact: root.outerHTML === original,
      generated: root.querySelectorAll('[data-enc-generated]').length,
      leftoverStates: root.querySelectorAll('[data-enc-effect-state], [data-enc-effect-paused], [data-enc-parallax-active]').length,
    };
  });
  expect(teardown).toEqual({ exact: true, generated: 0, leftoverStates: 0 });
});

test('Motion Lab stock effects study switches presets, atmosphere, reduced motion and redirects missing slash', async ({ page }) => {
  await page.goto('/labs/motion');
  await expect(page).toHaveURL(/\/labs\/motion\/$/);

  const root = page.locator('[data-fx-reader]');
  await expect(root).toHaveAttribute('data-enc-enhanced', '');

  await root.evaluate(el => {
    el.addEventListener('enc:effect-enter', event => {
      const { element, effect } = (event as CustomEvent).detail;
      if (element.matches('[data-fx-sample]')) element.dataset.lastEffect = effect;
    });
  });
  await page.getByRole('combobox', { name: 'Reveal preset', exact: true }).selectOption('flash');
  await expect(root.locator('[data-fx-sample][data-last-effect="flash"]')).toHaveCount(3);
  await expect(root.locator('[data-fx-sample]').first()).toHaveAttribute('data-enc-effect', 'flash');
  // Replayed reveals re-arm offscreen. Check the active state in the viewport.
  await root.locator('[data-fx-sample]').first().evaluate(el => el.scrollIntoView({ block: 'center' }));
  await expect(root.locator('[data-fx-sample]').first()).toHaveAttribute('data-enc-effect-state', 'active');

  await page.getByRole('combobox', { name: 'Atmosphere overlay', exact: true }).selectOption('snow');
  await expect(root.locator('[data-fx-overlay]')).toHaveClass(/enc-effect--snow/);

  await page.getByRole('button', { name: 'Simulate reduced motion', exact: true }).click();
  await expect(root).toHaveAttribute('data-enc-motion', 'reduced');
  await page.getByRole('combobox', { name: 'Reveal preset', exact: true }).selectOption('shake');
  await page.getByRole('button', { name: 'Replay effect', exact: true }).click();
  await expect(root.locator('[data-fx-sample][data-enc-effect-state]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Restore motion', exact: true }).click();
  await expect(root).not.toHaveAttribute('data-enc-motion', 'reduced');

  await page.setViewportSize({ width: 375, height: 812 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});

test('Motion Lab multi-plane parallax separates vertical depth planes and drives horizontal counter-pan on vertical scroll', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto(studyRoute);

  const root = page.locator('[data-parallax-reader]');
  await expect(root).toHaveAttribute('data-enc-enhanced', '');

  // Scroll the diorama toward the lower edge of the viewport so vertical & horizontal parallax shifts are non-zero.
  await page.evaluate(() => {
    const panel = document.querySelector<HTMLElement>('#px-diorama-panel')!;
    const top = panel.getBoundingClientRect().top + window.scrollY;
    window.scrollTo(0, Math.max(0, top - 420));
  });

  await expect.poll(() => page.evaluate(() => {
    const fore = document.querySelector<HTMLElement>('[data-px-layer="fore"]')!;
    return Number.parseFloat(fore.style.getPropertyValue('--_enc-parallax-y')) || 0;
  })).not.toBe(0);

  const shifts = await page.evaluate(() => {
    const read = (name: string, prop: string) =>
      Number.parseFloat(document.querySelector<HTMLElement>(`[data-px-layer="${name}"]`)!.style.getPropertyValue(prop)) || 0;
    return {
      sky: read('sky', '--_enc-parallax-y'),
      mid: read('mid', '--_enc-parallax-y'),
      fore: read('fore', '--_enc-parallax-y'),
    };
  });
  expect(Math.sign(shifts.sky)).toBe(-Math.sign(shifts.fore));
  expect(Math.abs(shifts.fore)).toBeGreaterThan(Math.abs(shifts.mid));

  // Scroll to the horizontal pan panel and verify vertical scroll drives opposite --_enc-parallax-x shifts.
  await page.evaluate(() => {
    const panel = document.querySelector<HTMLElement>('#px-pan-panel')!;
    const top = panel.getBoundingClientRect().top + window.scrollY;
    window.scrollTo(0, Math.max(0, top - 460));
  });

  await expect.poll(() => page.evaluate(() => {
    const fg = document.querySelector<HTMLElement>('[data-px-layer="pan-fg"]')!;
    return Number.parseFloat(fg.style.getPropertyValue('--_enc-parallax-x')) || 0;
  })).not.toBe(0);

  const panShifts = await page.evaluate(() => {
    const read = (name: string) =>
      Number.parseFloat(document.querySelector<HTMLElement>(`[data-px-layer="${name}"]`)!.style.getPropertyValue('--_enc-parallax-x')) || 0;
    return { bg: read('pan-bg'), fg: read('pan-fg') };
  });
  expect(Math.sign(panShifts.bg)).toBe(-Math.sign(panShifts.fg));

  // Simulated reduced motion snaps every parallax layer back to resting composition.
  await page.getByRole('button', { name: 'Simulate reduced parallax', exact: true }).click();
  await expect(root).toHaveAttribute('data-enc-motion', 'reduced');
  const cleared = await page.evaluate(() => ({
    foreY: document.querySelector<HTMLElement>('[data-px-layer="fore"]')!.style.getPropertyValue('--_enc-parallax-y'),
    panX: document.querySelector<HTMLElement>('[data-px-layer="pan-fg"]')!.style.getPropertyValue('--_enc-parallax-x'),
  }));
  expect(cleared).toEqual({ foreY: '', panX: '' });
});

test('data-enc-effect-children staggers direct children, honors opt-out and restores DOM on destroy', async ({ page }) => {
  await page.goto(fixture);
  const result = await page.evaluate(async () => {
    const entry = '/effects.ts';
    const { createReader, reader: initialReader } = await import(entry);
    initialReader.destroy();
    const host = document.createElement('div');
    host.innerHTML = `<div class="enc-reader" id="stagger-reader"><article class="enc-book">
      <section class="enc-page" style="--enc-page-height: 400px">
        <div class="enc-panel" style="--enc-panel-height: 360px">
          <ol class="enc-messages" id="stagger-list" data-enc-effect-children="pop" data-enc-trigger="manual" style="--enc-effect-stagger: 0.15s">
            <li class="enc-messages-header" data-enc-effect="none">Header</li>
            <li class="enc-message enc-message--received">One</li>
            <li class="enc-message enc-message--sent">Two</li>
            <li class="enc-message enc-message--received">Three</li>
          </ol>
        </div>
      </section>
    </article></div>`;
    document.body.append(host);
    const root = host.querySelector<HTMLElement>('#stagger-reader')!;
    const before = root.outerHTML;
    const reader = createReader(root);
    const list = root.querySelector<HTMLElement>('#stagger-list')!;
    const items = [...list.querySelectorAll<HTMLElement>('li')];
    const armed = {
      headerState: items[0]!.getAttribute('data-enc-effect-state'),
      childEffects: items.slice(1).map((el) => el.getAttribute('data-enc-effect')),
      childStates: items.slice(1).map((el) => el.getAttribute('data-enc-effect-state')),
      childDelays: items.slice(1).map((el) => el.style.getPropertyValue('--enc-effect-delay')),
    };
    const triggered = reader.triggerEffect(list);
    const activeStates = items.slice(1).map((el) => el.getAttribute('data-enc-effect-state'));
    reader.destroy();
    const restored = root.outerHTML === before;
    host.remove();
    return { armed, triggered, activeStates, restored };
  });
  expect(result).toEqual({
    armed: {
      headerState: null,
      childEffects: ['pop', 'pop', 'pop'],
      childStates: ['armed', 'armed', 'armed'],
      childDelays: ['', '0.15s', '0.3s'],
    },
    triggered: true,
    activeStates: ['active', 'active', 'active'],
    restored: true,
  });
});
