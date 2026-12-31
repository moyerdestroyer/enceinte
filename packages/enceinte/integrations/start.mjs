#!/usr/bin/env node
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { URL, fileURLToPath } from 'node:url';
import { join } from 'node:path';

const directory = process.argv[2];
if (!directory || process.argv.length !== 3 || directory.startsWith('-')) {
  console.error('Usage: enceinte-start my-comic (choose a new directory)');
  process.exit(1);
}
if (existsSync(directory)) {
  console.error(`Directory "${directory}" already exists; choose a new directory.`);
  process.exit(1);
}
// An existing project is never overwritten. The generated site needs no build step.
mkdirSync(directory, { recursive: true });
cpSync(fileURLToPath(new URL('../dist/', import.meta.url)), join(directory, 'enceinte'), { recursive: true });
cpSync(fileURLToPath(new URL('../LICENSE', import.meta.url)), join(directory, 'enceinte/LICENSE'));
writeFileSync(join(directory, 'index.html'), `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>First light</title>
  <link rel="stylesheet" href="./enceinte/enceinte.css">
  <style>
    body { margin: 0 auto; max-width: 1000px; background: #111110; }
    nav:not([hidden]) {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 16px;
      padding: 12px 16px;
      color: ivory;
      font: 1rem system-ui, sans-serif;
      font-variant-numeric: tabular-nums;
    }
    nav button { min-height: 44px; padding: 10px 16px; font: inherit; }
    .dawn { background: radial-gradient(circle at 72% 56%, #fff0bf 0 12%, transparent 12.2%), linear-gradient(#283754, #ed8657); }
  </style>
</head>
<body>
  <p id="serve-hint" style="margin:0;padding:12px 16px;color:ivory;font:0.9rem system-ui,sans-serif;text-align:center">Serve this folder over HTTP (for example <code>python3 -m http.server</code>) to enable the reader.</p>
  <nav aria-label="Page controls" hidden>
    <button id="previous" aria-controls="reader">Previous</button>
    <output aria-live="polite"></output>
    <button id="next" aria-controls="reader">Next</button>
  </nav>
  <main id="reader" class="enc-reader" tabindex="0" aria-label="First light">
    <article class="enc-book">
      <section id="dawn" class="enc-page" aria-label="Sunrise">
        <div class="enc-panel dawn" style="--enc-panel-height: 600px">
          <div class="enc-balloon" style="--enc-balloon-x: 8%; --enc-balloon-y: 12%; --enc-balloon-width: 36%">We made it.</div>
        </div>
      </section>
      <section id="after" class="enc-prose"><h1>First light</h1><p>The sun cleared the horizon.</p></section>
    </article>
  </main>
  <script type="module">
    import { createReader } from './enceinte/enceinte.js';
    const root = document.querySelector('#reader');
    const reader = createReader(root, { mode: 'page', hash: true });
    const previous = document.querySelector('#previous');
    const next = document.querySelector('#next');
    function update() {
      const { stopIndex, stopCount, canNext, canPrevious } = reader.position;
      document.querySelector('output').textContent = (stopIndex + 1) + ' / ' + stopCount;
      if ((previous.matches(':focus') && !canPrevious) || (next.matches(':focus') && !canNext)) root.focus({ preventScroll: true });
      previous.disabled = !canPrevious;
      next.disabled = !canNext;
    }
    next.onclick = () => reader.next();
    previous.onclick = () => reader.previous();
    root.addEventListener('enc:position-change', update);
    document.querySelector('#serve-hint')?.remove();
    document.querySelector('nav').hidden = false;
    update();
  </script>
</body>
</html>
`);
console.log('Serve ' + directory + ' over HTTP and edit index.html to begin.');
