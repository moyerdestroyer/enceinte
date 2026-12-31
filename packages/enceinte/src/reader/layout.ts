import { computeScale, isElongatedStage, type ReaderZoom } from '../geometry/scale.js';
import type { Composition } from '../composition/model.js';
import type { StageMounts } from './mount.js';
import { computePanelFocus } from './panel-view.js';
import type { ReaderMode, ReadingDirection } from './spreads.js';

const padYOf = (style: CSSStyleDeclaration) =>
  (Number.parseFloat(style.paddingTop) || 0) + (Number.parseFloat(style.paddingBottom) || 0);

interface LayoutOptions extends Pick<StageMounts, 'entries' | 'spreadMounts'> {
  root: HTMLElement;
  visibleIndices: readonly number[];
  visibleSet: Set<number>;
  direction: ReadingDirection;
  designWidth: number;
  zoom: ReaderZoom;
  mode: ReaderMode;
  printing: boolean;
  activeStageIndex: number;
  hasPairedSpreads: boolean;
  hasSpread: boolean;
  stageScales: Map<number, number>;
  cuts: { refresh(direction: ReadingDirection): void };
  enhance: () => void;
  panelFocus?: { panel: HTMLElement | undefined; model: Composition } | undefined;
}

function composeStages({ root, entries, spreadMounts, visibleIndices, visibleSet, direction, designWidth, cuts }: LayoutOptions) {
  const win = root.ownerDocument.defaultView!;
  // Prepare unscaled authored widths, mirrored spread spine/outer margins, stage mat
  // backgrounds and resolved stage padding tokens before resolving planar cuts and offsetHeight.
  const pairedLeftSet = new Set<number>();
  const pairedRightSet = new Set<number>();
  for (const mount of spreadMounts) {
    pairedLeftSet.add(direction === 'ltr' ? mount.firstIndex : mount.secondIndex);
    pairedRightSet.add(direction === 'ltr' ? mount.secondIndex : mount.firstIndex);
  }
  for (let idx = 0; idx < entries.length; idx++) {
    if (!visibleSet.has(idx)) {
      const hiddenEntry = entries[idx]!;
      if (hiddenEntry.spreadSideBefore === null) hiddenEntry.stage.removeAttribute('data-enc-spread-side');
      else hiddenEntry.stage.setAttribute('data-enc-spread-side', hiddenEntry.spreadSideBefore);
    }
  }
  for (const i of visibleIndices) {
    const entry = entries[i]!;
    const { stage } = entry;
    const isSpreadStage = stage.matches('.enc-spread');
    const width = designWidth * (isSpreadStage ? 2 : 1);
    stage.style.width = `${width}px`;
    // Reset inline padding-left/right to authored state before reading margin tokens.
    if (entry.inlinePadLeft) stage.style.setProperty('padding-left', entry.inlinePadLeft, entry.inlinePadLeftPrio);
    else stage.style.removeProperty('padding-left');
    if (entry.inlinePadRight) stage.style.setProperty('padding-right', entry.inlinePadRight, entry.inlinePadRightPrio);
    else stage.style.removeProperty('padding-right');
    const isPairedLeft = pairedLeftSet.has(i);
    const isPairedRight = pairedRightSet.has(i);
    if (isPairedLeft) {
      stage.setAttribute('data-enc-spread-side', 'left');
    } else if (isPairedRight) {
      stage.setAttribute('data-enc-spread-side', 'right');
    } else if (entry.spreadSideBefore === null) {
      stage.removeAttribute('data-enc-spread-side');
    } else {
      stage.setAttribute('data-enc-spread-side', entry.spreadSideBefore);
    }
  }
  // Batch computed-style and geometry reads before mutating the next layer.
  const margins = visibleIndices.map(i => {
    const { stage } = entries[i]!;
    const stageStyle = win.getComputedStyle(stage);
    const marginInner = stageStyle.getPropertyValue('--enc-page-margin-inner').trim();
    const marginOuter = stageStyle.getPropertyValue('--enc-page-margin-outer').trim();
    const stageBg = stageStyle.getPropertyValue('--enc-stage-bg').trim();
    return { i, marginInner, marginOuter, stageBg };
  });
  for (const { i, marginInner, marginOuter, stageBg } of margins) {
    const { stage, wrapper } = entries[i]!;
    if (stageBg) wrapper.style.background = stageBg;
    else wrapper.style.removeProperty('background');
    if (pairedLeftSet.has(i)) {
      if (marginOuter) stage.style.paddingLeft = marginOuter;
      if (marginInner) stage.style.paddingRight = marginInner;
    } else if (pairedRightSet.has(i)) {
      if (marginInner) stage.style.paddingLeft = marginInner;
      if (marginOuter) stage.style.paddingRight = marginOuter;
    } else if (stage.matches('.enc-spread') && marginOuter) {
      stage.style.paddingLeft = marginOuter;
      stage.style.paddingRight = marginOuter;
    }
  }
  const padding = visibleIndices.map(i => {
    const { stage } = entries[i]!;
    const { paddingTop, paddingRight, paddingBottom, paddingLeft } = win.getComputedStyle(stage);
    return { stage, paddingTop, paddingRight, paddingBottom, paddingLeft };
  });
  for (const { stage, paddingTop, paddingRight, paddingBottom, paddingLeft } of padding) {
    stage.style.setProperty('--_enc-stage-pad-top', paddingTop);
    stage.style.setProperty('--_enc-stage-pad-right', paddingRight);
    stage.style.setProperty('--_enc-stage-pad-bottom', paddingBottom);
    stage.style.setProperty('--_enc-stage-pad-left', paddingLeft);
  }
  cuts.refresh(direction);
}

export function layoutStages(options: LayoutOptions, presentationOnly = false) {
  const {
    root, entries, spreadMounts, visibleIndices, direction, designWidth,
    zoom, mode, printing, activeStageIndex, hasPairedSpreads, hasSpread, stageScales, panelFocus,
  } = options;
  const win = root.ownerDocument.defaultView!;
  const rootStyle = win.getComputedStyle(root);
  const padX = (Number.parseFloat(rootStyle.paddingLeft) || 0) + (Number.parseFloat(rootStyle.paddingRight) || 0);
  const padY = padYOf(rootStyle);
  // Only probe root height containment when fit-composition actually needs availableHeight.
  // getComputedStyle().height reports used pixels, never "auto", so size containment distinguishes
  // an explicit height from an auto-height container.
  let availableHeight = win.innerHeight;
  if (zoom === 'fit-composition' || panelFocus) {
    const explicitHeight = (() => {
      const styleBefore = root.getAttribute('style');
      root.style.setProperty('contain', 'size');
      const collapsed = root.clientHeight;
      // Flush pending CSSOM serialization before removing an originally absent style attribute.
      root.setAttribute('style', styleBefore ?? '');
      if (styleBefore === null) root.removeAttribute('style');
      return collapsed > padY + 1;
    })();
    const maxHeight = Number.parseFloat(rootStyle.maxHeight);
    const hasMaxHeight = rootStyle.maxHeight !== 'none' && Number.isFinite(maxHeight) && maxHeight > 0;
    if (explicitHeight && root.clientHeight > 0) {
      availableHeight = Math.max(0, root.clientHeight - padY);
    } else if (hasMaxHeight) {
      const borderY = (Number.parseFloat(rootStyle.borderTopWidth) || 0)
        + (Number.parseFloat(rootStyle.borderBottomWidth) || 0);
      const innerMax = rootStyle.boxSizing === 'border-box' ? maxHeight - borderY : maxHeight;
      availableHeight = Math.max(0, innerMax - padY);
    } else {
      const rect = root.getBoundingClientRect();
      const topChrome = Number.parseFloat(rootStyle.scrollMarginTop) ||
        (rect.top > 0 && rect.top < win.innerHeight * 0.4 ? rect.top : 0);
      availableHeight = panelFocus
        ? Math.max(240, (win.innerHeight - topChrome) * 0.85)
        : Math.max(240, win.innerHeight - topChrome - padY - 12);
    }
  }
  const availableWidth = Math.max(0, root.clientWidth - padX);
  const isSpreadMode = !printing && (mode === 'spread' || mode === 'continuous-spread');
  // Clear any previous narrow-container fallback before reading the authored gap.
  for (const { row } of spreadMounts) row.style.removeProperty('column-gap');
  const firstRowStyle = spreadMounts[0] ? win.getComputedStyle(spreadMounts[0].row) : null;
  const requestedGap = firstRowStyle
    ? Number.parseFloat(firstRowStyle.columnGap) || 0
    : (isSpreadMode && hasPairedSpreads ? Number.parseFloat(rootStyle.getPropertyValue('--enc-spread-gap')) || 0 : 0);
  const spreadGap = requestedGap >= availableWidth ? 0 : requestedGap;
  if (spreadGap !== requestedGap) {
    for (const { row } of spreadMounts) row.style.columnGap = '0px';
  }
  if (!presentationOnly) {
    composeStages(options);
    options.enhance();
  }
  const heights = visibleIndices.map(i => entries[i]!.stage.offsetHeight);
  stageScales.clear();

  if (panelFocus && visibleIndices.length === 1) {
    const i = visibleIndices[0]!;
    const { stage, wrapper } = entries[i]!;
    const width = designWidth * (stage.matches('.enc-spread') ? 2 : 1);
    const focus = computePanelFocus(
      stage, panelFocus.panel, panelFocus.model, width, heights[0]!, availableWidth, availableHeight,
    );
    stage.style.transformOrigin = 'top left';
    stage.style.transform = `translate(${-focus.x * focus.scale}px, ${-focus.y * focus.scale}px) scale(${focus.scale})`;
    wrapper.style.width = `${focus.width * focus.scale}px`;
    wrapper.style.height = `${focus.height * focus.scale}px`;
    stageScales.set(i, focus.scale);
    return focus.scale;
  }

  // Spread modes keep one consistent 2-page book scale across paired rows, covers and wide spreads.
  if (isSpreadMode) {
    let refHeight = 0;
    for (const [index, i] of visibleIndices.entries()) {
      const stageWidth = designWidth * (entries[i]!.stage.matches('.enc-spread') ? 2 : 1);
      const stageHeight = heights[index]!;
      if (!isElongatedStage(stageWidth, stageHeight)) {
        refHeight = Math.max(refHeight, stageHeight);
      }
    }
    const refWidth = designWidth * (hasPairedSpreads || hasSpread ? 2 : 1);
    const currentScale = computeScale(zoom, Math.max(0, availableWidth - spreadGap), availableHeight, refWidth, refHeight);
    const directions = spreadMounts.map(mount => win.getComputedStyle(mount.row).direction);
    for (const [index, mount] of spreadMounts.entries()) {
      // Flex follows text direction. Overflow must extend toward the root's scrollable edge.
      mount.row.style.flexDirection = directions[index] === direction ? 'row' : 'row-reverse';
      mount.row.style.justifyContent = refWidth * currentScale + spreadGap > availableWidth
        ? (rootStyle.direction === 'rtl' ? 'right' : 'left') : 'center';
      if (mount.first.style.background && mount.first.style.background === mount.second.style.background) {
        mount.row.style.background = mount.first.style.background;
      } else {
        mount.row.style.removeProperty('background');
      }
    }
    for (const [index, i] of visibleIndices.entries()) {
      const { stage, wrapper } = entries[i]!;
      const width = designWidth * (stage.matches('.enc-spread') ? 2 : 1);
      stage.style.transformOrigin = 'top left';
      stage.style.transform = `scale(${currentScale})`;
      wrapper.style.width = `${width * currentScale}px`;
      wrapper.style.height = `${heights[index]! * currentScale}px`;
      stageScales.set(i, currentScale);
    }
    return currentScale;
  }

  // Continuous and single-page modes fit each stage cleanly to the available width independently.
  let activeScale = computeScale(zoom, availableWidth, availableHeight, designWidth, 0);
  for (const [index, i] of visibleIndices.entries()) {
    const { stage, wrapper } = entries[i]!;
    const width = designWidth * (stage.matches('.enc-spread') ? 2 : 1);
    const height = heights[index]!;
    const stageScale = computeScale(zoom, availableWidth, availableHeight, width, height);
    stage.style.transformOrigin = 'top left';
    stage.style.transform = `scale(${stageScale})`;
    wrapper.style.width = `${width * stageScale}px`;
    wrapper.style.height = `${height * stageScale}px`;
    stageScales.set(i, stageScale);
    if (i === activeStageIndex) activeScale = stageScale;
  }
  return activeScale;
}
