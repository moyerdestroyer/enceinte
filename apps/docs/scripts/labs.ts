import type { Reader } from 'enceinte';

/** Development controls belong to the specimen app, not the framework runtime. */
export function initializeLabs(readers: Map<HTMLElement, Reader>): () => void {
  const listeners = new AbortController();
  const { signal } = listeners;
  const book = document.querySelector<HTMLElement>('[data-lab-book]');
  const root = document.querySelector<HTMLElement>('[data-lab-reader]');
  const output = document.querySelector<HTMLOutputElement>('[data-lab-output]');
  const events = (selector: string, event: string, callback: EventListener) => {
    document.querySelector(selector)?.addEventListener(event, callback, { signal });
  };
  const refresh = () => { if (root) readers.get(root)?.refresh(); };

  events('[data-anatomy-focus-control]', 'change', (event) => {
    const value = (event.target as HTMLSelectElement).value;
    const study = document.querySelector<HTMLElement>('[data-anatomy-study]');
    if (study && ['all', 'document', 'comic', 'reader'].includes(value)) {
      study.dataset.anatomyFocus = value;
    }
  });
  const anatomyRoot = document.querySelector<HTMLElement>('[data-anatomy-reader]');
  const anatomyOutput = document.querySelector<HTMLOutputElement>('[data-anatomy-output]');
  events('[data-anatomy-width]', 'input', (event) => {
    const value = (event.target as HTMLInputElement).value;
    anatomyRoot?.style.setProperty('--lab-reader-width', `${value}px`);
    if (anatomyOutput) anatomyOutput.value = `Width limit: ${value}px. The viewport may be narrower.`;
    if (anatomyRoot) readers.get(anatomyRoot)?.refresh();
  });

  events('[data-layout]', 'change', (event) => {
    const layout = (event.target as HTMLSelectElement).value;
    const page = book?.querySelector<HTMLElement>('.enc-page');
    if (!page) return;
    const allowed = ['grid-2x2', 'hero-top', 'split-vertical'];
    if (!allowed.includes(layout)) return;
    allowed.forEach((name) => page.classList.toggle(`enc-layout--${name}`, name === layout));
    page.querySelectorAll<HTMLElement>('.enc-panel').forEach((panel, index) => {
      panel.hidden = index >= (layout === 'grid-2x2' ? 4 : layout === 'hero-top' ? 3 : 2);
    });
    refresh();
  });
  events('[data-gutter]', 'input', (event) => {
    const value = (event.target as HTMLInputElement).value;
    book?.style.setProperty('--enc-gutter', `${value}px`);
    if (output) output.value = `${value} design px`;
    refresh();
  });
  events('[data-lettering-copy]', 'input', (event) => {
    const balloon = book?.querySelector('[data-balloon-copy]');
    if (balloon) {
      balloon.textContent = (event.target as HTMLTextAreaElement).value;
      refresh();
    }
  });
  events('[data-lettering-size]', 'input', (event) => {
    const value = (event.target as HTMLInputElement).value;
    book?.style.setProperty('--enc-dialogue-size', `${value}px`);
    if (output) output.value = `${value} design px`;
    refresh();
  });
  events('[data-prose-leading]', 'input', (event) => {
    const value = (event.target as HTMLInputElement).value;
    book?.style.setProperty('--enc-prose-leading', value);
    if (output) output.value = value;
    refresh();
  });
  events('[data-prose-measure]', 'change', (event) => {
    book?.style.setProperty('--enc-prose-measure', (event.target as HTMLSelectElement).value);
    refresh();
  });
  events('[data-theme]', 'change', (event) => {
    const noir = (event.target as HTMLSelectElement).value === 'noir';
    book?.classList.toggle('enc-theme-noir', noir);
    book?.classList.toggle('enc-theme-ink', !noir);
  });
  events('[data-surface]', 'change', (event) => {
    const value = (event.target as HTMLSelectElement).value;
    if (!['default', 'night', 'paper', 'parchment'].includes(value)) return;
    ['night', 'paper', 'parchment'].forEach((surface) => {
      book?.classList.toggle(`enc-surface-${surface}`, surface === value);
    });
  });
  events('[data-format]', 'change', (event) => {
    const editorial = (event.target as HTMLSelectElement).value === 'editorial';
    book?.querySelectorAll('[data-format-target]').forEach((prose) => {
      prose.classList.toggle('enc-prose--editorial', editorial);
      prose.classList.toggle('enc-prose--novel', !editorial);
    });
    refresh();
  });
  const motionButton = document.querySelector<HTMLButtonElement>('[data-motion]');
  const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
  const updateMotionPreference = () => {
    if (!motionButton) return;
    motionButton.disabled = motionPreference.matches;
    root?.classList.remove('lab-motion-running');
    motionButton.setAttribute('aria-pressed', 'false');
    motionButton.textContent = 'Play motion study';
    if (output) output.value = motionPreference.matches
      ? 'Reduced motion is enabled. The static study remains visible.' : 'Motion paused.';
  };
  if (motionButton) {
    updateMotionPreference();
    motionPreference.addEventListener('change', updateMotionPreference, { signal });
    motionButton.addEventListener('click', () => {
      const running = root?.classList.toggle('lab-motion-running') ?? false;
      motionButton.setAttribute('aria-pressed', String(running));
      motionButton.textContent = running ? 'Pause motion study' : 'Play motion study';
      if (output) output.value = running ? 'Motion playing. No text is withheld.' : 'Motion paused.';
    }, { signal });
  }

  events('[data-reader-width]', 'input', (event) => {
    const value = (event.target as HTMLInputElement).value;
    root?.style.setProperty('--lab-reader-width', `${value}px`);
    if (output) output.value = `Width limit: ${value}px. The viewport may be narrower.`;
    refresh();
  });
  events('[data-reader-gap]', 'change', (event) => {
    root?.classList.toggle('enc-reader--endless', (event.target as HTMLInputElement).checked);
  });

  document.querySelectorAll<HTMLFieldSetElement>('[data-lab-controls]').forEach((controls) => {
    controls.disabled = false;
  });
  return () => listeners.abort();
}
