export { computeScale, fitScale, readerZoomPresets } from './geometry/scale.js';
export { createReader } from './reader/create-reader.js';
export { buildSpreads, readerModes, readingDirections } from './reader/spreads.js';
export { pageTypes, pagePlacements } from './composition/stages.js';
export {
  atmospherePresets,
  computeParallaxShift,
  effectPresets,
  effectTriggers,
  motionPreferences,
} from './effects/presets.js';
export { videoPlayPolicies } from './media/presets.js';
export type { ReaderZoom, ReaderZoomPreset } from './geometry/scale.js';
export type { ReaderMode, ReadingDirection, SpreadStage } from './reader/spreads.js';
export type {
  Reader,
  ReaderOptions,
  ReaderPageEventDetail,
  ReaderPosition,
  ReaderPositionEventDetail,
  ReaderPositionTarget,
  ReaderReadyEventDetail,
} from './reader/create-reader.js';
export type { PageType, PagePlacement, StageInfo } from './composition/stages.js';
export type { CompositionWarningDetail, CompositionWarningReason } from './composition/warnings.js';
export type {
  AtmospherePreset,
  EffectEventDetail,
  EffectPreset,
  EffectTrigger,
  MotionPreference,
} from './effects/presets.js';
export type { VideoPlayPolicy } from './media/presets.js';
