import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { collectCssNames, labs } from '../../scripts/api-docs.ts';

test('built docs pages have working internal links and section anchors', async ({ page }) => {
  await page.goto('/');
  const failures = await page.evaluate(async (labSlugs) => {
    const startUrls = ['/', '/guides/getting-started/', '/gallery/', ...labSlugs.map((lab) => `/labs/${lab}/`)];
    const cache = new Map<string, string>();
    const parser = new DOMParser();
    const issues: string[] = [];
    const fetchHtml = async (pathname: string) => {
      if (!cache.has(pathname)) {
        const response = await fetch(pathname);
        if (!response.ok) return { status: response.status, html: '' };
        cache.set(pathname, await response.text());
      }
      return { status: 200, html: cache.get(pathname)! };
    };
    const idsByPath = new Map<string, Set<string>>();
    for (const url of startUrls) {
      const { status, html } = await fetchHtml(url);
      if (status !== 200) issues.push(`Missing page ${url} (${status})`);
      const doc = parser.parseFromString(html, 'text/html');
      idsByPath.set(url, new Set([...doc.querySelectorAll('[id]')].map((el) => el.id)));
    }
    for (const [pageUrl, ids] of idsByPath) {
      const doc = parser.parseFromString(cache.get(pageUrl)!, 'text/html');
      for (const anchor of doc.querySelectorAll('a[href]')) {
        const raw = anchor.getAttribute('href')!;
        if (raw.startsWith('mailto:') || raw.startsWith('tel:')) continue;
        const resolved = new URL(raw, new URL(pageUrl, location.origin).href);
        if (resolved.origin !== location.origin) continue;
        const targetPath = resolved.pathname.endsWith('/') || resolved.pathname.includes('.')
          ? resolved.pathname
          : resolved.pathname + '/';
        const { status, html } = await fetchHtml(targetPath);
        if (status !== 200) {
          issues.push(`${pageUrl} -> ${raw} (${status})`);
          continue;
        }
        if (resolved.hash) {
          const id = decodeURIComponent(resolved.hash.slice(1));
          let targetIds = idsByPath.get(targetPath);
          if (!targetIds && html) {
            targetIds = new Set([...parser.parseFromString(html, 'text/html').querySelectorAll('[id]')].map((el) => el.id));
          }
          if (targetIds && !targetIds.has(id) && !ids.has(id)) {
            issues.push(`${pageUrl} -> ${raw} (missing fragment ${id})`);
          }
        }
      }
    }
    return issues;
  }, [...labs]);
  expect(failures).toEqual([]);
});

test('homepage example search finds every public authored class with a valid built anchor', async ({ page }) => {
  const cssText = readFileSync(new URL('../../packages/enceinte/dist/enceinte.css', import.meta.url), 'utf8');
  const { authoredClasses } = collectCssNames(cssText);
  await page.goto('/#reference');
  await expect(page.locator('#reference-query')).toBeEnabled();

  const result = await page.evaluate(async ({ classes, labSlugs }) => {
    const parser = new DOMParser();
    const ids = new Map<string, Set<string>>();
    for (const lab of labSlugs) {
      const html = await (await fetch(`labs/${lab}/`)).text();
      const doc = parser.parseFromString(html, 'text/html');
      ids.set(lab, new Set([...doc.querySelectorAll('[id]')].map((el) => el.id)));
    }
    const input = document.querySelector<HTMLInputElement>('#reference-query')!;
    const list = document.querySelector<HTMLElement>('#reference-list')!;
    const problems: string[] = [];
    for (const cls of classes) {
      input.value = '.' + cls;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      const href = list.querySelector('a')?.getAttribute('href') ?? '';
      const match = /^labs\/([a-z]+)\/#(.+)$/.exec(href);
      if (!match) {
        problems.push(`No search result link for ${cls}: "${href}"`);
        continue;
      }
      if (!ids.get(match[1]!)?.has(match[2]!)) {
        problems.push(`Search result for ${cls} points to missing anchor ${href}`);
      }
    }
    for (const excluded of ['data-enc-enhanced', '.enc-stage-slot']) {
      input.value = excluded;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      if (list.querySelectorAll('li').length !== 0) problems.push(`Search indexed non-authored term ${excluded}`);
    }
    return problems;
  }, { classes: authoredClasses, labSlugs: [...labs] });
  expect(result).toEqual([]);
});

test('all edge bleed modifiers apply their own sides and restore after destroy', async ({ page }) => {
  await page.goto('http://127.0.0.1:4175/composition.html');
  const margins = await page.evaluate(async () => {
    const entry = '/composition.ts';
    const { createReader } = await import(entry);
    const root = document.createElement('div');
    root.className = 'enc-reader';
    root.style.width = '900px';
    root.innerHTML = `<article class="enc-book" lang="en" style="--enc-page-margin: 20px 32px 24px 40px; --enc-page-bleed: 8px">
      <section class="enc-page" style="--enc-page-height: 900px">
        <div class="enc-panel" style="--enc-panel-height: 50px"></div>
        ${['bleed', 'bleed-inline', 'bleed-block', 'bleed-top', 'bleed-right', 'bleed-bottom', 'bleed-left']
          .map((name) => `<div class="enc-panel enc-panel--${name}" data-bleed-case="${name}" style="--enc-panel-height: 50px">Test</div>`).join('')}
      </section>
    </article>`;
    document.body.append(root);
    const read = () => Object.fromEntries([...root.querySelectorAll<HTMLElement>('[data-bleed-case]')].map((panel) => {
      const s = getComputedStyle(panel);
      return [panel.dataset.bleedCase!, [s.marginTop, s.marginRight, s.marginBottom, s.marginLeft].map((v) => Number.parseFloat(v))];
    }));
    const reader = createReader(root);
    const enhanced = read();
    const stages = [...root.querySelectorAll<HTMLElement>('.enc-stage-slot, .enc-spread-row')].length;
    reader.destroy();
    const afterDestroy = read();
    root.remove();
    return { enhanced, afterDestroy, stages, restyled: root.getAttribute('style') };
  });

  const expected: Record<string, number[]> = {
    bleed: [-28, -40, -32, -48],
    'bleed-inline': [0, -40, 0, -48],
    'bleed-block': [-28, 0, -32, 0],
    'bleed-top': [-28, 0, 0, 0],
    'bleed-right': [0, -40, 0, 0],
    'bleed-bottom': [0, 0, -32, 0],
    'bleed-left': [0, 0, 0, -48],
  };
  expect(margins.stages).toBeGreaterThan(0);
  for (const [key, values] of Object.entries(expected)) {
    for (const index of [0, 1, 2, 3]) {
      expect(margins.enhanced[key]![index]!).toBeCloseTo(values[index]!, 1);
    }
  }
  for (const values of Object.values(margins.afterDestroy)) {
    expect(values).toEqual([0, 0, 0, 0]);
  }
});

test('sr-only helper stays visually tiny while remaining in the document and transmission preserves line breaks', async ({ page }) => {
  await page.goto('http://127.0.0.1:4175/composition.html');
  const metrics = await page.evaluate(() => {
    const host = document.createElement('div');
    host.className = 'enc-book';
    host.innerHTML = `<p class="enc-sr-only" id="sr-probe">Screen reader note</p><pre class="enc-transmission" id="tx-probe">LINE ONE
  indented line</pre>`;
    document.body.append(host);
    const sr = host.querySelector<HTMLElement>('#sr-probe')!;
    const tx = host.querySelector<HTMLElement>('#tx-probe')!;
    const result = {
      srWidth: sr.offsetWidth, srHeight: sr.offsetHeight,
      srOverflow: getComputedStyle(sr).overflow, srPosition: getComputedStyle(sr).position,
      txWhiteSpace: getComputedStyle(tx).whiteSpace,
      txFont: getComputedStyle(tx).fontFamily,
      txText: tx.textContent,
    };
    host.remove();
    return result;
  });
  expect(metrics.srWidth).toBe(1);
  expect(metrics.srHeight).toBe(1);
  expect(metrics.srOverflow).toBe('hidden');
  expect(metrics.srPosition).toBe('absolute');
  expect(metrics.txWhiteSpace).toBe('pre-wrap');
  expect(metrics.txFont.toLowerCase()).toContain('ibm plex mono');
  expect(metrics.txText).toBe('LINE ONE\n  indented line');
});

test('documented CSS token and ReaderOptions defaults match package and rendered values', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('http://127.0.0.1:4175/copied.html');
  const cssDefaults = await page.evaluate(async () => {
    document.body.insertAdjacentHTML('beforeend', `<div class="enc-book" id="default-book" lang="en">
      <section class="enc-page" id="default-page"><div class="enc-panel" id="default-panel">
        <div class="enc-balloon" id="b-plain">Plain</div>
        <div class="enc-balloon-group" id="b-group"><p>Group</p></div>
        <p class="enc-caption" id="cap-plain">Caption</p>
      </div></section>
    </div>
    <section class="enc-prose" id="default-prose"><p>Standalone prose measure.</p></section>`);
    const probe = document.createElement('div');
    probe.style.cssText = 'position:absolute;visibility:hidden;height:0';
    const book = document.querySelector<HTMLElement>('#default-book')!;
    const pageEl = document.querySelector<HTMLElement>('#default-page')!;
    const proseEl = document.querySelector<HTMLElement>('#default-prose')!;
    proseEl.append(probe);
    probe.style.width = '65ch';
    const bookStyle = getComputedStyle(book);
    const balloon = getComputedStyle(document.querySelector('#b-plain')!);
    const group = getComputedStyle(document.querySelector('#b-group')!);
    const caption = getComputedStyle(document.querySelector('#cap-plain')!);
    const prose = getComputedStyle(document.querySelector('#default-prose')!);
    return {
      designWidth: bookStyle.getPropertyValue('--enc-design-width').trim(),
      gutter: bookStyle.getPropertyValue('--enc-gutter').trim(),
      pageMargin: bookStyle.getPropertyValue('--enc-page-margin').trim(),
      pageBleed: bookStyle.getPropertyValue('--enc-page-bleed').trim(),
      dialogue: bookStyle.getPropertyValue('--enc-dialogue-size').trim(),
      whisper: bookStyle.getPropertyValue('--enc-whisper-size').trim(),
      shout: bookStyle.getPropertyValue('--enc-shout-size').trim(),
      captionSize: bookStyle.getPropertyValue('--enc-caption-size').trim(),
      annotation: bookStyle.getPropertyValue('--enc-annotation-size').trim(),
      sfxSize: bookStyle.getPropertyValue('--enc-sfx-size').trim(),
      pageWidth: pageEl.offsetWidth,
      balloonX: balloon.getPropertyValue('--enc-balloon-x').trim(),
      balloonY: balloon.getPropertyValue('--enc-balloon-y').trim(),
      balloonPadBlock: balloon.getPropertyValue('--enc-balloon-padding-block').trim(),
      balloonPadInline: balloon.getPropertyValue('--enc-balloon-padding-inline').trim(),
      balloonFontSize: balloon.fontSize,
      groupX: group.getPropertyValue('--enc-balloon-x').trim(),
      groupY: group.getPropertyValue('--enc-balloon-y').trim(),
      bridgeWidth: group.getPropertyValue('--enc-balloon-bridge-width').trim(),
      capX: caption.getPropertyValue('--enc-caption-x').trim(),
      capInset: caption.getPropertyValue('--enc-caption-inset').trim(),
      capPadBlock: caption.getPropertyValue('--enc-caption-padding-block').trim(),
      capPadInline: caption.getPropertyValue('--enc-caption-padding-inline').trim(),
      proseFontSize: prose.fontSize,
      proseLineHeight: parseFloat(prose.lineHeight),
      proseMeasureOk: Math.abs((parseFloat(prose.maxWidth) - 48) - probe.getBoundingClientRect().width) < 0.5,
    };
  });
  expect(cssDefaults).toEqual({
    designWidth: '1000px', gutter: '12px', pageMargin: '0px', pageBleed: '0px',
    dialogue: '19px', whisper: '15px', shout: '24px', captionSize: '17px', annotation: '15px', sfxSize: '96px',
    pageWidth: 1000,
    balloonX: '0%', balloonY: '0%', balloonPadBlock: '15px', balloonPadInline: '20px', balloonFontSize: '19px',
    groupX: '40px', groupY: '40px', bridgeWidth: '24px',
    capX: '0%', capInset: '16px', capPadBlock: '8px', capPadInline: '14px',
    proseFontSize: '19px', proseLineHeight: expect.closeTo(31.35, 1), proseMeasureOk: true,
  });

  await page.goto('http://127.0.0.1:4175/reader-modes.html');
  await page.evaluate(async () => {
    const entry = '/reader-modes.ts';
    const { ltrReader, rtlReader } = await import(entry);
    ltrReader.destroy();
    rtlReader.destroy();
    document.body.innerHTML = '<div class="enc-reader" id="default-reader" tabindex="0" style="width:700px;height:400px;overflow:auto"><article class="enc-book">' +
      '<section class="enc-page" id="first-stage" style="--enc-page-height:700px">1</section>' +
      '<section class="enc-page" id="second-stage" style="--enc-page-height:700px">2</section></article></div>';
  });
  const initialDefaults = await page.evaluate(async () => {
    const entry = '/reader-modes.ts';
    const { createReader } = await import(entry);
    const root = document.querySelector<HTMLElement>('#default-reader')!;
    const reader = createReader(root);
    (window as unknown as { __dr: { setMode: (m: string) => void; next: () => boolean; destroy: () => void; position: { pageId: string | null } } }).__dr = reader;
    return { mode: reader.mode, zoom: reader.zoom, direction: reader.direction, motion: reader.motion, firstId: reader.position.pageId, dataMode: root.getAttribute('data-enc-mode'), dataZoom: root.getAttribute('data-enc-zoom') };
  });
  expect(initialDefaults).toEqual({ mode: 'continuous', zoom: 'fit-width', direction: 'ltr', motion: 'auto', firstId: 'first-stage', dataMode: 'continuous', dataZoom: 'fit-width' });
  await page.evaluate(() => (window as unknown as { __dr: { setMode: (m: string) => void } }).__dr.setMode('page'));
  await page.locator('#default-reader').focus();
  await page.keyboard.press('ArrowRight');
  const afterKey = await page.evaluate(() => ({
    pageId: (window as unknown as { __dr: { position: { pageId: string | null } } }).__dr.position.pageId,
    hash: location.hash,
  }));
  expect(afterKey).toEqual({ pageId: 'second-stage', hash: '' });
  await page.evaluate(() => (window as unknown as { __dr: { destroy: () => void } }).__dr.destroy());
});

test('new authoring helpers: enc-band--absolute, enc-panel--full, --enc-art-crop, inherited balloon defaults and ReaderPosition metadata', async ({ page }) => {
  await page.goto('http://127.0.0.1:4175/reader-modes.html');
  const result = await page.evaluate(async () => {
    const entry = '/reader-modes.ts';
    const { createReader, ltrReader, rtlReader } = await import(entry);
    ltrReader.destroy();
    rtlReader.destroy();

    const svg1000x1500 = 'data:image/svg+xml,' + encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1500"><rect width="1000" height="1500" fill="#334"/></svg>',
    );
    document.body.innerHTML = `<div class="enc-reader" id="helpers-reader" style="width: 1000px">
      <article class="enc-book" style="--enc-balloon-padding: 12px 16px; --enc-balloon-radius: 36px; --enc-balloon-tail-length: 48px">
        <section class="enc-page" id="p-cover" data-enc-type="cover" style="--enc-page-height: 600px">
          <div class="enc-panel enc-panel--full" id="full-panel" style="--enc-panel-border: 0px">
            <div class="enc-art-frame" style="--enc-art-width: 400px; --enc-art-height: 300px">
              <img class="enc-art enc-art--layer" id="cropped-art" src="${svg1000x1500}" alt="" style="--enc-art-crop: 0% 20% 100% 60%">
            </div>
          </div>
          <div class="enc-band enc-band--absolute" id="abs-band" style="--enc-band-x: 40px; --enc-band-y: 80px; --enc-band-width: 500px; --enc-band-height: 200px; --enc-band-z: 5">
            <div class="enc-panel" style="--enc-panel-height: 100%">
              <div class="enc-balloon" id="inherited-balloon" data-enc-tail="bottom">Inherited</div>
            </div>
          </div>
        </section>
        <section class="enc-page" id="p-1" data-enc-number="1" style="--enc-page-height: 600px"><div class="enc-panel" style="--enc-panel-height: 200px"></div></section>
        <section class="enc-page" id="p-2" data-enc-number="2" style="--enc-page-height: 600px"><div class="enc-panel" style="--enc-panel-height: 200px"></div></section>
        <section class="enc-prose" id="p-notes" data-enc-number="Notes"><p>Prose stop.</p></section>
      </article>
    </div>`;

    const img = document.querySelector<HTMLImageElement>('#cropped-art')!;
    await new Promise<void>((resolve) => {
      if (img.complete && img.naturalWidth > 0) resolve();
      else img.addEventListener('load', () => resolve(), { once: true });
    });

    const root = document.querySelector<HTMLElement>('#helpers-reader')!;
    const reader = createReader(root);

    const fullPanel = getComputedStyle(document.querySelector('#full-panel')!);
    const absBand = getComputedStyle(document.querySelector('#abs-band')!);
    const balloon = getComputedStyle(document.querySelector('#inherited-balloon')!);
    const art = getComputedStyle(img);
    const fullPanelSnap = { pos: fullPanel.position, width: fullPanel.width, height: fullPanel.height };
    const absBandSnap = { pos: absBand.position, left: absBand.left, top: absBand.top, z: absBand.zIndex };
    const balloonSnap = {
      padding: balloon.padding,
      radius: balloon.getPropertyValue('--enc-balloon-radius').trim(),
      tailLength: balloon.getPropertyValue('--enc-balloon-tail-length').trim(),
    };
    const artSnap = {
      width: Math.round(parseFloat(art.width)),
      height: Math.round(parseFloat(art.height)),
      left: Math.round(parseFloat(art.left)),
      top: Math.round(parseFloat(art.top)),
    };

    const contPos = {
      isPaged: reader.position.isPaged,
      visibleNumbers: [...reader.position.visibleNumbers],
      visibleStageIndices: [...reader.position.visibleStageIndices],
    };

    reader.setMode('spread');
    reader.next();
    const spreadPos = {
      isPaged: reader.position.isPaged,
      visibleNumbers: [...reader.position.visibleNumbers],
      visibleStageIndices: [...reader.position.visibleStageIndices],
    };

    reader.next();
    const prosePos = {
      isPaged: reader.position.isPaged,
      visibleNumbers: [...reader.position.visibleNumbers],
      visibleStageIndices: [...reader.position.visibleStageIndices],
    };

    reader.destroy();
    const clearedCrop = img.style.getPropertyValue('--_enc-art-crop-w');

    return {
      fullPanel: fullPanelSnap,
      absBand: absBandSnap,
      balloon: balloonSnap,
      art: artSnap,
      contPos,
      spreadPos,
      prosePos,
      clearedCrop,
    };
  });

  expect(result).toEqual({
    fullPanel: { pos: 'absolute', width: '1000px', height: '600px' },
    absBand: { pos: 'absolute', left: '40px', top: '80px', z: '5' },
    balloon: { padding: '12px 16px', radius: '36px', tailLength: '48px' },
    art: { width: 500, height: 750, left: -50, top: -150 },
    contPos: { isPaged: false, visibleNumbers: [null], visibleStageIndices: [0] },
    spreadPos: { isPaged: true, visibleNumbers: ['1', '2'], visibleStageIndices: [1, 2] },
    prosePos: { isPaged: true, visibleNumbers: ['Notes'], visibleStageIndices: [] },
    clearedCrop: '',
  });
});

test('angle tails, data-enc-owner unqualified targets and .enc-balloon-group.enc-balloon--breakout', async ({ page }) => {
  await page.goto('http://127.0.0.1:4175/reader-modes.html');
  const result = await page.evaluate(async () => {
    const entry = '/reader-modes.ts';
    const { createReader, ltrReader, rtlReader } = await import(entry);
    ltrReader.destroy();
    rtlReader.destroy();

    document.body.innerHTML = `<div class="enc-reader" id="tail-rel-reader" style="width: 1000px">
      <article class="enc-book">
        <section class="enc-page" style="--enc-page-height: 700px">
          <div class="enc-panel enc-panel--absolute" id="owner-panel" style="--enc-panel-x: 400px; --enc-panel-y: 300px; --enc-panel-width: 500px; --enc-panel-height: 300px">
            <div class="enc-balloon" id="angle-balloon" data-enc-tail="155deg" style="--enc-balloon-x: 40px; --enc-balloon-y: 30px">Angle stem</div>
          </div>
          <p class="enc-balloon" id="owner-implicit" data-enc-owner="owner-panel" data-enc-tail="60,40" style="--enc-balloon-x: 440px; --enc-balloon-y: 320px; --enc-balloon-tail-length: 30px">Implicit owner</p>
          <p class="enc-balloon" id="owner-explicit" data-enc-owner="owner-panel" data-enc-tail="owner-panel:60,40" style="--enc-balloon-x: 440px; --enc-balloon-y: 320px; --enc-balloon-tail-length: 30px">Implicit owner</p>
          <div class="enc-panel enc-panel--absolute enc-panel--shaped" id="clipped-panel" style="--enc-panel-x: 40px; --enc-panel-y: 40px; --enc-panel-width: 300px; --enc-panel-height: 220px; --enc-panel-shape: polygon(0% 0%, 100% 0%, 100% 85%, 0% 100%)">
            <div class="enc-balloon-group enc-balloon--breakout" id="breakout-group" data-enc-tail="bottom-right" style="--enc-balloon-x: 20px; --enc-balloon-y: 20px">
              <p>First beat.</p>
              <p>Second beat.</p>
            </div>
          </div>
        </section>
      </article>
    </div>`;

    const root = document.querySelector<HTMLElement>('#tail-rel-reader')!;
    const reader = createReader(root);

    const angleTails = document.querySelector('#angle-balloon svg')?.getAttribute('data-enc-tails');
    const implicitPath = document.querySelector('#owner-implicit svg path')?.getAttribute('d');
    const explicitPath = document.querySelector('#owner-explicit svg path')?.getAttribute('d');
    const group = document.querySelector<HTMLElement>('#breakout-group')!;
    const clippedPanel = document.querySelector<HTMLElement>('#clipped-panel')!;
    const groupHoisted = group.parentElement !== clippedPanel;
    const groupCompound = group.querySelector('svg')?.getAttribute('data-enc-compound');
    const groupTails = group.querySelector('svg')?.getAttribute('data-enc-tails');

    reader.destroy();
    return {
      angleTails,
      pathsMatch: Boolean(implicitPath && implicitPath === explicitPath),
      groupHoisted,
      groupCompound,
      groupTails,
      groupRestored: group.parentElement === clippedPanel,
      leftoverGenerated: root.querySelectorAll('[data-enc-generated], .enc-stage-slot').length,
    };
  });

  expect(result).toEqual({
    angleTails: '1',
    pathsMatch: true,
    groupHoisted: true,
    groupCompound: '2',
    groupTails: '1',
    groupRestored: true,
    leftoverGenerated: 0,
  });
});
