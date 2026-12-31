import { URL } from 'node:url';
import os from 'node:os';
import process from 'node:process';
import { chromium } from '@playwright/test';
import { resolve } from 'node:path';

const trials = Number.parseInt(process.env.BENCHMARK_TRIALS ?? '3', 10) || 3;
const browser = await chromium.launch();
try {
  const environment = {
    chromium: browser.version(),
    node: process.version,
    os: `${process.platform} ${os.release()} (${process.arch})`,
    cpu: os.cpus()[0]?.model ?? 'unknown',
    logicalCores: os.cpus().length,
    memoryGiB: Number((os.totalmem() / 2 ** 30).toFixed(1)),
  };
  const page = await browser.newPage();
  await page.route('http://bench.local/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/') return route.fulfill({ contentType: 'text/html', body:
      '<!doctype html><link rel="stylesheet" href="/enceinte.css"><main class="enc-reader"><article class="enc-book"></article></main>' });
    return route.fulfill({ path: resolve('packages/enceinte/dist', '.' + path) });
  });

  const scenarios = [{ pages: 100, auto: false }, { pages: 100, auto: true }, { pages: 500, auto: false }, { pages: 500, auto: true }];
  const results = [];
  for (const scenario of scenarios) {
    const runs = [];
    for (let trial = 0; trial < trials; trial++) {
      await page.goto('http://bench.local/');
      const timings = await page.evaluate(async ({ pages, auto }) => {
        const { document, performance, requestAnimationFrame } = globalThis;
        const { createReader } = await import('/enceinte.js');
        const root = document.querySelector('main');
        const book = root.firstElementChild;
        const dialogue = auto
          ? '<div class="enc-balloon">The lights are <em>still</em> on upstairs.</div>'
          : '<div class="enc-balloon" style="--enc-balloon-width:240px">Hello there.</div>';
        const panel = '<div class="enc-panel" style="--enc-panel-height:300px">' + dialogue + '</div>';
        const stage = '<section class="enc-page">' + panel.repeat(5) + '</section>';
        book.innerHTML = (stage.repeat(10) + '<section class="enc-prose" id="interlude-' + pages + '"><p>Interlude.</p></section>').repeat(pages / 10);
        await document.fonts.ready;
        const initialHtml = book.innerHTML;
        const frame = () => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
        const start = performance.now();
        const reader = createReader(root);
        const init = performance.now();
        await frame();
        const resize = performance.now();
        for (const width of [600, 400, 1000]) {
          root.style.width = width + 'px';
          reader.refresh();
          await frame();
        }
        const modes = performance.now();
        for (const mode of ['page', 'spread', 'continuous']) reader.setMode(mode);
        const zoom = performance.now();
        for (const factor of [0.5, 1, 'fit-width']) reader.setZoom(factor);
        const teardown = performance.now();
        reader.destroy();
        const rootAttrsClean = !root.hasAttribute('data-enc-enhanced') && !root.hasAttribute('data-enc-mode')
          && !root.hasAttribute('data-enc-zoom') && !root.hasAttribute('data-enc-direction') && root.getAttribute('tabindex') === null;
        if (book.querySelector('[data-enc-generated]') || !rootAttrsClean || book.innerHTML !== initialHtml) {
          throw new Error(`Leaked generated DOM or dirty markup after teardown (${pages}/${auto})`);
        }
        return { pages, auto, balloons: pages * 5, init: init - start, refreshes: modes - resize,
          modes: zoom - modes, zooms: teardown - zoom, teardown: performance.now() - teardown };
      }, scenario);
      runs.push(timings);
    }
    const keys = ['init', 'refreshes', 'modes', 'zooms', 'teardown'];
    const median = (values) => {
      const sorted = [...values].sort((a, b) => a - b);
      return Math.round(sorted[Math.floor(sorted.length / 2)] * 10) / 10;
    };
    const range = (values) => `${Math.min(...values).toFixed(0)}–${Math.max(...values).toFixed(0)}`;
    const summary = { pages: scenario.pages, auto: scenario.auto, balloons: scenario.pages * 5, mediansMs: {}, rangesMs: {} };
    for (const key of keys) {
      summary.mediansMs[key] = median(runs.map((r) => r[key]));
      summary.rangesMs[key] = range(runs.map((r) => r[key]));
    }
    results.push(summary);
    console.log(`Chromium ${environment.chromium} ${scenario.pages} stages (${scenario.pages * 5} balloons, auto=${scenario.auto}) median of ${trials} ms:`,
      summary.mediansMs, 'ranges:', summary.rangesMs);
  }
  console.log('Benchmark environment and results JSON:', JSON.stringify({ environment, trials, results }));
} finally {
  await browser.close();
}
