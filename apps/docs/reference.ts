import { readFileSync } from 'node:fs';

const generatedClasses = new Set([
  'enc-stage-slot', 'enc-spread-row', 'enc-panel-frame', 'enc-panel-halo',
  'enc-zoom-callout', 'enc-zoom-cone', 'enc-zoom-line', 'enc-zoom-target',
  'enc-balloon-shape', 'enc-balloon-rail', 'enc-sfx-svg',
]);

const runtimeAttributes = new Set([
  'data-enc-enhanced', 'data-enc-generated', 'data-enc-hidden', 'data-enc-outlined',
  'data-enc-contoured', 'data-enc-tails', 'data-enc-compound', 'data-enc-cuts-active',
  'data-enc-spread-side', 'data-enc-shape', 'data-enc-effect-state',
  'data-enc-effect-paused', 'data-enc-parallax-active',
]);

function decodeEntities(value: string): string {
  return value
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&amp;', '&');
}

// Index authored markup, disclosed snippets and inline class references by their enclosing section.
export function labTerms() {
  const terms = new Map<string, string>([
    ['.enc-reader', 'reader/#modes'],
    ['.enc-theme-noir', 'theme/#main'],
    ['.enc-surface-night', 'theme/#main'],
    ['data-enc-effect', 'motion/#effects'],
    ['--enc-effect-delay', 'motion/#effects'],
    ['.enc-fit-stretch', 'layout/#artwork-workbench'],
    ['.enc-fit-none', 'layout/#artwork-workbench'],
    ['.enc-panel--align-left', 'layout/#candidate-names'],
    ['.enc-panel--align-center', 'layout/#candidate-names'],
    ['.enc-panel--align-right', 'layout/#candidate-names'],
    ['.enc-layout--columns-75-25', 'layout/#rows'],
    ['.enc-layout--rows-75-25', 'layout/#rows'],
    ['.enc-layout--cuts-row', 'layout/#cuts'],
    ['.enc-layout--cuts-column', 'layout/#cuts'],
    ['.enc-art--breakout', 'layout/#geometry-study'],
    ['.enc-art--flow', 'layout/#candidate-names'],
    ['.enc-art--fill', 'layout/#artwork'],
    ['.enc-panel--bleed', 'layout/#band-settings'],
    ['.enc-panel--bleed-inline', 'layout/#band-settings'],
    ['.enc-panel--bleed-block', 'layout/#band-settings'],
    ['.enc-panel--bleed-top', 'layout/#band-settings'],
    ['.enc-panel--bleed-right', 'layout/#band-settings'],
    ['.enc-panel--bleed-bottom', 'layout/#band-settings'],
  ]);
  for (const preset of ['rain', 'snow', 'motes', 'sunbeams', 'mist', 'vignette', 'halftone', 'lightning', 'speed-lines', 'focus-lines']) {
    terms.set(`.enc-effect--${preset}`, 'motion/#effects');
  }

  const addClass = (name: string, destination: string) => {
    if (!name.startsWith('enc-') || generatedClasses.has(name) || terms.has('.' + name)) return;
    terms.set('.' + name, destination);
  };

  for (const lab of ['layout', 'lettering', 'editorial', 'motion', 'theme', 'reader']) {
    const html = readFileSync(new URL('./labs/' + lab + '/index.html', import.meta.url), 'utf8');
    let anchor = '#main';
    const parts = html.split(/(<pre><code>[\s\S]*?<\/code><\/pre>)/g);
    for (const part of parts) {
      const isSnippet = part.startsWith('<pre><code>') && part.endsWith('</code></pre>');
      const text = isSnippet ? decodeEntities(part.slice(11, -13)) : part;
      if (!isSnippet) {
        for (const match of text.matchAll(/<(?:h[23]|section)\b(?=[^>]*\bid="([^"]+)")/g)) {
          anchor = '#' + match[1];
        }
        for (const match of text.matchAll(/<code>(?:\.(enc-[\w-]+)|(data-enc-[\w-]+))<\/code>/g)) {
          if (match[1]) addClass(match[1], lab + '/' + anchor);
          if (match[2] && !terms.has(match[2])) terms.set(match[2], lab + '/' + anchor);
        }
      }
      for (const match of text.matchAll(/\bclass="([^"]+)"|\b(data-enc-[\w-]+)\s*=|(--enc-[\w-]+)\s*:/g)) {
        if (match[1]) {
          for (const name of match[1].split(/\s+/)) addClass(name, lab + '/' + anchor);
        }
        const propertyOrAttr = match[2] ?? match[3];
        if (propertyOrAttr && !runtimeAttributes.has(propertyOrAttr) && !terms.has(propertyOrAttr)) {
          terms.set(propertyOrAttr, lab + '/' + anchor);
        }
      }
    }
  }
  return Object.fromEntries([...terms].sort(([a], [b]) => a.localeCompare(b)));
}
