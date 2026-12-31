import type { Reader } from 'enceinte';

const voices = ['whisper', 'thought'] as const;

/** Documentation controls only; compound geometry comes from the package. */
export function initializeCompoundStudies(readers: Map<HTMLElement, Reader>): () => void {
  const listeners = new AbortController();
  const cancellations: (() => void)[] = [];
  document.querySelectorAll<HTMLElement>('[data-compound-study]').forEach((study) => {
    const form = study.querySelector<HTMLFormElement>('[data-compound-controls]');
    const root = study.querySelector<HTMLElement>('[data-compound-reader]');
    const first = study.querySelector<HTMLElement>('[data-compound-a]');
    const second = study.querySelector<HTMLElement>('[data-compound-b]');
    const output = study.querySelector<HTMLOutputElement>('[data-compound-output]');
    if (!form || !root || !first || !second || !output) return;

    const field = (name: string) => form.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement;
    const { signal } = listeners;
    let resetFrame = 0;
    let disposed = false;

    const update = () => {
      if (disposed) return;
      const gap = Number(field('gap').value);
      const bridgeWidth = field('bridgeWidth').value;
      const voice = field('voice').value;
      const translucent = (field('translucent') as HTMLInputElement).checked;

      // Move second balloon diagonally from overlapping (-28) to bridged (+90).
      second.style.setProperty('--enc-balloon-x', `${356 + gap}px`);
      second.style.setProperty('--enc-balloon-y', `${108 + Math.round(gap * 0.9)}px`);
      first.style.setProperty('--enc-balloon-bridge-width', `${bridgeWidth}px`);
      for (const el of [first, second]) {
        for (const v of voices) el.classList.toggle(`enc-balloon--${v}`, voice === v);
        el.classList.toggle('enc-balloon--shape-cloud', voice === 'thought');
        el.classList.toggle('enc-balloon--shape-oval', voice !== 'thought');
        if (translucent) el.setAttribute('data-compound-translucent', '');
        else el.removeAttribute('data-compound-translucent');
      }

      readers.get(root)?.refresh();
      const mode = gap <= 0 ? 'fused silhouette' : 'concave comic bridge';
      output.value = `Separation ${gap}px · ${mode} · ${bridgeWidth}px bridge width${translucent ? ' · translucent fill' : ''}.`;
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
