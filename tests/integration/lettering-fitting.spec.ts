import { expect, test } from '@playwright/test';
import type { LetteringMeasurement } from 'enceinte/lettering';

const fixture = 'http://127.0.0.1:4175/measurement.html';
const route = '/labs/lettering/';

for (const width of [1000, 600, 400]) {
  test(`measurement remains in authored coordinates at ${width}px`, async ({ page }) => {
    await page.goto(fixture);
    const root = page.locator('#measurement');
    await expect(root).toHaveAttribute('data-enc-enhanced', '');
    await root.evaluate((element, value) => { (element as HTMLElement).style.width = `${value}px`; }, width);
    await expect.poll(() => root.locator('.enc-page').evaluate((element) => element.getBoundingClientRect().width)).toBeCloseTo(width, 0);
    const result = await page.evaluate(async () => {
      const entry = '/measurement.ts'; const { measureLettering } = await import(entry);
      const balloon = document.querySelector<HTMLElement>('#measured-balloon')!;
      const original = balloon.outerHTML;
      const result = await measureLettering(balloon, { minWidth: 280, maxWidth: 880 });
      return { ...result, unchanged: balloon.outerHTML === original, bodyCount: balloon.querySelectorAll('.enc-balloon-text').length };
    });
    expect(result).toMatchObject({ status: 'fits', backend: 'pretext', verified: true, unchanged: true, bodyCount: 1, bounds: { width: 600, height: 360 } });
    expect(Math.abs(result.predicted!.height - result.rendered.height)).toBeLessThanOrEqual(1);
    expect(result.predicted!.maxLineWidth).toBeGreaterThan(0);
    expect(result.predicted!.maxLineWidth).toBeLessThanOrEqual(result.rendered.width + 1);
    expect(result.suggestion!.width).toBeGreaterThanOrEqual(280);
    expect(result.suggestion!.width).toBeLessThanOrEqual(880);
    expect(result.suggestion!.maxLineWidth).toBeGreaterThan(0);
  });
}

test('Pretext matches native height across bundled faces, weights, italics and spacing', async ({ page }) => {
  await page.goto(fixture);
  const rows = await page.evaluate(async () => {
    const entry = '/measurement.ts'; const { measureLettering, getLetteringBounds } = await import(entry);
    const balloon = document.querySelector<HTMLElement>('#measured-balloon')!;
    const body = balloon.querySelector<HTMLElement>('.enc-balloon-text')!;
    body.style.lineHeight = '64px';
    const rows = [];
    for (const [family, weight, style] of [
      ['DeevadHand', '400', 'normal'], ['DeevadHand', '700', 'normal'], ['DeevadHand', '400', 'italic'],
      ['Alegreya', '400', 'normal'], ['Alegreya', '700', 'normal'], ['Alegreya', '400', 'italic'],
      ['Kalam', '400', 'normal'], ['IBM Plex Mono', '400', 'normal'],
    ]) {
      body.style.fontFamily = `'${family}'`; body.style.fontWeight = weight!; body.style.fontStyle = style!;
      for (const width of [420.5, 600, 760]) {
        balloon.style.setProperty('--enc-balloon-width', `${width}px`);
        body.style.setProperty('--enc-balloon-text-width', `${Math.floor(getLetteringBounds(balloon)!.safe.width * 4) / 4}px`);
        body.style.letterSpacing = width === 600 ? '2.5px' : '0px';
        const result = await measureLettering(balloon);
        rows.push({ family, weight, style, width, backend: result.backend, reason: result.reason, verified: result.verified,
          error: Math.abs(result.predicted?.height - result.rendered.height) });
      }
    }
    return rows;
  });
  expect(rows).toHaveLength(24);
  for (const row of rows) {
    expect(row.backend, JSON.stringify(row)).toBe('pretext');
    expect(row.verified, JSON.stringify(row)).toBe(true);
    expect(row.error, JSON.stringify(row)).toBeLessThanOrEqual(1);
  }
});

test('hard breaks, empty text and long unbroken words retain native wrapping', async ({ page }) => {
  await page.goto(fixture);
  const rows = await page.evaluate(async () => {
    const entry = '/measurement.ts'; const { measureLettering } = await import(entry);
    const balloon = document.querySelector<HTMLElement>('#measured-balloon')!;
    const body = balloon.querySelector<HTMLElement>('.enc-balloon-text')!;
    const rows = [];
    for (const html of ['Room for<br>every story.', 'Room<br><br>story.', 'Room<br>', '<br>', '', 'Supercalifragilisticexpialidocious'.repeat(3)]) {
      body.innerHTML = html;
      const result = await measureLettering(balloon, { minWidth: 280, maxWidth: 880 });
      rows.push({ html, backend: result.backend, verified: result.verified, reason: result.reason,
        predicted: result.predicted, actual: result.rendered.height, text: body.textContent });
    }
    body.textContent = 'Room for\nevery story.\nA frame.\nA door.\nA world.';
    body.style.whiteSpace = 'pre-line';
    const breaks = await measureLettering(balloon, { minWidth: 280, maxWidth: 880 });
    return { rows, breaks };
  });
  for (const row of rows.rows) {
    expect(row.backend, JSON.stringify(row)).toBe('pretext');
    expect(row.verified, JSON.stringify(row)).toBe(true);
  }
  expect(rows.rows[4]!.predicted).toMatchObject({ lineCount: 0, height: 0 });
  expect(rows.breaks).toMatchObject({ backend: 'pretext', status: 'overflow', verified: true, suggestion: null, predicted: { lineCount: 5 } });
});

test('rich inline emphasis uses Pretext rich-inline while unsupported font features retain native diagnostics', async ({ page }) => {
  await page.goto(fixture);
  const result = await page.evaluate(async () => {
    const entry = '/measurement.ts'; const { measureLettering } = await import(entry);
    const balloon = document.querySelector<HTMLElement>('#measured-balloon')!;
    const body = balloon.querySelector<HTMLElement>('.enc-balloon-text')!;
    body.innerHTML = 'Room for <em>every</em> story. <a href="#measurement">Read</a>';
    const em = body.querySelector('em')!;
    const link = body.querySelector<HTMLAnchorElement>('a')!;
    link.focus(); const selection = window.getSelection()!; selection.selectAllChildren(em);
    const selected = selection.toString(); const original = body.outerHTML;
    const mixed = await measureLettering(balloon, { minWidth: 280, maxWidth: 880 });
    const retained = body.outerHTML === original && body.querySelector('em') === em && document.activeElement === link && selection.toString() === selected;
    body.textContent = 'Room for every story.';
    body.style.fontFeatureSettings = '"liga" 0';
    const advanced = await measureLettering(balloon, { minWidth: 280, maxWidth: 880 });
    return { mixed, retained, advanced };
  });
  expect(result.mixed).toMatchObject({ backend: 'pretext', verified: true, reason: null });
  expect(result.advanced).toMatchObject({ backend: 'dom', reason: 'unsupported-font-settings', suggestion: null });
  expect(result.retained).toBe(true);
});

test('native font overhang remains distinguishable from a wrapping mismatch', async ({ page }) => {
  await page.goto(fixture);
  const result = await page.evaluate(async () => {
    const entry = '/measurement.ts'; const { measureLettering, getLetteringBounds } = await import(entry);
    const balloon = document.querySelector<HTMLElement>('#measured-balloon')!;
    const body = balloon.querySelector<HTMLElement>('.enc-balloon-text')!;
    balloon.style.setProperty('--enc-balloon-width', '420.5px');
    body.style.fontFamily = 'Alegreya';
    body.style.setProperty('--enc-balloon-text-width', `${Math.floor(getLetteringBounds(balloon)!.safe.width * 4) / 4}px`);
    return measureLettering(balloon, { minWidth: 280, maxWidth: 880 });
  });
  expect(result).toMatchObject({ backend: 'dom', reason: 'native-overflow', status: 'fits', verified: true, suggestion: null });
  expect(result.predicted!.height).toBeCloseTo(result.rendered.height, 0);
  expect(result.rendered.paintHeight).toBeGreaterThan(result.rendered.height);
});

test('native disagreement and off-center text cannot produce an optimistic width suggestion', async ({ page }) => {
  await page.goto(fixture);
  const result = await page.evaluate(async () => {
    const entry = '/measurement.ts'; const { measureLettering } = await import(entry);
    const balloon = document.querySelector<HTMLElement>('#measured-balloon')!;
    const body = balloon.querySelector<HTMLElement>('.enc-balloon-text')!;
    body.style.height = '150px';
    const mismatch = await measureLettering(balloon, { minWidth: 280, maxWidth: 880 });
    body.style.height = ''; balloon.style.alignItems = 'flex-start';
    const placement = await measureLettering(balloon, { minWidth: 280, maxWidth: 880 });
    return { mismatch, placement };
  });
  expect(result.mismatch).toMatchObject({ backend: 'dom', reason: 'prediction-mismatch', verified: false, suggestion: null });
  expect(result.placement).toMatchObject({ backend: 'dom', status: 'overflow', reason: 'uncentered-text', suggestion: null });
});

test('font loading can be cancelled without pending work touching the narrative', async ({ page }) => {
  await page.route('**/DeevadHand-Regular.ttf', () => {});
  await page.goto(fixture, { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#measurement')).toHaveAttribute('data-enc-enhanced', '');
  const result = await page.evaluate(async () => {
    const entry = '/measurement.ts'; const { measureLettering } = await import(entry);
    const balloon = document.querySelector<HTMLElement>('#measured-balloon')!;
    const original = balloon.outerHTML; const controller = new AbortController();
    const waiting = measureLettering(balloon, { signal: controller.signal }); controller.abort();
    let name = '';
    try { await waiting; } catch (error) { name = (error as Error).name; }
    return { name, unchanged: original === balloon.outerHTML };
  });
  expect(result).toEqual({ name: 'AbortError', unchanged: true });
});

test('late font completion is awaited and stale source is rejected', async ({ page }) => {
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => { release = resolve; });
  await page.route('**/DeevadHand-Regular.ttf', async (request) => { await gate; await request.continue(); });
  await page.goto(fixture, { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#measurement')).toHaveAttribute('data-enc-enhanced', '');
  await page.evaluate(async () => {
    const entry = '/measurement.ts'; const { measureLettering } = await import(entry);
    const balloon = document.querySelector<HTMLElement>('#measured-balloon')!;
    const probe = window as Window & { fitDone?: boolean; staleFit?: Promise<string>; readyFit?: Promise<string> };
    probe.readyFit = measureLettering(balloon).then((result: LetteringMeasurement) => { probe.fitDone = true; return result.backend; }).catch((error: Error) => error.name);
    probe.staleFit = measureLettering(balloon).then(() => 'unexpected').catch((error: Error) => error.name);
    balloon.querySelector('.enc-balloon-text')!.textContent = 'The source changed while the font was loading.';
  });
  expect(await page.evaluate(() => (window as Window & { fitDone?: boolean }).fitDone ?? false)).toBe(false);
  release();
  // Both operations captured the old source, so neither may return its suggestion.
  const name = await page.evaluate(() => (window as Window & { staleFit?: Promise<string> }).staleFit);
  expect(name).toBe('AbortError');
  await page.evaluate(async () => { try { await (window as Window & { readyFit?: Promise<string> }).readyFit; } catch { /* expected stale-source cancellation */ } });
  const current = await page.evaluate(async () => {
    const entry = '/measurement.ts'; const { measureLettering } = await import(entry);
    return measureLettering(document.querySelector('#measured-balloon'));
  });
  expect(current).toMatchObject({ backend: 'pretext', verified: true });
});

test('the fitting study diagnoses long copy and applies a width only after an author action', async ({ page }) => {
  await page.goto('/labs/lettering/');
  const study = page.locator('[data-fitting-study]');
  await expect(study).toHaveAttribute('data-fitting-backend', 'pretext');
  const balloon = study.locator('[data-fitting-balloon]');
  await study.getByRole('button', { name: 'Long copy', exact: true }).click();
  await expect(study).toHaveAttribute('data-fitting-state', 'overflow');
  await expect(balloon).toHaveCSS('width', '420px');
  const text = await study.locator('[data-fitting-copy]').textContent();
  await expect(study.getByRole('button', { name: 'Use suggested width', exact: true })).toBeEnabled();
  await study.getByRole('button', { name: 'Use suggested width', exact: true }).click();
  await expect(study).toHaveAttribute('data-fitting-state', 'fits');
  await expect(balloon).toHaveCSS('font-size', '40px');
  await expect(study.locator('[data-fitting-copy]')).toHaveText(text!);
  await study.getByRole('button', { name: 'Hard breaks', exact: true }).click();
  await expect(study.locator('[data-fitting-suggestion]')).toContainText('No width in this range fits');
  await expect(study.getByRole('button', { name: 'Use suggested width', exact: true })).toBeDisabled();
  await study.getByRole('button', { name: 'Emphasis', exact: true }).click();
  await expect(study).toHaveAttribute('data-fitting-backend', 'pretext');
  await expect(study.locator('[data-fitting-copy] em')).toHaveText('every');
  await expect(study.locator('[data-fitting-status]')).toContainText('Pretext agrees');
  await study.getByRole('button', { name: 'Reset study', exact: true }).click();
  await expect(study).toHaveAttribute('data-fitting-backend', 'pretext');
});

test('optional measurement loads on its study only and fits mobile', async ({ page }) => {
  const requests: string[] = []; page.on('request', (request) => requests.push(request.url()));
  await page.goto('/');
  expect(requests.some((url) => /lettering-fitting.*\.js/.test(url))).toBe(false);
  await page.setViewportSize({ width: 390, height: 844 }); await page.goto(route);
  await expect(page.locator('[data-fitting-study]')).toHaveAttribute('data-fitting-backend', 'pretext');
  expect(requests.some((url) => /lettering-fitting.*\.js/.test(url))).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
