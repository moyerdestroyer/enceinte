import { createReader, type AtmospherePreset, type Reader } from 'enceinte';

export function initializeEffectsStudies(readers: Map<HTMLElement, Reader>): () => void {
  const cleanups: (() => void)[] = [];
  document.querySelectorAll<HTMLElement>('[data-fx-reader]').forEach((root) => {
    const initial = readers.get(root);
    const controls = document.querySelector<HTMLFieldSetElement>('[data-fx-controls]');
    const revealSelect = document.querySelector<HTMLSelectElement>('[data-fx-reveal-select]');
    const atmosphereSelect = document.querySelector<HTMLSelectElement>('[data-fx-atmosphere-select]');
    const replayButton = document.querySelector<HTMLButtonElement>('[data-fx-replay]');
    const motionButton = document.querySelector<HTMLButtonElement>('[data-fx-motion-toggle]');
    const output = document.querySelector<HTMLOutputElement>('[data-fx-output]');
    const overlay = root.querySelector<HTMLElement>('[data-fx-overlay]');
    const samples = [...root.querySelectorAll<HTMLElement>('[data-fx-sample]')];
    if (!initial || !controls || !revealSelect || !atmosphereSelect || !replayButton || !motionButton || !output) return;

    let reader = initial;
    controls.disabled = false;
    let simulatedReduced = false;

    const updateStatus = () => {
      const motion = reader.motion;
      output.textContent = `Reveal: ${revealSelect.value} · Atmosphere: ${atmosphereSelect.value} · Motion: ${motion}`;
      motionButton.setAttribute('aria-pressed', String(simulatedReduced));
      motionButton.textContent = simulatedReduced ? 'Restore motion' : 'Simulate reduced motion';
    };

    const replayAll = () => {
      // The reader registers effect presets at initialization, including event details.
      if (samples.some(sample => sample.dataset.encEffect !== revealSelect.value)) {
        reader.destroy();
        for (const sample of samples) sample.dataset.encEffect = revealSelect.value;
        reader = createReader(root, { motion: simulatedReduced ? 'reduced' : 'auto' });
        readers.set(root, reader);
      }
      for (const sample of samples) reader.triggerEffect(sample);
      updateStatus();
    };

    const onAtmosphere = () => {
      if (!overlay) return;
      const value = atmosphereSelect.value as AtmospherePreset | 'none';
      overlay.className = value === 'none' ? 'enc-effect' : `enc-effect enc-effect--${value}`;
      updateStatus();
    };

    const onToggleMotion = () => {
      simulatedReduced = !simulatedReduced;
      reader.setMotion(simulatedReduced ? 'reduced' : 'auto');
      updateStatus();
    };

    revealSelect.addEventListener('change', replayAll);
    atmosphereSelect.addEventListener('change', onAtmosphere);
    replayButton.addEventListener('click', replayAll);
    motionButton.addEventListener('click', onToggleMotion);
    updateStatus();

    cleanups.push(() => {
      revealSelect.removeEventListener('change', replayAll);
      atmosphereSelect.removeEventListener('change', onAtmosphere);
      replayButton.removeEventListener('click', replayAll);
      motionButton.removeEventListener('click', onToggleMotion);
    });
  });

  document.querySelectorAll<HTMLElement>('[data-parallax-reader]').forEach((root) => {
    const reader = readers.get(root);
    const controls = document.querySelector<HTMLFieldSetElement>('[data-parallax-controls]');
    const rangeInput = document.querySelector<HTMLInputElement>('[data-parallax-range]');
    const motionButton = document.querySelector<HTMLButtonElement>('[data-parallax-motion-toggle]');
    const output = document.querySelector<HTMLOutputElement>('[data-parallax-output]');
    const book = root.querySelector<HTMLElement>('.enc-book');
    const layers = [...root.querySelectorAll<HTMLElement>('[data-px-layer]')];
    if (!reader || !controls || !rangeInput || !motionButton || !output || !book) return;

    controls.disabled = false;
    let simulatedReduced = false;
    let frame = 0;

    const readShift = (name: string, axis: 'x' | 'y'): string => {
      const el = layers.find((layer) => layer.dataset.pxLayer === name);
      if (!el) return '0px';
      // These planes have no authored translation. CSS omits a zero second axis.
      const [x, y] = getComputedStyle(el).translate.split(/\s+/);
      if (x === 'none') return '0px';
      return (axis === 'x' ? x : y) ?? '0px';
    };

    const renderReadout = () => {
      frame = 0;
      const motion = reader.motion;
      motionButton.setAttribute('aria-pressed', String(simulatedReduced));
      motionButton.textContent = simulatedReduced ? 'Restore parallax' : 'Simulate reduced parallax';
      if (motion === 'reduced') {
        output.textContent = `Motion: reduced · all layers locked to resting composition (range: ${rangeInput.value}px).`;
        return;
      }
      output.textContent = `Range: ${rangeInput.value}px · sky ${readShift('sky', 'y')} · mid ${readShift('mid', 'y')} · fore ${readShift('fore', 'y')} · train-x ${readShift('pan-fg', 'x')}`;
    };

    const scheduleReadout = () => {
      if (frame) return;
      // Wait one frame after scroll so the reader's parallax rAF writes first.
      frame = window.requestAnimationFrame(() => {
        frame = window.requestAnimationFrame(renderReadout);
      });
    };

    const onRange = () => {
      const base = Number.parseFloat(rangeInput.value) || 96;
      book.style.setProperty('--px-study-range', `${base}px`);
      book.style.setProperty('--px-pan-range', `${Math.round(base * 2.4)}px`);
      reader.refresh();
      scheduleReadout();
    };

    const onToggleMotion = () => {
      simulatedReduced = !simulatedReduced;
      reader.setMotion(simulatedReduced ? 'reduced' : 'auto');
      scheduleReadout();
    };

    rangeInput.addEventListener('input', onRange);
    motionButton.addEventListener('click', onToggleMotion);
    window.addEventListener('scroll', scheduleReadout, { passive: true });
    window.addEventListener('resize', scheduleReadout, { passive: true });
    scheduleReadout();

    cleanups.push(() => {
      if (frame) window.cancelAnimationFrame(frame);
      rangeInput.removeEventListener('input', onRange);
      motionButton.removeEventListener('click', onToggleMotion);
      window.removeEventListener('scroll', scheduleReadout);
      window.removeEventListener('resize', scheduleReadout);
    });
  });

  document.querySelectorAll<HTMLElement>('[data-fade-frame]').forEach((frame) => {
    const controls = document.querySelector<HTMLFieldSetElement>('[data-fade-controls]');
    const sizeInput = document.querySelector<HTMLInputElement>('[data-fade-size]');
    const styleSelect = document.querySelector<HTMLSelectElement>('[data-fade-style]');
    const toggleButton = document.querySelector<HTMLButtonElement>('[data-fade-toggle]');
    const output = document.querySelector<HTMLOutputElement>('[data-fade-output]');
    if (!controls || !sizeInput || !styleSelect || !toggleButton || !output) return;

    controls.disabled = false;
    let hidden = false;

    const update = () => {
      frame.style.setProperty('--lab-fade-size', `${sizeInput.value}px`);
      frame.classList.toggle('ef-study-frame--linear', styleSelect.value === 'linear');
      frame.classList.toggle('ef-study-frame--off', hidden);
      toggleButton.setAttribute('aria-pressed', String(hidden));
      toggleButton.textContent = hidden ? 'Show edge fade' : 'Hide edge fade';
      output.textContent = hidden
        ? 'Edge fade hidden — content meets a hard crop line at the scrollport edges.'
        : `Fade: ${sizeInput.value}px ${styleSelect.value}. Scroll the reader to compare edge legibility.`;
    };

    const onToggle = () => {
      hidden = !hidden;
      update();
    };

    sizeInput.addEventListener('input', update);
    styleSelect.addEventListener('change', update);
    toggleButton.addEventListener('click', onToggle);
    update();

    cleanups.push(() => {
      sizeInput.removeEventListener('input', update);
      styleSelect.removeEventListener('change', update);
      toggleButton.removeEventListener('click', onToggle);
    });
  });

  return () => cleanups.forEach((cleanup) => cleanup());
}
