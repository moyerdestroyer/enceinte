import { createReader } from 'enceinte';
import { getLetteringBounds, measureLettering } from 'enceinte/lettering';
import type { LetteringMeasurement } from 'enceinte/lettering';
import type { Reader } from 'enceinte';
import '../styles/lettering-fitting.scss';

const shortCopy = 'Room for every story.';
const longCopy = 'Room for every story. A frame to hold a world. A door to let it live.';
const reasons: Record<string, string> = {
  'mixed-typography': 'Mixed typography uses native measurement; no width estimate.',
  'prediction-mismatch': 'Prediction differs from the rendered HTML; native measurement is retained.',
  'font-unavailable': 'A requested font did not load; native fallback measurement is retained.',
  'native-overflow': 'Glyphs extend beyond their CSS text box; native bounds are retained and width estimates are disabled.',
  'scrolling-text-box': 'Long copy stays keyboard-scrollable at the chosen size; native measurements are retained.',
};

/** App controls own authored changes. The package only measures and recommends. */
export function initializeLetteringFitting(readers: Map<HTMLElement, Reader>): () => void {
  const listeners = new AbortController();
  const cleanups: (() => void)[] = [];
  document.querySelectorAll<HTMLElement>('[data-fitting-study]').forEach((study) => {
    const form = study.querySelector<HTMLFormElement>('[data-fitting-controls]')!;
    const root = study.querySelector<HTMLElement>('[data-fitting-reader]')!;
    const book = study.querySelector<HTMLElement>('[data-fitting-book]')!;
    const balloon = study.querySelector<HTMLElement>('[data-fitting-balloon]')!;
    const copy = study.querySelector<HTMLElement>('[data-fitting-copy]')!;
    const guide = study.querySelector<HTMLElement>('[data-fitting-guide]')!;
    const status = study.querySelector<HTMLOutputElement>('[data-fitting-status]')!;
    const suggested = study.querySelector<HTMLOutputElement>('[data-fitting-suggestion]')!;
    const apply = study.querySelector<HTMLButtonElement>('[data-fitting-apply]')!;
    if (!form || !root || !book || !balloon || !copy || !guide || !status || !suggested || !apply) return;
    if (!readers.has(root)) readers.set(root, createReader(root));
    const field = (name: string) => form.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
    const textAt = (name: string, text: string) => { study.querySelector(`[data-fitting-${name}]`)!.textContent = text; };
    const { signal } = listeners;
    let measurement: AbortController | null = null;
    let result: LetteringMeasurement | null = null;
    let frame = 0;
    let resetFrame = 0;
    let disposed = false;
    let emphasis = false;
    let sourceKey = '';
    const update = () => {
      frame = 0;
      if (disposed) return;
      measurement?.abort(); measurement = new AbortController();
      const active = measurement;
      apply.disabled = true; result = null;
      study.dataset.fittingState = 'measuring';
      for (const name of ['width', 'height', 'size', 'spacing']) book.style.setProperty(`--fitting-${name}`, `${field(name).value}px`);
      book.style.setProperty('--fitting-leading', field('leading').value);
      book.style.setProperty('--fitting-font', `'${field('font').value}'`);
      for (const shape of ['oval', 'rounded-rectangle', 'capsule', 'cloud', 'burst', 'angular']) balloon.classList.toggle(`enc-balloon--shape-${shape}`, field('shape').value === shape);
      for (const voice of ['whisper', 'shout']) balloon.classList.toggle(`enc-balloon--${voice}`, field('voice').value === voice);
      const nextKey = `${emphasis}:${field('copy').value}`;
      if (sourceKey !== nextKey) {
        const text = field('copy').value;
        const index = emphasis ? text.indexOf('every') : -1;
        if (index >= 0) {
          const em = document.createElement('em'); em.textContent = 'every';
          copy.replaceChildren(document.createTextNode(text.slice(0, index)), em, document.createTextNode(text.slice(index + 5)));
        } else copy.textContent = text;
        sourceKey = nextKey;
      }
      const bounds = getLetteringBounds(balloon)!;
      copy.style.setProperty('--enc-balloon-text-width', `${Math.floor(bounds.safe.width * 4) / 4}px`);
      // Measure the unconstrained text first: a scrolling text box is a
      // native-only diagnostic in the package, so clipping before measuring
      // would withhold the width suggestion that could resolve the overflow.
      // Extreme authored combinations still get a keyboard-scrollable region
      // for display once measurement settles, so the first words never sit in
      // unreachable negative overflow above the reader's scroll origin.
      copy.style.maxHeight = 'none'; copy.style.overflow = 'visible';
      const maximum = Math.max(0, bounds.height - bounds.borderTop * 2);
      const scrolling = copy.scrollHeight > maximum;
      const applyScrollRegion = () => {
        if (!scrolling) { copy.removeAttribute('tabindex'); copy.removeAttribute('role'); copy.removeAttribute('aria-label'); return; }
        copy.style.maxHeight = `${maximum}px`; copy.style.overflow = 'auto';
        copy.tabIndex = 0; copy.setAttribute('role', 'region');
        copy.setAttribute('aria-label', 'Lettering at the chosen size; scroll to read all text');
      };
      Object.assign(guide.style, { left: `${bounds.safe.x - bounds.borderLeft}px`, top: `${bounds.safe.y - bounds.borderTop}px`, width: `${bounds.safe.width}px`, height: `${bounds.safe.height}px` });
      guide.hidden = !(field('guide') as HTMLInputElement).checked;
      readers.get(root)?.refresh();
      status.value = 'Measuring the rendered lettering…';
      suggested.value = 'Checking width estimates…';
      void measureLettering(balloon, { minWidth: 280, maxWidth: 880, signal: active.signal }).then((next) => {
        if (disposed || active.signal.aborted) return;
        applyScrollRegion();
        result = next;
        study.dataset.fittingState = next.status;
        study.dataset.fittingBackend = next.backend;
        status.value = `${next.status === 'fits' ? 'Text block fits the conservative region.' : 'Text block exceeds the conservative region.'} ${field('size').value}px type is unchanged. ${next.backend === 'pretext' ? 'Pretext agrees with the current HTML.' : reasons[next.reason ?? ''] ?? 'This CSS setup uses native measurement; no width estimate.'}`;
        suggested.value = next.suggestion ? `${next.suggestion.width}px wide at the same height and type size.` : next.reason === 'empty-text' ? 'No width is needed for empty text.' : next.backend === 'pretext' ? 'No width in this range fits at the current height.' : 'No width suggestion for this text setup.';
        apply.disabled = !next.suggestion || Math.abs(next.suggestion.width - next.bounds.width) < 0.5;
        textAt('engine', next.backend === 'pretext' ? 'Pretext 1.0.0; current-width verification passed.' : `Native DOM (${next.reason}).`);
        textAt('native', `${next.rendered.height.toFixed(2)} design px${next.rendered.overflow ? `; painted extent ${next.rendered.paintHeight.toFixed(2)}px` : ''}`);
        textAt('predicted', next.predicted ? `${next.predicted.height.toFixed(2)} design px · ${next.predicted.lineCount} lines` : 'Not predicted for this setup.');
        textAt('region', `${next.bounds.safe.width.toFixed(2)} × ${next.bounds.safe.height.toFixed(2)} design px`);
      }).catch((error: unknown) => {
        if (disposed || active.signal.aborted) return;
        applyScrollRegion();
        study.dataset.fittingState = 'unavailable';
        status.value = `Measurement unavailable: ${error instanceof Error ? error.message : 'check the authored text box.'}`;
        suggested.value = 'Text remains visible; no width was changed.';
      });
    };
    const schedule = () => {
      if (disposed) return;
      measurement?.abort(); apply.disabled = true;
      if (!frame) frame = window.requestAnimationFrame(update);
    };
    form.querySelector('fieldset')!.disabled = false;
    form.addEventListener('input', schedule, { signal });
    form.addEventListener('change', schedule, { signal });
    form.addEventListener('submit', (event) => event.preventDefault(), { signal });
    form.addEventListener('reset', () => { emphasis = false; window.cancelAnimationFrame(resetFrame); resetFrame = window.requestAnimationFrame(() => { resetFrame = 0; update(); }); }, { signal });
    form.querySelectorAll<HTMLButtonElement>('[data-fitting-sample]').forEach((button) => {
      button.addEventListener('click', () => {
        const kind = button.dataset.fittingSample;
        emphasis = kind === 'emphasis';
        field('copy').value = kind === 'long' ? longCopy : kind === 'breaks' ? 'Room for\nevery story.\nA frame.\nA door.\nA world.' : shortCopy;
        field('width').value = kind === 'long' ? '420' : '600';
        update();
      }, { signal });
    });
    apply.addEventListener('click', () => { if (result?.suggestion) { field('width').value = String(result.suggestion.width); update(); } }, { signal });
    document.fonts.addEventListener('loadingdone', schedule, { signal });
    update();
    cleanups.push(() => { disposed = true; measurement?.abort(); window.cancelAnimationFrame(frame); window.cancelAnimationFrame(resetFrame); });
  });
  return () => { listeners.abort(); cleanups.forEach((cleanup) => cleanup()); };
}
