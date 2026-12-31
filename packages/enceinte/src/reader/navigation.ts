import { clamp01 } from './position.js';
import type { StageInfo } from '../composition/stages.js';
import type { ReaderPosition, ReaderPositionTarget } from './create-reader.js';
import type { StageMounts } from './mount.js';
import { findSpreadIndex, type ReaderMode } from './spreads.js';

export function createNavigation(
  sequence: HTMLElement[], entries: StageMounts['entries'], stageInfos: readonly StageInfo[],
  spreads: readonly (readonly number[])[], mode: () => ReaderMode,
) {
  const paired = () => mode() === 'spread' || mode() === 'continuous-spread';
  // Public stage and spread indices stay independent of intervening prose.
  const stageStops: number[] = [];
  const prose: HTMLElement[] = [];
  const stops = sequence.map((element, index) => {
    if (!element.matches('.enc-page, .enc-spread')) {
      const proseIndex = prose.push(element) - 1;
      const number = element.dataset.encNumber?.trim() || null;
      return { element, id: element.id || null, number, stageIndex: -1, proseIndex };
    }
    const stageIndex = stageStops.push(index) - 1;
    return { element: entries[stageIndex]!.wrapper, id: stageInfos[stageIndex]!.id, number: stageInfos[stageIndex]!.number, stageIndex };
  });

  const resolveTarget = (target: string | number | ReaderPositionTarget) => {
    const request = typeof target === 'string' ? { pageId: target }
      : typeof target === 'number' ? { stageIndex: target } : target;
    if (!request || (request.pageId !== undefined && request.stageIndex !== undefined)) return null;
    if (request.pageId !== undefined && typeof request.pageId !== 'string') return null;
    if (request.stageIndex !== undefined && !Number.isInteger(request.stageIndex)) return null;
    const index = request.pageId !== undefined
      ? stops.findIndex(stop => stop.id === request.pageId)
      : request.stageIndex !== undefined ? stageStops[request.stageIndex] : undefined;
    if (index === undefined || index < 0) return null;
    return { index, offsetY: clamp01(request.offsetY ?? 0) };
  };

  const pairBoundary = (index: number, edge: 'first' | 'last') => {
    const { stageIndex } = stops[index]!;
    if (!paired() || stageIndex < 0) return index;
    const pair = spreads[findSpreadIndex(spreads, stageIndex)]!;
    return stageStops[edge === 'first' ? pair[0]! : pair.at(-1)!]!;
  };

  const makePosition = (
    index: number,
    offsetY: number,
    panel?: { index: number; count: number },
  ): ReaderPosition => {
    const { id, number, stageIndex, proseIndex } = stops[index]!;
    const first = pairBoundary(index, 'first');
    const last = pairBoundary(index, 'last');
    const currentMode = mode();
    const isPaged = currentMode !== 'continuous' && currentMode !== 'continuous-spread';
    const pairIndices = paired() && stageIndex >= 0
      ? spreads[findSpreadIndex(spreads, stageIndex)]!
      : stageIndex >= 0 ? [stageIndex] : [];
    const visibleIds = pairIndices.length > 0
      ? pairIndices.map(i => stageInfos[i]!.id)
      : [id];
    const visibleNumbers = pairIndices.length > 0
      ? pairIndices.map(i => stageInfos[i]!.number)
      : [number];
    const hasPanel = panel !== undefined && stageIndex >= 0;
    return Object.freeze({
      pageId: id,
      stageIndex,
      stopIndex: index,
      stopCount: stops.length,
      visibleIds: Object.freeze(visibleIds),
      visibleNumbers: Object.freeze(visibleNumbers),
      visibleStageIndices: Object.freeze([...pairIndices]),
      isPaged,
      canPrevious: hasPanel ? panel.index > 0 || first > 0 : first > 0,
      canNext: hasPanel ? panel.index < panel.count - 1 || last < stops.length - 1 : last < stops.length - 1,
      offsetY: clamp01(offsetY),
      ...(proseIndex === undefined ? {} : { proseIndex }),
      ...(hasPanel ? { panelIndex: panel.index, panelCount: panel.count } : {}),
    });
  };

  return { stops, prose, resolveTarget, pairBoundary, makePosition };
}
