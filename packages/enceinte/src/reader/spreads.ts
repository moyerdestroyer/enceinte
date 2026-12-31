import type { StageInfo } from '../composition/stages.js';

export const readerModes = ['continuous', 'continuous-spread', 'page', 'spread', 'panel'] as const;
export type ReaderMode = typeof readerModes[number];

export const readingDirections = ['ltr', 'rtl'] as const;
export type ReadingDirection = typeof readingDirections[number];

export type SpreadStage = Pick<StageInfo, 'index' | 'kind' | 'placement'> & {
  /**
   * Whether this stage is the immediately following DOM sibling of the previous stage.
   * Only adjacent siblings may pair, so stages separated by prose interludes, grouping
   * sections or container boundaries never reparent across containers. Defaults to true.
   */
  readonly adjacent?: boolean;
};

/**
 * Group stages into synthetic or true spread tuples (stage indices in reading order).
 * Covers, authored spreads, standalone/center stages never pair. Explicit left/right
 * placements respect reading direction (LTR pairs [left, right]; RTL pairs [right, left]).
 * Synthetic pairs additionally require `adjacent !== false` on the second stage.
 */
export function buildSpreads(
  stages: readonly SpreadStage[],
  direction: ReadingDirection = 'ltr',
): readonly (readonly number[])[] {
  const firstSlot = direction === 'ltr' ? 'left' : 'right';
  const secondSlot = direction === 'ltr' ? 'right' : 'left';
  const groups: number[][] = [];
  let pending: number | null = null;

  const flush = () => {
    if (pending !== null) {
      groups.push([pending]);
      pending = null;
    }
  };

  for (const stage of stages) {
    if (stage.kind === 'spread' || stage.placement === 'standalone' || stage.placement === 'center') {
      flush();
      groups.push([stage.index]);
      continue;
    }
    if (stage.placement === firstSlot) {
      flush();
      pending = stage.index;
      continue;
    }
    if (stage.placement === secondSlot) {
      if (pending !== null && stage.adjacent !== false) {
        groups.push([pending, stage.index]);
        pending = null;
      } else {
        flush();
        groups.push([stage.index]);
      }
      continue;
    }
    // Auto placement pairs with a pending adjacent first-slot stage, or opens a new pair.
    if (pending !== null && stage.adjacent !== false) {
      groups.push([pending, stage.index]);
      pending = null;
    } else {
      flush();
      pending = stage.index;
    }
  }
  flush();
  return Object.freeze(groups.map((group) => Object.freeze(group)));
}

export function findSpreadIndex(spreads: readonly (readonly number[])[], stageIndex: number): number {
  const found = spreads.findIndex((group) => group.includes(stageIndex));
  return found >= 0 ? found : 0;
}
