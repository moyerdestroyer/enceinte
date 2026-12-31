import type { Reader } from 'enceinte';

/** Docs-only controls; each controller stays scoped to its own reader. */
export function initializeCompositionStudies(readers: Map<HTMLElement, Reader>): () => void {
  const listeners = new AbortController();
  const { signal } = listeners;
  document.querySelectorAll<HTMLElement>('[data-composition-studies]').forEach((study) => {
    const roots = [...study.querySelectorAll<HTMLElement>('[data-composition-reader]')];
    const width = study.querySelector<HTMLInputElement>('[data-composition-width]');
    const output = study.querySelector<HTMLOutputElement>('[data-composition-output]');
    width?.addEventListener('input', () => {
      study.style.setProperty('--composition-reader-width', `${width.value}px`);
      roots.forEach((root) => readers.get(root)?.refresh());
      if (output) output.value = `Width limit: ${width.value}px. Each complete stage fits the available space.`;
    }, { signal });
  });
  return () => listeners.abort();
}
