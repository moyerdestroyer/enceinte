import { createReader } from 'enceinte';
import 'enceinte/style.css';
import '../styles/docs.scss';
import '../styles/labs.scss';
import '../styles/anatomy.scss';
import '../styles/rows.scss';
import '../styles/composition.scss';
import '../styles/cuts.scss';
import '../styles/formats.scss';
import '../styles/trim.scss';
import '../styles/artwork.scss';
import '../styles/pages.scss';
import '../styles/origin.scss';
import '../styles/appearance.scss';
import '../styles/balloon-shapes.scss';
import '../styles/tails.scss';
import '../styles/compound.scss';
import '../styles/reader-modes.scss';
import '../styles/effects-study.scss';
import '../styles/hover-study.scss';
import { initializeBalloonShapeStudies } from './balloon-shapes';
import { initializeTailStudies } from './tails';
import { initializeCompoundStudies } from './compound';
import { initializeReaderModeStudies } from './reader-modes';
import { initializeEffectsStudies } from './effects-study';
import { initializeHoverStudy } from './hover-study';
import { initializeAppearanceStudies } from './appearance';
import { initializeLabs } from './labs';
import { initializeRowStudies } from './rows';
import { initializeCompositionStudies } from './composition';
import { initializeCutsStudies } from './cuts';
import { initializeTrimStudies } from './trim';
import { initializeArtworkStudies } from './artwork';
import { initializeReferenceSearch } from './reference-search';

const readers = new Map<HTMLElement, ReturnType<typeof createReader>>();
document.querySelectorAll<HTMLElement>('.enc-reader').forEach((root) => {
  if (!root.closest('#inspector-preview') && !root.matches('[data-fitting-reader]')) {
    readers.set(root, createReader(root));
  }
});
const destroyLabs = initializeLabs(readers);
const destroyRows = initializeRowStudies(readers);
const destroyComposition = initializeCompositionStudies(readers);
const destroyCuts = initializeCutsStudies(readers);
const destroyAppearance = initializeAppearanceStudies(readers);
const destroyBalloonShapes = initializeBalloonShapeStudies(readers);
const destroyTails = initializeTailStudies(readers);
const destroyCompound = initializeCompoundStudies(readers);
const destroyReaderModes = initializeReaderModeStudies(readers);
const destroyEffectsStudies = initializeEffectsStudies(readers);
const destroyHoverStudy = initializeHoverStudy(readers);
const destroyTrim = initializeTrimStudies(readers);
const destroyArtwork = initializeArtworkStudies(readers);
const destroyReference = initializeReferenceSearch();

// Experimental edge fade on the homepage origin comic: reveal each viewport
// edge gradient only while more comic lies beyond that edge. Decorative only;
// without JavaScript the page reads normally with no fades.
const originReader = document.querySelector<HTMLElement>('.origin-reader');
const originFadeTop = document.querySelector<HTMLElement>('.origin-edge-fade--top');
const originFadeBottom = document.querySelector<HTMLElement>('.origin-edge-fade--bottom');
let destroyOriginFade = () => {};
if (originReader && originFadeTop && originFadeBottom) {
  const still = originReader.querySelector<HTMLSourceElement>('#origin-butterfly source');
  const originalMedia = still?.media;
  const syncButterfly = () => {
    if (still && originalMedia) still.media = originReader.dataset.encMotion === 'reduced' ? 'all' : originalMedia;
  };
  const motionObserver = new MutationObserver(syncButterfly);
  motionObserver.observe(originReader, { attributes: true, attributeFilter: ['data-enc-motion'] });
  syncButterfly();
  const threshold = 24;
  let fadeFrame = 0;
  const updateFade = () => {
    fadeFrame = 0;
    const rect = originReader.getBoundingClientRect();
    originFadeTop.classList.toggle('origin-edge-fade--visible', rect.top < -threshold && rect.bottom > 0);
    originFadeBottom.classList.toggle(
      'origin-edge-fade--visible',
      rect.bottom > window.innerHeight + threshold && rect.top < window.innerHeight,
    );
  };
  const scheduleFade = () => {
    if (!fadeFrame) fadeFrame = window.requestAnimationFrame(updateFade);
  };
  window.addEventListener('scroll', scheduleFade, { passive: true });
  window.addEventListener('resize', scheduleFade, { passive: true });
  updateFade();
  destroyOriginFade = () => {
    motionObserver.disconnect();
    if (still && originalMedia) still.media = originalMedia;
    window.cancelAnimationFrame(fadeFrame);
    window.removeEventListener('scroll', scheduleFade);
    window.removeEventListener('resize', scheduleFade);
  };
}
let disposed = false;
let destroyFitting: () => void = () => {};
// Keep the optional text engine and its study CSS off unrelated documentation routes.
if (document.querySelector('[data-fitting-study]')) {
  void import('./lettering-fitting').then(({ initializeLetteringFitting }) => {
    if (!disposed) destroyFitting = initializeLetteringFitting(readers);
  });
}
if (import.meta.hot) import.meta.hot.dispose(() => {
  disposed = true;
  destroyOriginFade();
  destroyFitting();
  destroyLabs();
  destroyRows();
  destroyComposition();
  destroyCuts();
  destroyAppearance();
  destroyBalloonShapes();
  destroyTails();
  destroyCompound();
  destroyReaderModes();
  destroyEffectsStudies();
  destroyHoverStudy();
  destroyTrim();
  destroyArtwork();
  destroyReference();
  readers.forEach((reader) => reader.destroy());
});
