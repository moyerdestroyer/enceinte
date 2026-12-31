import type { Reader } from 'enceinte';

const columns = ['full', '50-50', '25-75', '75-25'] as const;
const rows = ['25-75', '50-50', '75-25'] as const;

/** Docs-only controls for the public row and column presets. */
export function initializeRowStudies(readers: Map<HTMLElement, Reader>): () => void {
  const listeners = new AbortController();
  const { signal } = listeners;

  document.querySelectorAll<HTMLElement>('[data-row-study]').forEach((study) => {
    const root = study.querySelector<HTMLElement>('[data-row-reader]');
    const book = study.querySelector<HTMLElement>('[data-row-book]');
    const page = study.querySelector<HTMLElement>('.row-study-page');
    const first = study.querySelector<HTMLElement>('[data-row-first]');
    const second = study.querySelector<HTMLElement>('[data-row-second]');
    const firstChoice = study.querySelector<HTMLSelectElement>('[data-row-first-layout]');
    const secondChoice = study.querySelector<HTMLSelectElement>('[data-row-second-layout]');
    const heightChoice = study.querySelector<HTMLSelectElement>('[data-row-height-share]');
    const gutter = study.querySelector<HTMLInputElement>('[data-row-gutter]');
    const fit = study.querySelector<HTMLSelectElement>('[data-row-art-fit]');
    const output = study.querySelector<HTMLOutputElement>('[data-row-output]');
    const widthInput = study.querySelector<HTMLInputElement>('[data-row-width]');
    if (!root || !book || !page || !first || !second || !firstChoice || !secondChoice || !heightChoice || !gutter || !fit || !output) return;

    const arrange = (band: HTMLElement, choice: string, number: number) => {
      columns.forEach((value) => band.classList.toggle(`enc-layout--columns-${value}`, value === choice));
      const panels = band.querySelectorAll<HTMLElement>('.enc-panel');
      panels.forEach((panel, index) => {
        panel.hidden = choice === 'full' && index === 1;
        const caption = panel.querySelector('.row-study-caption');
        const share = choice === 'full' ? 'full width' : `${choice.split('-')[index]}%`;
        if (caption) caption.textContent = `Row ${number} · ${share}`;
      });
    };
    const update = () => {
      if (!columns.some((value) => value === firstChoice.value)
        || !columns.some((value) => value === secondChoice.value)
        || !rows.some((value) => value === heightChoice.value)
        || !['cover', 'contain'].includes(fit.value)) return;
      arrange(first, firstChoice.value, 1);
      arrange(second, secondChoice.value, 2);
      rows.forEach((value) => page.classList.toggle(`enc-layout--rows-${value}`, value === heightChoice.value));
      book.style.setProperty('--enc-gutter', `${gutter.value}px`);
      book.querySelectorAll('.enc-art').forEach((art) => {
        art.classList.toggle('enc-fit-cover', fit.value === 'cover');
        art.classList.toggle('enc-fit-contain', fit.value === 'contain');
        art.classList.remove('enc-fit-stretch', 'enc-fit-none');
      });
      const [firstHeight, secondHeight] = heightChoice.value.split('-');
      const name = (value: string) => value === 'full' ? 'full width' : value.replace('-', '/');
      output.value = `Row 1: ${name(firstChoice.value)}, ${firstHeight}% height. Row 2: ${name(secondChoice.value)}, ${secondHeight}% height. Gutter: ${gutter.value} design px. Usable row heights: ${first.offsetHeight} / ${second.offsetHeight} design px.`;
      readers.get(root)?.refresh();
    };
    study.querySelectorAll('[data-row-setting]').forEach((control) => {
      control.addEventListener('change', update, { signal });
    });
    gutter.addEventListener('input', update, { signal });
    const widthOutput = study.querySelector<HTMLOutputElement>('output[for="row-reader-width"]');
    widthInput?.addEventListener('input', () => {
      root.style.setProperty('--lab-reader-width', `${widthInput.value}px`);
      if (widthOutput) widthOutput.value = `Width limit: ${widthInput.value}px. The viewport may be narrower.`;
      readers.get(root)?.refresh();
    }, { signal });
    update();
  });

  return () => listeners.abort();
}
