import { createReader, type Reader, type ReadingDirection } from 'enceinte';

const TOPOLOGIES: Record<string, {
  presetClass: string | null;
  cuts: string | null;
  panelCount: 2 | 3;
  label: string;
}> = {
  't-meet': {
    presetClass: null,
    cuts: '0% 180px, 100% 360px / 50% 100%, 50% 0% meet',
    panelCount: 3,
    label: 'Slanted T-junction (meet)',
  },
  bent: {
    presetClass: null,
    cuts: '0% 180px, 50% 360px, 100% 360px / 50% 360px, 50% 100%',
    panelCount: 3,
    label: 'Spanning bent seam',
  },
  slashes: {
    presetClass: null,
    cuts: '38% 0%, 26% 100% / 74% 0%, 62% 100%',
    panelCount: 3,
    label: 'Parallel manga slashes',
  },
  'cuts-row': {
    presetClass: 'enc-layout--cuts-row',
    cuts: null,
    panelCount: 2,
    label: 'Two-panel angled row preset',
  },
  'cuts-column': {
    presetClass: 'enc-layout--cuts-column',
    cuts: null,
    panelCount: 2,
    label: 'Two-panel angled column preset',
  },
  corner: {
    presetClass: null,
    cuts: '58% 0%, 100% 48%',
    panelCount: 2,
    label: 'Corner inset cut',
  },
};

export function initializeCutsStudies(readers: Map<HTMLElement, Reader>): () => void {
  const listeners = new AbortController();
  const { signal } = listeners;

  document.querySelectorAll<HTMLElement>('[data-cuts-study]').forEach((study) => {
    const root = study.querySelector<HTMLElement>('[data-cuts-reader]');
    const book = study.querySelector<HTMLElement>('[data-cuts-book]');
    const band = study.querySelector<HTMLElement>('[data-cuts-band]');
    const thirdPanel = study.querySelector<HTMLElement>('[data-cuts-third]');
    const breakout = study.querySelector<HTMLElement>('[data-cuts-breakout]');
    const topologySelect = study.querySelector<HTMLSelectElement>('[data-cuts-topology]');
    const gutterInput = study.querySelector<HTMLInputElement>('[data-cuts-gutter]');
    const tiltInput = study.querySelector<HTMLInputElement>('[data-cuts-tilt]');
    const directionSelect = study.querySelector<HTMLSelectElement>('[data-cuts-direction]');
    const widthInput = study.querySelector<HTMLInputElement>('[data-cuts-width]');
    const output = study.querySelector<HTMLOutputElement>('[data-cuts-output]');

    if (!root || !book || !band || !thirdPanel) return;

    const thirdNext = thirdPanel.nextSibling;
    let currentDirection: ReadingDirection = 'ltr';

    const remountReader = () => {
      readers.get(root)?.destroy();
      root.setAttribute('data-enc-direction', currentDirection);
      book.setAttribute('data-enc-direction', currentDirection);
      readers.set(root, createReader(root));
    };

    const sync = (needsRemount = false) => {
      const key = topologySelect?.value ?? 't-meet';
      const spec = TOPOLOGIES[key] ?? TOPOLOGIES['t-meet']!;
      const gutter = gutterInput?.value ?? '24';
      const tilt = tiltInput?.value ?? '8';

      book.style.setProperty('--enc-gutter', `${gutter}px`);
      band.classList.remove('enc-layout--cuts', 'enc-layout--cuts-row', 'enc-layout--cuts-column');
      band.classList.add(spec.presetClass ?? 'enc-layout--cuts');

      if (spec.cuts) {
        band.style.setProperty('--enc-cuts', spec.cuts);
        band.style.removeProperty('--enc-cut-tilt');
        if (tiltInput) tiltInput.disabled = true;
      } else {
        band.style.removeProperty('--enc-cuts');
        band.style.setProperty('--enc-cut-tilt', `${tilt}%`);
        if (tiltInput) tiltInput.disabled = false;
      }

      const hasThird = thirdPanel.parentElement === band;
      if (spec.panelCount === 3 && !hasThird) {
        band.insertBefore(thirdPanel, thirdNext);
        needsRemount = true;
      } else if (spec.panelCount === 2 && hasThird) {
        thirdPanel.remove();
        needsRemount = true;
      }

      if (breakout) {
        breakout.hidden = key !== 't-meet';
      }

      if (needsRemount) remountReader();
      else readers.get(root)?.refresh();

      if (output) {
        const tiltNote = spec.presetClass ? ` · Tilt: ${tilt}%` : '';
        output.value = `${spec.label} · ${spec.panelCount} panels · Gutter: ${gutter} design px${tiltNote} · Direction: ${currentDirection.toUpperCase()}.`;
      }
    };

    topologySelect?.addEventListener('change', () => sync(false), { signal });
    gutterInput?.addEventListener('input', () => sync(false), { signal });
    tiltInput?.addEventListener('input', () => sync(false), { signal });
    directionSelect?.addEventListener('change', () => {
      currentDirection = directionSelect.value === 'rtl' ? 'rtl' : 'ltr';
      sync(true);
    }, { signal });
    widthInput?.addEventListener('input', () => {
      study.style.setProperty('--cuts-reader-width', `${widthInput.value}px`);
      readers.get(root)?.refresh();
    }, { signal });

    if (tiltInput) tiltInput.disabled = true;
  });

  return () => listeners.abort();
}
