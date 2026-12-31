import 'enceinte/style.css';
import { createReader } from 'enceinte';
import type { CompositionWarningDetail, EffectEventDetail } from 'enceinte';

export { createReader };

export const warnings: { reason: string; id: string }[] = [];
export const effectEvents: { id: string; effect: string; trigger: string }[] = [];
export const videoCalls: ('play' | 'pause')[] = [];

const root = document.querySelector<HTMLElement>('#fx-reader');
const video = document.querySelector<HTMLVideoElement>('#fx-video');

if (video) {
  let playing = false;
  Object.defineProperty(video, 'paused', {
    configurable: true,
    get: () => !playing,
  });
  video.play = () => {
    playing = true;
    videoCalls.push('play');
    return Promise.resolve();
  };
  video.pause = () => {
    playing = false;
    videoCalls.push('pause');
  };
}

root?.addEventListener('enc:composition-warning', (event) => {
  const detail = (event as CustomEvent<CompositionWarningDetail>).detail;
  warnings.push({ reason: detail.reason, id: detail.element.id });
});

root?.addEventListener('enc:effect-enter', (event) => {
  const detail = (event as CustomEvent<EffectEventDetail>).detail;
  effectEvents.push({ id: detail.element.id, effect: detail.effect, trigger: detail.trigger });
});

export const reader = createReader(root);
