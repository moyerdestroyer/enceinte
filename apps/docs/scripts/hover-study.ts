import type { Reader } from 'enceinte';

export function initializeHoverStudy(readers: Map<HTMLElement, Reader>): () => void {
  const root = document.querySelector<HTMLElement>('[data-hover-reader]');
  const book = root?.querySelector<HTMLElement>('.enc-book');
  const controls = document.querySelector<HTMLFieldSetElement>('[data-hover-controls]');
  if (!root || !book || !controls) return () => {};

  const reader = readers.get(root);
  const scaleInput = controls.querySelector<HTMLInputElement>('[data-hover-scale]');
  const scaleValue = controls.querySelector<HTMLOutputElement>('[data-hover-scale-value]');
  const modeSelect = controls.querySelector<HTMLSelectElement>('[data-hover-mode-select]');
  const originSelect = controls.querySelector<HTMLSelectElement>('[data-hover-origin-select]');
  const speedSelect = controls.querySelector<HTMLSelectElement>('[data-hover-speed-select]');
  const motionToggle = controls.querySelector<HTMLButtonElement>('[data-hover-motion-toggle]');
  const status = document.querySelector<HTMLOutputElement>('[data-hover-output]');
  const events = new AbortController();
  const options = { signal: events.signal };

  const sync = () => {
    const scale = Number.parseFloat(scaleInput?.value ?? '1.05');
    const mode = modeSelect?.value ?? 'lift';
    const origin = originSelect?.value ?? 'stem';
    const speed = speedSelect?.value ?? '280ms';

    if (mode === 'off') {
      book.style.setProperty('--enc-balloon-hover-scale', '1');
      book.style.setProperty('--enc-balloon-hover-shadow', 'none');
    } else {
      book.style.setProperty('--enc-balloon-hover-scale', scale.toFixed(2));
      if (mode === 'lift') book.style.removeProperty('--enc-balloon-hover-shadow');
      else book.style.setProperty('--enc-balloon-hover-shadow', 'none');
    }
    if (origin === 'center') book.style.setProperty('--enc-balloon-hover-origin', 'center');
    else book.style.removeProperty('--enc-balloon-hover-origin');
    book.style.setProperty('--enc-balloon-hover-duration', speed);

    const off = mode === 'off';
    if (scaleInput) scaleInput.disabled = off;
    if (originSelect) originSelect.disabled = off;
    if (speedSelect) speedSelect.disabled = off;
    if (scaleValue) scaleValue.value = `${Math.round(scale * 100)}%`;
    const reduced = reader?.motion === 'reduced';
    if (motionToggle) motionToggle.setAttribute('aria-pressed', String(reduced));
    if (status) {
      status.value = reduced
        ? 'Hover scaling paused (reduced motion active).'
        : mode === 'off'
          ? 'Hover scaling off (baseline comparison).'
          : `Hover active (${mode === 'lift' ? 'scale + lift shadow' : 'subtle scale'} at ${Math.round(scale * 100)}%, origin: ${origin === 'stem' ? 'stem tip' : 'center'}, ${speed}).`;
    }
  };

  scaleInput?.addEventListener('input', sync, options);
  modeSelect?.addEventListener('change', sync, options);
  originSelect?.addEventListener('change', sync, options);
  speedSelect?.addEventListener('change', sync, options);
  motionToggle?.addEventListener('click', () => {
    if (!reader) return;
    reader.setMotion(reader.motion === 'reduced' ? 'auto' : 'reduced');
    sync();
  }, options);

  controls.disabled = false;
  sync();

  return () => {
    events.abort();
    book.style.removeProperty('--enc-balloon-hover-scale');
    book.style.removeProperty('--enc-balloon-hover-shadow');
    book.style.removeProperty('--enc-balloon-hover-origin');
    book.style.removeProperty('--enc-balloon-hover-duration');
  };
}
