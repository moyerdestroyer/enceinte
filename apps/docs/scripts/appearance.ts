import type { Reader } from 'enceinte';

/** Local authoring studies, deliberately independent of the public package API. */
export function initializeAppearanceStudies(readers: Map<HTMLElement, Reader>): () => void {
  const listeners = new AbortController();
  const teardowns: (() => void)[] = [];
  document.querySelectorAll<HTMLElement>('[data-appearance-study]').forEach((study) => {
    const root = study.querySelector<HTMLElement>('[data-appearance-reader]');
    const book = study.querySelector<HTMLElement>('[data-appearance-book]');
    const form = study.querySelector<HTMLFormElement>('[data-appearance-controls]');
    const balloon = study.querySelector<HTMLElement>('[data-appearance-balloon]');
    const copy = study.querySelector<HTMLElement>('[data-appearance-copy]');
    const output = study.querySelector<HTMLOutputElement>('[data-appearance-output]');
    if (!root || !book || !form || !balloon || !copy || !output || !readers.has(root)) return;
    const { signal } = listeners;
    const field = (name: string) => form.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
    const outlines = ['speech', 'whisper', 'thought', 'shout', 'electronic'];
    let outline = 'speech';
    let frame = 0;
    let resetFrame = 0;
    let disposed = false;

    const measure = () => {
      frame = 0;
      if (disposed) return;
      const overflow = copy.scrollHeight > copy.clientHeight + 1 || copy.scrollWidth > copy.clientWidth + 1;
      copy.tabIndex = overflow ? 0 : -1;
      if (overflow) {
        copy.setAttribute('role', 'region');
        copy.setAttribute('aria-label', 'Overflowing lettering; scroll to read all text');
      } else {
        copy.removeAttribute('role');
        copy.removeAttribute('aria-label');
      }
      const opacity = Number(field('opacity').value);
      const fill = Number(field('fill').value);
      output.value = `${field('size').value}px type · ${field('width').value}px bubble · ${field('inline').value}px / ${field('block').value}px padding · ${field('leading').value} leading. ${overflow ? 'Copy exceeds the text region: focus it and scroll; no text was shrunk or removed.' : 'Copy fits the text region; this does not certify optical fit within the outline.'} Fill ${Math.round(fill * 100)}%; group ${Math.round(opacity * 100)}%.${fill < 1 || opacity < 1 ? ' Check contrast against the artwork; group opacity also fades the lettering.' : ''}`;
      root.dataset.appearanceOverflow = String(overflow);
    };
    const schedule = () => {
      if (!disposed && !frame) frame = window.requestAnimationFrame(measure);
    };
    const update = () => {
      if (disposed) return;
      const nextOutline = field('outline').value;
      if (!outlines.includes(nextOutline)) return;
      if (nextOutline !== outline) {
        for (const variant of outlines) balloon.classList.remove(`enc-balloon--${variant}`);
        if (nextOutline !== 'speech') balloon.classList.add(`enc-balloon--${nextOutline}`);
        outline = nextOutline;
      }
      const lengths: Record<string, string> = { size: 'size', width: 'width', inline: 'inline', block: 'block' };
      for (const [name, token] of Object.entries(lengths)) book.style.setProperty(`--appearance-${token}`, `${field(name).value}px`);
      for (const name of ['leading', 'align', 'vertical', 'fill', 'opacity']) book.style.setProperty(`--appearance-${name}`, field(name).value);
      const fixed = field('height').value === 'fixed';
      book.style.setProperty('--appearance-height', fixed ? '360px' : 'auto');
      field('vertical').disabled = !fixed;
      book.style.setProperty('--appearance-text-shadow', field('textShadow').value === 'soft' ? '6px 4px 4px rgb(24 23 21 / 40%)' : 'none');
      root.dataset.appearanceShadow = field('shapeShadow').value;
      root.dataset.appearanceAlign = field('align').value;
      copy.textContent = field('copy').value;
      readers.get(root)?.refresh();
      schedule();
    };
    form.querySelectorAll<HTMLFieldSetElement>('[data-appearance-controls-group]').forEach((group) => { group.disabled = false; });
    form.addEventListener('input', update, { signal });
    form.addEventListener('change', update, { signal });
    form.addEventListener('submit', (event) => event.preventDefault(), { signal });
    form.addEventListener('reset', () => {
      // Reset values are applied by the browser after the reset event.
      window.cancelAnimationFrame(resetFrame);
      resetFrame = window.requestAnimationFrame(() => { resetFrame = 0; update(); });
    }, { signal });
    const presets: Record<string, Record<string, string>> = {
      flat: {},
      space: { size: '52', width: '720', inline: '48', block: '32', leading: '1.3', height: 'natural' },
      shadow: { outline: 'thought', shapeShadow: 'contour', textShadow: 'soft' },
      fill: { fill: '0.55' },
      fade: { opacity: '0.55' },
    };
    study.querySelectorAll<HTMLButtonElement>('[data-appearance-preset]').forEach((button) => {
      button.addEventListener('click', () => {
        const preset = presets[button.dataset.appearancePreset ?? ''];
        if (!preset) return;
        form.reset();
        for (const [name, value] of Object.entries(preset)) field(name).value = value;
        update();
      }, { signal });
    });
    update();
    void document.fonts.ready.then(schedule);
    teardowns.push(() => { disposed = true; window.cancelAnimationFrame(frame); window.cancelAnimationFrame(resetFrame); });
  });
  return () => { listeners.abort(); teardowns.forEach((destroy) => destroy()); };
}
