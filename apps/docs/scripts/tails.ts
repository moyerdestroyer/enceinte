import type { Reader } from 'enceinte';

const shapes = ['oval', 'rounded-rectangle', 'capsule', 'cloud', 'burst', 'angular'] as const;
const voices = ['whisper', 'thought', 'shout', 'electronic'] as const;

/** Documentation workbench controls only; tail geometry comes from the package. */
export function initializeTailStudies(readers: Map<HTMLElement, Reader>): () => void {
  const listeners = new AbortController();
  const cancellations: (() => void)[] = [];
  document.querySelectorAll<HTMLElement>('[data-tail-study]').forEach((study) => {
    const form = study.querySelector<HTMLFormElement>('[data-tail-controls]');
    const root = study.querySelector<HTMLElement>('[data-tail-reader]');
    const balloon = study.querySelector<HTMLElement>('[data-tail-balloon]');
    const marker = study.querySelector<HTMLElement>('[data-tail-marker]');
    const output = study.querySelector<HTMLOutputElement>('[data-tail-output]');
    if (!form || !root || !balloon || !marker || !output) return;

    const field = (name: string) => form.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement;
    const { signal } = listeners;
    let resetFrame = 0;
    let disposed = false;

    const update = () => {
      if (disposed) return;
      const shape = field('shape').value;
      const voice = field('voice').value;
      const tailStyle = field('tailStyle').value;
      const targetX = field('targetX').value;
      const targetY = field('targetY').value;
      const tailWidth = field('tailWidth').value;
      const tailCurve = (Number(field('tailCurve').value) / 100).toFixed(2);
      const padBlock = field('padBlock').value;
      const padInline = field('padInline').value;
      const translucent = (field('translucent') as HTMLInputElement).checked;

      for (const name of shapes) balloon.classList.toggle(`enc-balloon--shape-${name}`, name === shape);
      for (const name of voices) balloon.classList.toggle(`enc-balloon--${name}`, name === voice);
      balloon.dataset.encTail = `${targetX},${targetY}`;
      marker.dataset.encRef = `tail-workbench-panel:${targetX},${targetY}`;
      balloon.style.setProperty('--enc-balloon-tail-style', tailStyle);
      balloon.style.setProperty('--enc-balloon-tail-width', `${tailWidth}px`);
      balloon.style.setProperty('--enc-balloon-tail-curve', tailCurve);
      balloon.style.setProperty('--enc-balloon-padding-block', `${padBlock}px`);
      balloon.style.setProperty('--enc-balloon-padding-inline', `${padInline}px`);
      if (translucent) balloon.setAttribute('data-tail-translucent', '');
      else balloon.removeAttribute('data-tail-translucent');

      const effectiveStyle = tailStyle === 'auto'
        ? (voice === 'thought' ? 'thought' : 'straight')
        : tailStyle;
      const curveInput = field('tailCurve') as HTMLInputElement;
      curveInput.disabled = effectiveStyle === 'straight';

      readers.get(root)?.refresh();
      const styleLabel = tailStyle === 'auto' ? `auto (${effectiveStyle})` : tailStyle;
      const curveNote = effectiveStyle === 'straight' ? '' : ` · ${tailCurve} curve`;
      output.value = `Target ${targetX},${targetY} · ${styleLabel} tail · ${tailWidth}px base${curveNote} · padding ${padBlock}px ${padInline}px${translucent ? ' · translucent fill' : ''}.`;
    };

    form.querySelector('fieldset')!.disabled = false;
    field('preset').addEventListener('change', () => {
      const [x, y] = field('preset').value.split(',');
      if (x && y) {
        field('targetX').value = x;
        field('targetY').value = y;
      }
      update();
    }, { signal });
    form.addEventListener('input', update, { signal });
    form.addEventListener('change', (event) => {
      if (event.target !== field('preset')) update();
    }, { signal });
    form.addEventListener('submit', (event) => event.preventDefault(), { signal });
    form.addEventListener('reset', () => {
      window.cancelAnimationFrame(resetFrame);
      resetFrame = window.requestAnimationFrame(() => { resetFrame = 0; update(); });
    }, { signal });
    update();
    cancellations.push(() => { disposed = true; window.cancelAnimationFrame(resetFrame); });
  });
  return () => { listeners.abort(); cancellations.forEach((cancel) => cancel()); };
}
