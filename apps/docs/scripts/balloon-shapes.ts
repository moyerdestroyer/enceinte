import type { Reader } from 'enceinte';

/** Documentation controls only; geometry comes from the installed package. */
export function initializeBalloonShapeStudies(readers: Map<HTMLElement, Reader>): () => void {
  const listeners = new AbortController();
  const cancellations: (() => void)[] = [];
  document.querySelectorAll<HTMLElement>('[data-shape-study]').forEach((study) => {
    const form = study.querySelector<HTMLFormElement>('[data-shape-controls]');
    const roots = [...study.querySelectorAll<HTMLElement>('[data-shape-reader]')];
    const balloons = [...study.querySelectorAll<HTMLElement>('[data-shape-balloon]')];
    const output = study.querySelector<HTMLOutputElement>('[data-shape-output]');
    if (!form || !output || !roots.length) return;
    const field = (name: string) => form.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
    const { signal } = listeners;
    let resetFrame = 0;
    let disposed = false;
    const update = () => {
      if (disposed) return;
      for (const name of ['size', 'width', 'radius']) study.style.setProperty(`--shape-study-${name}`, `${field(name).value}px`);
      for (const balloon of balloons) {
        for (const voice of ['whisper', 'shout', 'electronic']) balloon.classList.toggle(`enc-balloon--${voice}`, field('voice').value === voice);
        balloon.querySelector('[data-shape-copy]')!.textContent = field('copy').value;
      }
      roots.forEach((root) => readers.get(root)?.refresh());
      output.value = `${field('size').value}px type · ${field('width').value}px bubbles · SVG geometry; shape and voice are independent.`;
    };
    form.querySelector('fieldset')!.disabled = false;
    form.addEventListener('input', update, { signal });
    form.addEventListener('change', update, { signal });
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
