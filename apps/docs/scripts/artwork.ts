import type { Reader } from 'enceinte';

interface ArtPreset {
  fit: string;
  position: string;
  rotation: number;
  scale: number;
  scaleX: number;
  scaleY: number;
  mirrorX: boolean;
  mirrorY: boolean;
  skewX: number;
  skewY: number;
  origin: string;
}

const presets: Record<string, ArtPreset> = {
  identity: { fit: 'contain', position: 'center', rotation: 0, scale: 1, scaleX: 1, scaleY: 1, mirrorX: false, mirrorY: false, skewX: 0, skewY: 0, origin: '50% 50%' },
  tilted: { fit: 'cover', position: 'center', rotation: -8, scale: 1.15, scaleX: 1, scaleY: 1, mirrorX: false, mirrorY: false, skewX: 0, skewY: 0, origin: '50% 50%' },
  mirror: { fit: 'contain', position: 'center', rotation: 0, scale: 1, scaleX: 1, scaleY: 1, mirrorX: true, mirrorY: false, skewX: 0, skewY: 0, origin: '50% 50%' },
  skew: { fit: 'cover', position: 'center', rotation: -4, scale: 1.25, scaleX: 1.1, scaleY: 1, mirrorX: false, mirrorY: false, skewX: -12, skewY: 4, origin: '50% 50%' },
  pivot: { fit: 'cover', position: 'center', rotation: 14, scale: 1.25, scaleX: 1, scaleY: 1, mirrorX: false, mirrorY: false, skewX: 0, skewY: 0, origin: '20% 80%' },
};

const fits = ['cover', 'contain', 'stretch', 'none'] as const;

/** Docs-only controls for the Layout Lab artwork-transforms workbench. */
export function initializeArtworkStudies(readers: Map<HTMLElement, Reader>): () => void {
  const listeners = new AbortController();
  const { signal } = listeners;

  document.querySelectorAll<HTMLElement>('[data-art-study]').forEach((study) => {
    const root = study.querySelector<HTMLElement>('[data-artwork-reader]');
    const panel = study.querySelector<HTMLElement>('#art-workbench-panel');
    const target = study.querySelector<HTMLElement>('#art-workbench-target');
    const caption = study.querySelector<HTMLElement>('#art-workbench-caption');
    const marker = study.querySelector<HTMLElement>('[data-art-origin-marker]');
    const fitSelect = study.querySelector<HTMLSelectElement>('[data-art-fit]');
    const positionSelect = study.querySelector<HTMLSelectElement>('[data-art-position]');
    const rotationInput = study.querySelector<HTMLInputElement>('[data-art-rotation]');
    const scaleInput = study.querySelector<HTMLInputElement>('[data-art-scale]');
    const scaleXInput = study.querySelector<HTMLInputElement>('[data-art-scale-x]');
    const scaleYInput = study.querySelector<HTMLInputElement>('[data-art-scale-y]');
    const mirrorXInput = study.querySelector<HTMLInputElement>('[data-art-mirror-x]');
    const mirrorYInput = study.querySelector<HTMLInputElement>('[data-art-mirror-y]');
    const skewXInput = study.querySelector<HTMLInputElement>('[data-art-skew-x]');
    const skewYInput = study.querySelector<HTMLInputElement>('[data-art-skew-y]');
    const originSelect = study.querySelector<HTMLSelectElement>('[data-art-origin]');
    const output = study.querySelector<HTMLOutputElement>('[data-art-output]');
    if (!root || !panel || !target || !caption || !marker || !fitSelect || !positionSelect
      || !rotationInput || !scaleInput || !scaleXInput || !scaleYInput || !mirrorXInput
      || !mirrorYInput || !skewXInput || !skewYInput || !originSelect || !output) return;

    const update = () => {
      const fit = fits.includes(fitSelect.value as typeof fits[number]) ? fitSelect.value : 'cover';
      fits.forEach((name) => target.classList.toggle(`enc-fit-${name}`, name === fit));
      const sx = Number(scaleXInput.value) * (mirrorXInput.checked ? -1 : 1);
      const sy = Number(scaleYInput.value) * (mirrorYInput.checked ? -1 : 1);
      target.style.setProperty('--enc-art-position', positionSelect.value);
      target.style.setProperty('--enc-art-rotation', `${rotationInput.value}deg`);
      target.style.setProperty('--enc-art-scale', scaleInput.value);
      target.style.setProperty('--enc-art-scale-x', String(sx));
      target.style.setProperty('--enc-art-scale-y', String(sy));
      target.style.setProperty('--enc-art-skew-x', `${skewXInput.value}deg`);
      target.style.setProperty('--enc-art-skew-y', `${skewYInput.value}deg`);
      target.style.setProperty('--enc-art-origin', originSelect.value);
      const [ox = '50%', oy = '50%'] = originSelect.value.split(' ');
      marker.style.setProperty('--art-marker-x', ox);
      marker.style.setProperty('--art-marker-y', oy);
      output.value = `Rotation: ${rotationInput.value}deg · Scale: ${scaleInput.value} (${sx} × ${sy}) · Skew: ${skewXInput.value}deg, ${skewYInput.value}deg · Origin: ${originSelect.value}. Panel: ${panel.offsetWidth} × ${panel.offsetHeight} · Caption: (${caption.offsetLeft}, ${caption.offsetTop}).`;
      readers.get(root)?.refresh();
    };

    study.querySelectorAll<HTMLButtonElement>('[data-art-preset]').forEach((button) => {
      button.addEventListener('click', () => {
        const chosen = presets[button.dataset.artPreset ?? ''];
        if (!chosen) return;
        fitSelect.value = chosen.fit;
        positionSelect.value = chosen.position;
        rotationInput.value = String(chosen.rotation);
        scaleInput.value = String(chosen.scale);
        scaleXInput.value = String(chosen.scaleX);
        scaleYInput.value = String(chosen.scaleY);
        mirrorXInput.checked = chosen.mirrorX;
        mirrorYInput.checked = chosen.mirrorY;
        skewXInput.value = String(chosen.skewX);
        skewYInput.value = String(chosen.skewY);
        originSelect.value = chosen.origin;
        update();
      }, { signal });
    });

    for (const control of [fitSelect, positionSelect, originSelect, mirrorXInput, mirrorYInput]) {
      control.addEventListener('change', update, { signal });
    }
    for (const range of [rotationInput, scaleInput, scaleXInput, scaleYInput, skewXInput, skewYInput]) {
      range.addEventListener('input', update, { signal });
    }
    update();
  });

  return () => listeners.abort();
}
