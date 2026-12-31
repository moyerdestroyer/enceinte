import { expect, test } from '@playwright/test';

const fixture = 'http://127.0.0.1:4175/formats-comic.html';

for (const width of [1000, 600, 400]) {
  test(`sticky notes, email, social post, inset zoom and action lines work and tear down at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width: 1200, height: 1500 });
    const stylesheet = page.waitForResponse(response => response.url().includes('/formats-comic.scss'));
    await page.goto(fixture);
    expect((await stylesheet).ok()).toBe(true);
    const outcome = await page.evaluate(async (available) => {
      const entry = '/reader.ts';
      const { createReader } = await import(entry);
      const root = document.querySelector<HTMLElement>('#comic-formats-reader')!;
      root.style.width = `${available}px`;
      const original = root.outerHTML;
      const reader = createReader(root);
      await document.fonts.ready;
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));

      const note = document.querySelector<HTMLElement>('#sticky-note')!;
      const noteStyle = getComputedStyle(note);
      const email = document.querySelector<HTMLElement>('#inbox-email')!;
      const emailStyle = getComputedStyle(email);
      const emailMetaStyle = getComputedStyle(email.querySelector('.enc-email-meta')!);
      const post = document.querySelector<HTMLElement>('#social-post')!;
      const postStyle = getComputedStyle(post);

      const basePanel = document.querySelector<HTMLElement>('#base-panel')!;
      const nestedZoomSvg = basePanel.querySelector<SVGSVGElement>(':scope > .enc-zoom-callout');
      const insetStage = document.querySelector<HTMLElement>('#inset-stage')!;
      const siblingZoomSvg = insetStage.querySelector<SVGSVGElement>(':scope > .enc-zoom-callout');
      const nestedInsetStyle = getComputedStyle(document.querySelector<HTMLElement>('#nested-inset')!);

      const speedStyle = getComputedStyle(document.querySelector<HTMLElement>('#fx-speed')!);
      const focusStyle = getComputedStyle(document.querySelector<HTMLElement>('#fx-focus')!);

      const status = {
        notePosition: noteStyle.position,
        noteZIndex: noteStyle.zIndex,
        noteRotated: noteStyle.rotate !== 'none',
        noteFont: noteStyle.fontFamily,
        emailFont: emailStyle.fontFamily,
        emailMetaDisplay: emailMetaStyle.display,
        postFont: postStyle.fontFamily,
        postPosition: postStyle.position,
        postZIndex: postStyle.zIndex,
        insetPosition: nestedInsetStyle.position,
        insetZIndex: nestedInsetStyle.zIndex,
        nestedZoomPresent: Boolean(nestedZoomSvg),
        nestedZoomLines: nestedZoomSvg?.querySelectorAll('.enc-zoom-line').length ?? 0,
        nestedZoomCircleR: Number.parseFloat(nestedZoomSvg?.querySelector('.enc-zoom-target')?.getAttribute('r') ?? '0'),
        nestedZoomCustomStroke: nestedZoomSvg?.style.getPropertyValue('--enc-zoom-stroke').trim() ?? '',
        siblingZoomPresent: Boolean(siblingZoomSvg),
        siblingZoomDash: siblingZoomSvg?.style.getPropertyValue('--enc-zoom-dash').trim() ?? '',
        speedBgImage: speedStyle.backgroundImage.includes('data:image/svg+xml'),
        focusBgImage: focusStyle.backgroundImage.includes('repeating-conic-gradient'),
      };

      reader.destroy();
      return {
        ...status,
        zoomCleanedUp: root.querySelectorAll('.enc-zoom-callout').length === 0,
        restored: root.outerHTML === original,
      };
    }, width);

    expect(outcome.notePosition).toBe('absolute');
    expect(outcome.noteZIndex).toBe('2');
    expect(outcome.noteRotated).toBe(true);
    expect(outcome.noteFont).toContain('Kalam');
    expect(outcome.emailFont).toContain('IBM Plex Sans');
    expect(outcome.emailMetaDisplay).toBe('grid');
    expect(outcome.postFont).toContain('IBM Plex Sans');
    expect(outcome.postPosition).toBe('absolute');
    expect(outcome.postZIndex).toBe('2');

    expect(outcome.insetPosition).toBe('absolute');
    expect(outcome.insetZIndex).toBe('2');
    expect(outcome.nestedZoomPresent).toBe(true);
    expect(outcome.nestedZoomLines).toBe(2);
    expect(outcome.nestedZoomCircleR).toBeGreaterThan(0);
    expect(outcome.nestedZoomCustomStroke).toBe('#f5f0e6');
    expect(outcome.siblingZoomPresent).toBe(true);
    expect(outcome.siblingZoomDash).toBe('6 4');

    expect(outcome.speedBgImage).toBe(true);
    expect(outcome.focusBgImage).toBe(true);

    expect(outcome.zoomCleanedUp).toBe(true);
    expect(outcome.restored).toBe(true);
  });
}
