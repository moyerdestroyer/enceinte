import { createReader } from 'enceinte';
import type { Reader, ReaderMode, ReaderZoom } from 'enceinte';

/** Documentation workbench controls only; reader behavior comes from the package. */
export function initializeReaderModeStudies(readers: Map<HTMLElement, Reader>): () => void {
  const listeners = new AbortController();
  document.querySelectorAll<HTMLElement>('[data-reader-modes-study]').forEach((study) => {
    const form = study.querySelector<HTMLFormElement>('[data-reader-modes-controls]');
    const root = study.querySelector<HTMLElement>('[data-rm-reader]');
    const book = study.querySelector<HTMLElement>('[data-rm-book]');
    const output = study.querySelector<HTMLOutputElement>('[data-rm-output]');
    const prev = study.querySelector<HTMLButtonElement>('[data-rm-prev]');
    const next = study.querySelector<HTMLButtonElement>('[data-rm-next]');
    if (!form || !root || !book || !output || !prev || !next) return;

    const saved = form.querySelector<HTMLOutputElement>('[data-rm-saved]')!;
    const key = 'enceinte:reader-lab:bookmark';
    form.querySelector('[data-rm-save]')!.addEventListener('click', () => {
      const position = readers.get(root)?.position;
      if (!position?.pageId) return;
      try {
        const { pageId, offsetY } = position;
        localStorage.setItem(key, JSON.stringify({ pageId, offsetY }));
        saved.value = 'Saved ' + pageId;
      } catch {
        saved.value = 'Storage unavailable.';
      }
    }, { signal: listeners.signal });
    form.querySelector('[data-rm-resume]')!.addEventListener('click', () => {
      try {
        const mark = JSON.parse(localStorage.getItem(key) ?? 'null');
        if (!readers.has(root) || !Number.isFinite(mark?.offsetY) || typeof mark?.pageId !== 'string'
          || !root.contains(document.getElementById(mark.pageId))) {
          saved.value = 'No available bookmark.';
          return;
        }
        readers.get(root)!.goTo({ pageId: mark.pageId, offsetY: mark.offsetY });
        saved.value = 'Resumed ' + mark.pageId;
      } catch {
        saved.value = 'Bookmark unavailable.';
      }
    }, { signal: listeners.signal });

    const field = (name: string) => form.elements.namedItem(name) as HTMLSelectElement;
    const { signal } = listeners;

    const report = () => {
      const reader = readers.get(root);
      if (!reader) return;
      const { position, mode, zoom, direction, scale, stages } = reader;
      if (position.pageId) field('stage').value = position.pageId;
      field('mode').value = mode;
      field('zoom').disabled = mode === 'panel';
      prev.disabled = !position.canPrevious;
      next.disabled = !position.canNext;
      const panelNote = position.panelIndex !== undefined && position.panelCount !== undefined
        ? ` · panel ${position.panelIndex + 1}/${position.panelCount}` : '';
      const location = position.proseIndex === undefined
        ? `stage ${position.stageIndex + 1}/${stages.length}${panelNote}`
        : `prose section ${position.proseIndex + 1}`;
      const framing = mode === 'panel' ? 'automatic framing' : zoom;
      output.value = `${mode} · ${framing} (${Math.round(scale * 100)}%) · ${direction.toUpperCase()} · ${location} (${position.visibleIds.join(' + ')}).`;
    };

    const reinitWithDirection = (dir: string) => {
      const current = readers.get(root);
      const currentMode = current?.mode ?? (field('mode').value as ReaderMode);
      const currentZoom = current?.zoom ?? (field('zoom').value as ReaderZoom);
      const currentStage = current?.position.pageId ?? field('stage').value;
      current?.destroy();
      readers.delete(root);
      book.dataset.encDirection = dir;
      const nextReader = createReader(root, { mode: currentMode, zoom: currentZoom, initialStage: currentStage });
      readers.set(root, nextReader);
      report();
    };

    form.querySelector('fieldset')!.disabled = false;
    root.addEventListener('enc:position-change', report, { signal });
    root.addEventListener('enc:page-enter', report, { signal });

    field('mode').addEventListener('change', () => {
      readers.get(root)?.setMode(field('mode').value as ReaderMode);
      report();
    }, { signal });
    field('zoom').addEventListener('change', () => {
      const raw = field('zoom').value;
      const parsed: ReaderZoom = /^\d/.test(raw) ? Number.parseFloat(raw) : (raw as ReaderZoom);
      readers.get(root)?.setZoom(parsed);
      report();
    }, { signal });
    field('direction').addEventListener('change', () => {
      reinitWithDirection(field('direction').value);
    }, { signal });
    field('stage').addEventListener('change', () => {
      readers.get(root)?.goTo(field('stage').value);
      report();
    }, { signal });
    prev.addEventListener('click', () => { readers.get(root)?.previous(); report(); }, { signal });
    next.addEventListener('click', () => { readers.get(root)?.next(); report(); }, { signal });
    report();
  });
  return () => listeners.abort();
}
