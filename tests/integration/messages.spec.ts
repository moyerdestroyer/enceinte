import { expect, test } from '@playwright/test';

const fixture = 'http://127.0.0.1:4175/messages.html';

for (const width of [1000, 600, 400]) {
  test(`texting threads align, scale, flip in RTL and tear down cleanly at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width: 1200, height: 1400 });
    await page.goto(fixture);
    const outcome = await page.evaluate(async (available) => {
      const entry = '/reader.ts';
      const { createReader } = await import(entry);
      const root = document.querySelector<HTMLElement>('#messages-reader')!;
      root.style.width = `${available}px`;
      const original = root.outerHTML;
      const reader = createReader(root);
      await document.fonts.ready;
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));

      const panelPhone = document.querySelector<HTMLElement>('#panel-phone')!.getBoundingClientRect();
      const phoneRec = document.querySelector<HTMLElement>('#phone-received')!;
      const phoneSent = document.querySelector<HTMLElement>('#phone-sent')!;
      const phoneRecRect = phoneRec.getBoundingClientRect();
      const phoneSentRect = phoneSent.getBoundingClientRect();
      const phoneRecStyle = getComputedStyle(phoneRec);
      const phoneSentStyle = getComputedStyle(phoneSent);

      const overlayThread = document.querySelector<HTMLElement>('#thread-overlay')!;
      const overlayPanel = document.querySelector<HTMLElement>('#panel-overlay')!.getBoundingClientRect();
      const overlayRect = overlayThread.getBoundingClientRect();
      const overlayStyle = getComputedStyle(overlayThread);
      const overlaySentStyle = getComputedStyle(document.querySelector<HTMLElement>('#overlay-sent')!);

      const rtlPanel = document.querySelector<HTMLElement>('#panel-rtl')!.getBoundingClientRect();
      const rtlRec = document.querySelector<HTMLElement>('#rtl-received')!;
      const rtlSent = document.querySelector<HTMLElement>('#rtl-sent')!;
      const rtlRecRect = rtlRec.getBoundingClientRect();
      const rtlSentRect = rtlSent.getBoundingClientRect();
      const rtlRecStyle = getComputedStyle(rtlRec);
      const rtlSentStyle = getComputedStyle(rtlSent);

      const proseThread = document.querySelector<HTMLElement>('#thread-prose')!;
      const proseP = document.querySelector<HTMLElement>('#prose-received p')!;
      const proseStyle = getComputedStyle(proseThread);
      const prosePStyle = getComputedStyle(proseP);
      const scale = available / 1000;

      const status = {
        ltrReceivedLeftGap: phoneRecRect.left - panelPhone.left,
        ltrReceivedRightGap: panelPhone.right - phoneRecRect.right,
        ltrSentLeftGap: phoneSentRect.left - panelPhone.left,
        ltrSentRightGap: panelPhone.right - phoneSentRect.right,
        ltrSentBelowReceived: phoneSentRect.top > phoneRecRect.bottom,
        ltrDistinctBackgrounds: phoneRecStyle.backgroundColor !== phoneSentStyle.backgroundColor,
        ltrReceivedTailRadius: Number.parseFloat(phoneRecStyle.borderBottomLeftRadius),
        ltrSentTailRadius: Number.parseFloat(phoneSentStyle.borderBottomRightRadius),
        overlayPosition: overlayStyle.position,
        overlayZIndex: overlayStyle.zIndex,
        overlayPadding: Number.parseFloat(overlayStyle.paddingTop),
        overlayOffsetX: (overlayRect.left - overlayPanel.left) / scale,
        overlayOffsetY: (overlayRect.top - overlayPanel.top) / scale,
        overlayCustomBg: overlaySentStyle.backgroundColor,
        rtlReceivedRightGap: rtlPanel.right - rtlRecRect.right,
        rtlReceivedLeftGap: rtlRecRect.left - rtlPanel.left,
        rtlSentLeftGap: rtlSentRect.left - rtlPanel.left,
        rtlSentRightGap: rtlPanel.right - rtlSentRect.right,
        rtlReceivedTailRadius: Number.parseFloat(rtlRecStyle.borderBottomRightRadius),
        rtlSentTailRadius: Number.parseFloat(rtlSentStyle.borderBottomLeftRadius),
        proseFontSize: Number.parseFloat(proseStyle.fontSize),
        proseTextIndent: Number.parseFloat(prosePStyle.textIndent),
        proseNotWrapped: !proseThread.closest('.enc-stage-slot'),
      };

      reader.destroy();
      return { ...status, restored: root.outerHTML === original };
    }, width);

    // LTR: received sits on the left, sent sits on the right and below received
    expect(outcome.ltrReceivedLeftGap).toBeLessThan(outcome.ltrReceivedRightGap);
    expect(outcome.ltrSentRightGap).toBeLessThan(outcome.ltrSentLeftGap);
    expect(outcome.ltrSentBelowReceived).toBe(true);
    expect(outcome.ltrDistinctBackgrounds).toBe(true);
    expect(outcome.ltrReceivedTailRadius).toBeCloseTo(4, 1);
    expect(outcome.ltrSentTailRadius).toBeCloseTo(4, 1);

    // Overlay: absolute, z-index 2, zero default padding, positioned at authored design coords
    expect(outcome.overlayPosition).toBe('absolute');
    expect(outcome.overlayZIndex).toBe('2');
    expect(outcome.overlayPadding).toBe(0);
    expect(outcome.overlayOffsetX).toBeCloseTo(43, 0); // 40px + 3px panel border
    expect(outcome.overlayOffsetY).toBeCloseTo(83, 0); // 80px + 3px panel border
    expect(outcome.overlayCustomBg).toBe('rgb(47, 93, 138)');

    // RTL: received flips to right (inline-start), sent flips to left (inline-end), logical corners flip
    expect(outcome.rtlReceivedRightGap).toBeLessThan(outcome.rtlReceivedLeftGap);
    expect(outcome.rtlSentLeftGap).toBeLessThan(outcome.rtlSentRightGap);
    expect(outcome.rtlReceivedTailRadius).toBeCloseTo(4, 1);
    expect(outcome.rtlSentTailRadius).toBeCloseTo(4, 1);

    // Standalone prose: reflows natively (~18px), zero paragraph indent inside bubbles
    expect(outcome.proseNotWrapped).toBe(true);
    expect(outcome.proseFontSize).toBeCloseTo(19 * 0.95, 1);
    expect(outcome.proseTextIndent).toBe(0);
    expect(outcome.restored).toBe(true);
  });
}
