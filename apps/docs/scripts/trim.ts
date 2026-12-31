import type { Reader } from 'enceinte';

const asymmetricMargin = '72px 48px 96px 64px';

/** Docs-only controls for the trim, safe-area and bleed Layout Lab study. */
export function initializeTrimStudies(readers: Map<HTMLElement, Reader>): () => void {
  const listeners = new AbortController();
  const { signal } = listeners;

  document.querySelectorAll<HTMLElement>('[data-trim-study]').forEach((study) => {
    const root = study.querySelector<HTMLElement>('[data-trim-reader]');
    const book = study.querySelector<HTMLElement>('[data-trim-book]');
    const stage = study.querySelector<HTMLElement>('#trim-workbench');
    const originTag = study.querySelector<HTMLElement>('#trim-origin-tag');
    const preset = study.querySelector<HTMLSelectElement>('[data-trim-preset]');
    const marginInput = study.querySelector<HTMLInputElement>('[data-trim-margin]');
    const bleedInput = study.querySelector<HTMLInputElement>('[data-trim-bleed]');
    const guidesToggle = study.querySelector<HTMLInputElement>('[data-trim-guides-toggle]');
    const inspectToggle = study.querySelector<HTMLInputElement>('[data-trim-inspect-toggle]');
    const output = study.querySelector<HTMLOutputElement>('[data-trim-output]');
    if (!root || !book || !stage || !originTag || !preset || !marginInput || !bleedInput
      || !guidesToggle || !inspectToggle || !output) return;

    const update = () => {
      const mode = preset.value;
      const marginValue = mode === 'asymmetric'
        ? asymmetricMargin
        : mode === 'zero'
          ? '0px'
          : `${marginInput.value}px`;
      marginInput.disabled = mode !== 'uniform';
      book.style.setProperty('--enc-page-margin', marginValue);
      book.style.setProperty('--enc-page-bleed', `${bleedInput.value}px`);
      study.dataset.trimGuides = String(guidesToggle.checked);
      study.dataset.trimInspect = String(inspectToggle.checked);

      const style = getComputedStyle(stage);
      const padLeft = Number.parseFloat(style.paddingLeft);
      const padRight = Number.parseFloat(style.paddingRight);
      const padTop = Number.parseFloat(style.paddingTop);
      const padBottom = Number.parseFloat(style.paddingBottom);
      const safeWidth = Math.round(stage.offsetWidth - padLeft - padRight);
      const safeHeight = Math.round(stage.offsetHeight - padTop - padBottom);
      const bleedState = inspectToggle.checked ? 'inspected outside trim' : 'clipped at trim';
      output.value = `Trim: ${stage.offsetWidth} × ${stage.offsetHeight} design px. Safe area: ${safeWidth} × ${safeHeight} (margin ${marginValue}). Trim overlay: (${originTag.offsetLeft}, ${originTag.offsetTop}). Bleed: ${bleedInput.value}px (${bleedState}).`;
      readers.get(root)?.refresh();
    };

    preset.addEventListener('change', update, { signal });
    marginInput.addEventListener('input', update, { signal });
    bleedInput.addEventListener('input', update, { signal });
    guidesToggle.addEventListener('change', update, { signal });
    inspectToggle.addEventListener('change', update, { signal });
    update();
  });

  return () => listeners.abort();
}
