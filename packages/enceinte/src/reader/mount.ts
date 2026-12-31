import { preserveState } from '../composition/preserve-state.js';
import type { ReaderMode } from './spreads.js';

interface SpreadMount {
  row: HTMLDivElement;
  firstIndex: number;
  secondIndex: number;
  first: HTMLElement;
  second: HTMLElement;
  secondParent: Node;
  secondNext: Node | null;
}

export function mountStages(root: HTMLElement, stages: HTMLElement[], spreads: readonly (readonly number[])[]) {
  const entries = preserveState(root, () => stages.map((stage) => {
    const wrapper = root.ownerDocument.createElement('div');
    wrapper.className = 'enc-stage-slot';
    wrapper.dataset.encGenerated = 'stage-slot';
    const style = stage.getAttribute('style');
    const inlinePadLeft = stage.style.getPropertyValue('padding-left');
    const inlinePadLeftPrio = stage.style.getPropertyPriority('padding-left');
    const inlinePadRight = stage.style.getPropertyValue('padding-right');
    const inlinePadRightPrio = stage.style.getPropertyPriority('padding-right');
    const spreadSideBefore = stage.getAttribute('data-enc-spread-side');
    stage.before(wrapper);
    wrapper.append(stage);
    return {
      stage,
      wrapper,
      style,
      inlinePadLeft,
      inlinePadLeftPrio,
      inlinePadRight,
      inlinePadRightPrio,
      spreadSideBefore,
    };
  }));

  // Active synthetic 2-page spread rows (1 in spread mode, all pairs in continuous-spread mode).
  const spreadMounts: SpreadMount[] = [];
  const unmountSpreadRows = () => {
    while (spreadMounts.length > 0) {
      const { row, first, second, secondParent, secondNext } = spreadMounts.pop()!;
      secondParent.insertBefore(second, secondNext);
      row.replaceWith(first);
    }
  };

  const syncSpreadRows = (mode: ReaderMode, visibleIndices: readonly number[]) => {
    const targetPairs: readonly (readonly number[])[] = mode === 'spread' && visibleIndices.length === 2
      ? [visibleIndices]
      : mode === 'continuous-spread'
        ? spreads.filter(pair => pair.length === 2)
        : [];
    const unchanged = targetPairs.length === spreadMounts.length
      && targetPairs.every((pair, idx) =>
        spreadMounts[idx]!.firstIndex === pair[0] && spreadMounts[idx]!.secondIndex === pair[1]);
    if (unchanged) return;
    preserveState(root, () => {
      unmountSpreadRows();
      for (const pair of targetPairs) {
        const firstIndex = pair[0]!;
        const secondIndex = pair[1]!;
        const first = entries[firstIndex]!.wrapper;
        const second = entries[secondIndex]!.wrapper;
        const row = root.ownerDocument.createElement('div');
        row.className = 'enc-spread-row';
        row.dataset.encGenerated = 'spread-row';
        const secondParent = second.parentNode!;
        const secondNext = second.nextSibling;
        first.before(row);
        row.append(first, second);
        spreadMounts.push({ row, firstIndex, secondIndex, first, second, secondParent, secondNext });
      }
    });
  };

  const restoreStages = () => {
    for (const { stage, wrapper, style, spreadSideBefore } of entries) {
      // Set the attribute first to flush any pending CSSOM serialization.
      stage.setAttribute('style', style ?? '');
      if (style === null) stage.removeAttribute('style');
      if (spreadSideBefore === null) stage.removeAttribute('data-enc-spread-side');
      else stage.setAttribute('data-enc-spread-side', spreadSideBefore);
      wrapper.replaceWith(stage);
    }
  };

  return { entries, spreadMounts, syncSpreadRows, unmountSpreadRows, restoreStages };
}

export type StageMounts = ReturnType<typeof mountStages>;
