import { createViewport } from './position.js';
import { layoutStages } from './layout.js';
import { createNavigation } from './navigation.js';
import { mountStages } from './mount.js';
import { stagePanels } from './panel-view.js';
import { formatReaderHash, parseReaderHash, pushReaderHash } from './history.js';
import { parseReaderZoom } from '../geometry/scale.js';
import type { ReaderZoom } from '../geometry/scale.js';
import { decorateBalloons } from '../lettering/decorate.js';
import { enhanceCuts } from '../composition/cuts.js';
import { enhanceComposition } from '../composition/enhance.js';
import { indexComposition, type Composition } from '../composition/model.js';
import { preserveState } from '../composition/preserve-state.js';
import { normalizeBreakouts } from '../composition/breakout.js';
import { describeStage } from '../composition/stages.js';
import type { StageInfo, StageWarning } from '../composition/stages.js';
import { createWarningReporter } from '../composition/warnings.js';
import type { CompositionWarningDetail } from '../composition/warnings.js';
import { enhanceEffects } from '../effects/controller.js';
import { parseMotionPreference } from '../effects/presets.js';
import type { MotionPreference } from '../effects/presets.js';
import {
  buildSpreads,
  findSpreadIndex,
  readerModes,
  readingDirections,
} from './spreads.js';
import type { ReaderMode, ReadingDirection } from './spreads.js';

export interface ReaderPosition {
  readonly pageId: string | null;
  /** Index into stages, or -1 while reading standalone prose. */
  readonly stageIndex: number;
  /** Zero-based standalone prose ordinal, present only while reading prose. */
  readonly proseIndex?: number;
  /** Zero-based index across all reading stops (stages and standalone prose) in document order. */
  readonly stopIndex: number;
  /** Total number of reading stops (stages and standalone prose) in document order. */
  readonly stopCount: number;
  /** IDs of reading stops currently presented together (1 in page/prose/continuous, 1–2 in either spread mode). */
  readonly visibleIds: readonly (string | null)[];
  /** Authored `data-enc-number` labels for the visible reading stops in presentation order (null when unnumbered). */
  readonly visibleNumbers: readonly (string | null)[];
  /** Zero-based comic stage indices currently presented together (empty on standalone prose). */
  readonly visibleStageIndices: readonly number[];
  /** True in paged presentation modes (`page`, `spread`, `panel`), false in `continuous` and `continuous-spread`. */
  readonly isPaged: boolean;
  /** Whether previous() can move to an earlier reading stop. */
  readonly canPrevious: boolean;
  /** Whether next() can move to a later reading stop. */
  readonly canNext: boolean;
  /** Normalized 0–1 vertical progress within the active reading stop. */
  readonly offsetY: number;
  /** Zero-based panel index within the active comic stage in panel mode. */
  readonly panelIndex?: number;
  /** Total panel count on the active comic stage in panel mode. */
  readonly panelCount?: number;
}

export type ReaderPositionTarget = (
  | { pageId: string; stageIndex?: never }
  | { stageIndex: number; pageId?: never }
) & { offsetY?: number | undefined };

export interface ReaderOptions {
  mode?: ReaderMode | undefined;
  zoom?: ReaderZoom | undefined;
  initialStage?: string | number | undefined;
  /** Scoped keyboard page turning in page/spread modes when focus is inside the reader. Continuous mode keeps native scrolling. Defaults to true. */
  keyboard?: boolean | undefined;
  /** Opt-in URL hash sync and history back/forward restoration. Defaults to false. */
  hash?: boolean | undefined;
  /** Motion preference ('auto' respects prefers-reduced-motion; 'reduced' disables motion). */
  motion?: MotionPreference | undefined;
}

export interface ReaderReadyEventDetail {
  readonly reader: Reader;
}

export interface ReaderPageEventDetail {
  readonly position: ReaderPosition;
  readonly previous: ReaderPosition | null;
  readonly stage: StageInfo;
}

export interface ReaderPositionEventDetail {
  readonly position: ReaderPosition;
  readonly previous: ReaderPosition | null;
  readonly mode: ReaderMode;
  readonly zoom: ReaderZoom;
}

export interface Reader {
  /** Authored stage metadata in document order. */
  readonly stages: readonly StageInfo[];
  /** Authored reading direction (independent of text bidi). */
  readonly direction: ReadingDirection;
  /** Current presentation mode. */
  readonly mode: ReaderMode;
  /** Current zoom preset or explicit numeric factor. */
  readonly zoom: ReaderZoom;
  /** Current computed display scale applied to active stages. */
  readonly scale: number;
  /** Current reading position snapshot. */
  readonly position: ReaderPosition;
  /** Resolved synthetic and true spread pairings as reading-order stage index tuples. */
  readonly spreads: readonly (readonly number[])[];
  /** Effective motion preference ('auto' or 'reduced'). */
  readonly motion: MotionPreference;
  /** Advance one reading stop (a stage, pair or standalone prose section). Returns true if position changed. */
  next(): boolean;
  /** Return to the previous reading stop. Returns true if position changed. */
  previous(): boolean;
  /** Navigate directly to a stage or standalone prose ID, 0-based stage index, or position target. */
  goTo(target: string | number | ReaderPositionTarget): boolean;
  /** Switch between continuous, page and spread modes while preserving reading location. */
  setMode(mode: ReaderMode): void;
  /** Change display scaling preset or explicit numeric zoom factor. */
  setZoom(zoom: ReaderZoom): void;
  /** Switch motion preference between 'auto' (honors OS reduced-motion) and 'reduced'. */
  setMotion(motion: MotionPreference): void;
  /** Trigger or replay a [data-enc-effect] element inside this reader. */
  triggerEffect(element: Element): boolean;
  /** Refresh authored dimensions and balloon shape/voice choices. Safe after destroy. */
  refresh(): void;
  /** Release observers and restore the original stages and styles. Idempotent. */
  destroy(): void;
}

const readers = new WeakMap<HTMLElement, Reader>();
function isEditable(target: EventTarget | null, win: Window & typeof globalThis): boolean {
  if (!(target instanceof win.HTMLElement)) return false;
  if (target.isContentEditable) return true;
  return ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}

function isInsideScrollableDescendant(
  target: EventTarget | null,
  root: HTMLElement,
  win: Window & typeof globalThis,
): boolean {
  if (!(target instanceof win.HTMLElement)) return false;
  let current: HTMLElement | null = target;
  while (current && current !== root) {
    const style = win.getComputedStyle(current);
    const scrollsY = (style.overflowY === 'auto' || style.overflowY === 'scroll')
      && current.scrollHeight > current.clientHeight + 1;
    const scrollsX = (style.overflowX === 'auto' || style.overflowX === 'scroll')
      && current.scrollWidth > current.clientWidth + 1;
    if (scrollsY || scrollsX) return true;
    current = current.parentElement;
  }
  return false;
}

/** Enhancement of one static, authored book across continuous, page and spread modes. */
export function createReader(root: Element | null, options: ReaderOptions = {}): Reader {
  const view = root?.ownerDocument.defaultView;
  if (!root || !view || !(root instanceof view.HTMLElement) || !root.matches('.enc-reader')) {
    throw new TypeError('Enceinte: pass an .enc-reader HTMLElement to createReader().');
  }
  const existing = readers.get(root);
  if (existing) return existing;

  const books = [...root.querySelectorAll<HTMLElement>('.enc-book')]
    .filter((book) => book.closest('.enc-reader') === root);
  const book = books[0];
  if (books.length !== 1 || !book) {
    throw new Error('Enceinte: each reader must contain exactly one .enc-book.');
  }
  const win = view;
  const readWidth = () => {
    const raw = win.getComputedStyle(book).getPropertyValue('--enc-design-width').trim();
    if (!/^\d+(?:\.\d+)?px$/.test(raw) || Number.parseFloat(raw) <= 0) {
      throw new Error('Enceinte: declare a positive --enc-design-width in px on .enc-book.');
    }
    return Number.parseFloat(raw);
  };
  let designWidth = readWidth();
  // Snapshot document order before enhancement reparents the comic stages.
  const sequence = [...book.querySelectorAll<HTMLElement>('.enc-page, .enc-spread, .enc-prose')]
    .filter(element => element.closest('.enc-book') === book
      && (element.matches('.enc-page, .enc-spread') || !element.parentElement?.closest('.enc-page, .enc-spread, .enc-prose')));
  const stages = sequence.filter(element => element.matches('.enc-page, .enc-spread'));
  if (stages.some((stage) => stage.parentElement?.closest('.enc-page, .enc-spread'))) {
    throw new Error('Enceinte: pages and spreads cannot be nested.');
  }
  if (stages.some(stage => stage.parentElement?.closest('.enc-prose')?.closest('.enc-book') === book)) {
    throw new Error('Enceinte: pages and spreads cannot be nested inside standalone prose.');
  }
  if (sequence.length === 0) {
    throw new Error('Enceinte: the book needs a page, spread or prose section.');
  }

  const rawDirection = (book.dataset.encDirection ?? root.dataset.encDirection)?.trim();
  const direction: ReadingDirection = readingDirections.includes(rawDirection as ReadingDirection)
    ? rawDirection as ReadingDirection : 'ltr';
  const rawMode = (options.mode ?? root.dataset.encMode)?.trim();
  let mode: ReaderMode = readerModes.includes(rawMode as ReaderMode) ? rawMode as ReaderMode : 'continuous';
  let zoom: ReaderZoom = parseReaderZoom(options.zoom ?? root.dataset.encZoom) ?? 'fit-width';
  const keyboardEnabled = options.keyboard !== false;
  const hashEnabled = Boolean(options.hash ?? root.hasAttribute('data-enc-hash'));

  // Wrappers reserve the scaled scroll footprint without copying narrative DOM.
  const described = stages.map((stage, index) => describeStage(stage, index));
  const stageInfos: readonly StageInfo[] = Object.freeze(described.map(({ info }) => info));
  const staticWarnings: StageWarning[] = described.flatMap(({ warnings }) => warnings);
  const stageWarnings = createWarningReporter(root);
  // Synthetic spread rows reparent the second stage beside the first, so only
  // immediately adjacent siblings may pair; anything else (prose interludes,
  // grouping sections, separate containers) forces a standalone slot.
  const spreadStages = stageInfos.map((info, index) => ({
    ...info,
    adjacent: index === 0 || stages[index - 1]!.nextElementSibling === stages[index],
  }));
  const spreads = buildSpreads(spreadStages, direction);

  const { entries, spreadMounts, syncSpreadRows, unmountSpreadRows, restoreStages } = mountStages(root, stages, spreads);

  const { stops, prose, resolveTarget, pairBoundary, makePosition } =
    createNavigation(sequence, entries, stageInfos, spreads, () => mode);

  const hiddenBefore = prose.map(element => element.getAttribute('data-enc-hidden'));
  const enhancedBefore = root.hasAttribute('data-enc-enhanced');
  const modeBefore = root.getAttribute('data-enc-mode');
  const zoomBefore = root.getAttribute('data-enc-zoom');
  const directionBefore = root.getAttribute('data-enc-direction');
  const tabIndexBefore = root.getAttribute('tabindex');
  root.setAttribute('data-enc-enhanced', '');
  root.setAttribute('data-enc-mode', mode);
  root.setAttribute('data-enc-zoom', String(zoom));
  root.setAttribute('data-enc-direction', direction);

  let destroyed = false;
  let frame = 0;
  let scrollFrame = 0;
  let currentScale = 1;
  const stageScales = new Map<number, number>();
  let activeStop = 0;
  let activePanel = 0;
  let lastWidth = root.clientWidth;
  let lastHeight = root.clientHeight;
  const isContinuous = () => mode === 'continuous' || mode === 'continuous-spread';
  const hasPairedSpreads = spreads.some(pair => pair.length === 2);
  const hasSpread = stages.some(stage => stage.matches('.enc-spread'));
  const syncActiveScale = () => {
    const stageIdx = stops[activeStop]!.stageIndex;
    if (stageIdx >= 0 && stageScales.has(stageIdx)) currentScale = stageScales.get(stageIdx)!;
  };

  const panelStateFor = (stopIndex: number) => {
    if (mode !== 'panel') return undefined;
    const stageIdx = stops[stopIndex]!.stageIndex;
    if (stageIdx < 0) return undefined;
    const panels = stagePanels(entries[stageIdx]!.stage);
    const count = Math.max(1, panels.length);
    const index = Math.max(0, Math.min(count - 1, activePanel));
    return { index, count, panel: panels[index] };
  };

  const positionFor = (stopIndex: number, offsetY: number) => {
    const panel = panelStateFor(stopIndex);
    return makePosition(stopIndex, offsetY, panel ? { index: panel.index, count: panel.count } : undefined);
  };

  let currentPosition = positionFor(0, 0);

  const emitTransition = (nextPos: ReaderPosition, previous: ReaderPosition | null, forcePositionEvent = false) => {
    currentPosition = nextPos;
    const stageChanged = !previous || previous.stageIndex !== nextPos.stageIndex || previous.proseIndex !== nextPos.proseIndex;
    if (stageChanged && previous && stageInfos[previous.stageIndex]) {
      root.dispatchEvent(new win.CustomEvent<ReaderPageEventDetail>('enc:page-exit', {
        detail: { position: nextPos, previous, stage: stageInfos[previous.stageIndex]! },
      }));
    }
    if (stageChanged && stageInfos[nextPos.stageIndex]) {
      root.dispatchEvent(new win.CustomEvent<ReaderPageEventDetail>('enc:page-enter', {
        detail: { position: nextPos, previous, stage: stageInfos[nextPos.stageIndex]! },
      }));
    }
    if (stageChanged || forcePositionEvent) {
      root.dispatchEvent(new win.CustomEvent<ReaderPositionEventDetail>('enc:position-change', {
        detail: { position: nextPos, previous, mode, zoom },
      }));
    }
  };

  const { isRootScrollable, resetHorizontal, chromeHeight, scrollToStop, measureContinuousStop, measureTopOffset } =
    createViewport(root, stops, () => activeStop);

  const unboundedStages = new Set<HTMLElement>();
  const reportStageWarnings = (visibleSet: Set<number>) => {
    for (let i = 0; i < entries.length; i++) {
      if (!visibleSet.has(i)) continue;
      const { stage } = entries[i]!;
      if (stage.offsetHeight <= 0) unboundedStages.add(stage);
      else unboundedStages.delete(stage);
    }
    const active: CompositionWarningDetail[] = staticWarnings.map((warning) => ({
      ...warning,
      owners: [],
    }));
    for (const stage of unboundedStages) {
      active.push({
        element: stage,
        reason: 'unbounded-stage',
        owners: [],
        message: 'Stage has zero authored height; declare --enc-page-height, --enc-page-ratio, a format preset or in-flow content.',
      });
    }
    stageWarnings.report(active);
  };

  // Assigned during initialization below; layout() only runs after they exist.
  let model!: Composition;
  let cuts!: ReturnType<typeof enhanceCuts>;
  let lettering!: ReturnType<typeof decorateBalloons>;
  let breakouts!: ReturnType<typeof normalizeBreakouts>;
  let composition!: ReturnType<typeof enhanceComposition>;
  let effects!: ReturnType<typeof enhanceEffects>;
  // Release in reverse order, including after partially completed initialization.
  const disposables: { destroy: () => void }[] = [];

  let printing = false;
  const layout = (zoomOnly = false) => {
    if (destroyed) return;
    // A queued refresh, changed design width or host resize must still get
    // a full layout, even when setZoom runs before the scheduled frame.
    const nextWidth = readWidth();
    const presentationOnly = zoomOnly && !frame && nextWidth === designWidth && lastWidth === root.clientWidth;
    if (frame) win.cancelAnimationFrame(frame);
    frame = 0;
    designWidth = nextWidth;
    const current = stops[activeStop]!;
    const continuous = printing || isContinuous();
    const visibleIndices: readonly number[] = continuous
      ? entries.map((_, index) => index)
      : current.stageIndex < 0 ? []
        : mode === 'page' || mode === 'panel' ? [current.stageIndex] : spreads[findSpreadIndex(spreads, current.stageIndex)]!;
    const visibleSet = new Set(visibleIndices);

    if (!presentationOnly) {
      const focused = root.ownerDocument.activeElement;
      for (const element of prose) {
        element.toggleAttribute('data-enc-hidden', !continuous && element !== current.element);
      }
      // Update slot visibility and synthetic spread containers before measuring heights.
      for (let i = 0; i < entries.length; i++) {
        const slot = entries[i]!.wrapper;
        if (visibleSet.has(i)) slot.removeAttribute('data-enc-hidden');
        else slot.setAttribute('data-enc-hidden', '');
      }
      if (focused && root.contains(focused) && focused.closest('[data-enc-hidden]')) {
        if (!root.hasAttribute('tabindex')) root.setAttribute('tabindex', '-1');
        root.focus({ preventScroll: true });
      }
      syncSpreadRows(printing ? 'continuous' : mode, visibleIndices);
    }

    const panelState = printing ? null : panelStateFor(activeStop);
    if (panelState) activePanel = panelState.index;
    currentScale = layoutStages({
      root, entries, spreadMounts, visibleIndices, visibleSet, direction, designWidth,
      enhance() {
        composition.refresh();
        lettering.refresh();
      },
      zoom, mode, printing, activeStageIndex: current.stageIndex,
      hasPairedSpreads, hasSpread, stageScales, cuts,
      panelFocus: panelState ? { panel: panelState.panel, model } : undefined,
    }, presentationOnly);
    if (!presentationOnly) {
      if (!printing) effects.notifyStageChange();
      cuts.report();
      breakouts.report();
      reportStageWarnings(visibleSet);
    }

    lastWidth = root.clientWidth;
    lastHeight = root.clientHeight;
  };

  // Preserve the viewport top, independently of the reading line used to select a stop.
  // An offscreen inline book must never take over its host's window scroll on resize.
  const relayout = (offset: number, cause: 'resize' | 'mode' | 'zoom') => {
    const rect = root.getBoundingClientRect();
    const inWindow = rect.top <= chromeHeight() + 1 && rect.bottom > 0;
    const scrolled = isRootScrollable() ? root.scrollTop > 0 : inWindow;
    layout(cause === 'zoom');
    if (!isContinuous()) resetHorizontal(direction);
    if ((cause === 'mode' || scrolled) && (isRootScrollable() || inWindow)) {
      scrollToStop(activeStop, offset);
    }
    return positionFor(activeStop, measureTopOffset());
  };

  const schedule = () => {
    if (destroyed || frame) return;
    frame = win.requestAnimationFrame(() => {
      frame = 0;
      if (destroyed) return;
      if (root.clientWidth !== lastWidth) {
        currentPosition = relayout(currentPosition.offsetY, 'resize');
      } else layout();
    });
  };

  const onScroll = () => {
    if (destroyed || printing || scrollFrame) return;
    scrollFrame = win.requestAnimationFrame(() => {
      scrollFrame = 0;
      if (destroyed) return;
      if (!isContinuous()) {
        currentPosition = positionFor(activeStop, measureTopOffset());
        return;
      }
      const previous = currentPosition;
      activeStop = measureContinuousStop();
      syncActiveScale();
      // Select by reading line, but bookmarks restore from the viewport top.
      const nextPos = positionFor(activeStop, measureTopOffset());
      if (nextPos.stageIndex !== previous.stageIndex || nextPos.proseIndex !== previous.proseIndex) {
        emitTransition(nextPos, previous);
      } else {
        currentPosition = nextPos;
      }
    });
  };

  const navigateTo = (index: number, offsetY = 0, { pushHash = true, panelIndex = 0 } = {}): boolean => {
    if (destroyed) return false;
    const previous = currentPosition;
    activeStop = index;
    activePanel = panelIndex;
    if (!isContinuous()) {
      layout();
      resetHorizontal(direction);
    } else {
      syncActiveScale();
    }
    if (isContinuous() || offsetY > 0 || isRootScrollable() || root.getBoundingClientRect().top < chromeHeight()) {
      scrollToStop(index, offsetY);
    }
    // A clamped request can leave scrollTop unchanged, so no scroll event is guaranteed.
    const next = positionFor(index, measureTopOffset());
    if (previous.stopIndex === index && previous.offsetY === next.offsetY && previous.panelIndex === next.panelIndex) return false;
    emitTransition(next, previous, true);
    if (pushHash && hashEnabled && next.pageId) pushReaderHash(win, formatReaderHash(next.pageId, next.offsetY));
    return true;
  };

  const stepBy = (delta: 1 | -1): boolean => {
    if (destroyed) return false;
    if (mode === 'panel') {
      const stageIdx = stops[activeStop]!.stageIndex;
      if (stageIdx >= 0) {
        const count = Math.max(1, stagePanels(entries[stageIdx]!.stage).length);
        const nextPanel = activePanel + delta;
        if (nextPanel >= 0 && nextPanel < count) {
          const previous = currentPosition;
          activePanel = nextPanel;
          layout();
          emitTransition(positionFor(activeStop, 0), previous, true);
          return true;
        }
      }
    }
    const next = pairBoundary(activeStop, delta > 0 ? 'last' : 'first') + delta;
    if (next < 0 || next >= stops.length) return false;
    const targetStop = pairBoundary(next, 'first');
    let panelIndex = 0;
    if (mode === 'panel' && delta < 0) {
      const targetStageIdx = stops[targetStop]!.stageIndex;
      if (targetStageIdx >= 0) {
        panelIndex = Math.max(0, stagePanels(entries[targetStageIdx]!.stage).length - 1);
      }
    }
    return navigateTo(targetStop, 0, { panelIndex });
  };

  const canScrollRootX = (delta: 1 | -1): boolean => {
    const maxScroll = root.scrollWidth - root.clientWidth;
    if (maxScroll <= 1) return false;
    const isRtl = win.getComputedStyle(root).direction === 'rtl';
    if (isRtl) return delta < 0 ? root.scrollLeft > -maxScroll + 1 : root.scrollLeft < -1;
    return delta > 0 ? root.scrollLeft < maxScroll - 1 : root.scrollLeft > 1;
  };

  const canScrollStopY = (delta: 1 | -1): boolean => {
    if (isRootScrollable()) {
      return delta > 0
        ? root.scrollTop + root.clientHeight < root.scrollHeight - 1
        : root.scrollTop > 1;
    }
    const rect = stops[activeStop]!.element.getBoundingClientRect();
    return delta > 0 ? rect.bottom > win.innerHeight + 1 : rect.top < chromeHeight() - 1;
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (destroyed || !keyboardEnabled || event.defaultPrevented) return;
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    if (isEditable(event.target, win) || isInsideScrollableDescendant(event.target, root, win)) return;
    if (event.key === 'ArrowRight' && !isContinuous()) {
      if (canScrollRootX(1)) return;
      if (stepBy(direction === 'ltr' ? 1 : -1)) event.preventDefault();
    } else if (event.key === 'ArrowLeft' && !isContinuous()) {
      if (canScrollRootX(-1)) return;
      if (stepBy(direction === 'ltr' ? -1 : 1)) event.preventDefault();
    } else if (event.key === 'PageDown' && !isContinuous()) {
      if (canScrollStopY(1)) return;
      if (stepBy(1)) event.preventDefault();
    } else if (event.key === 'PageUp' && !isContinuous()) {
      if (canScrollStopY(-1)) return;
      if (stepBy(-1)) event.preventDefault();
    } else if (event.key === 'Home' && !isContinuous()) {
      if (navigateTo(0, 0)) event.preventDefault();
    } else if (event.key === 'End' && !isContinuous()) {
      // In spread mode the active index is the first stage of its pair, so End targets the last pair.
      const last = pairBoundary(stops.length - 1, 'first');
      if (navigateTo(last, 0)) event.preventDefault();
    }
  };

  const onHashOrPop = () => {
    if (destroyed || !hashEnabled) return;
    const parsed = parseReaderHash(win.location.hash);
    const resolved = parsed ? resolveTarget(parsed) : !win.location.hash ? initialFallback ?? { index: 0, offsetY: 0 } : null;
    if (resolved) navigateTo(resolved.index, resolved.offsetY, { pushHash: false });
  };

  // Browsers may fire beforeprint before switching media. Prepare every
  // stage synchronously, keeping the screen mode, panel and bookmark intact.
  const printMedia = win.matchMedia('print');
  let screenScroll = { top: 0, left: 0 };
  const setPrinting = (enabled: boolean) => {
    if (destroyed || printing === enabled) return;
    if (enabled) screenScroll = { top: root.scrollTop, left: root.scrollLeft };
    printing = enabled;
    layout();
    if (!enabled) root.scrollTo({ ...screenScroll, behavior: 'instant' });
  };
  const beforePrint = () => setPrinting(true);
  const afterPrint = () => setPrinting(false);
  const onPrintMedia = () => setPrinting(printMedia.matches);
  win.addEventListener('beforeprint', beforePrint);
  win.addEventListener('afterprint', afterPrint);
  printMedia.addEventListener('change', onPrintMedia);

  const observer = new win.ResizeObserver(changes => {
    // Scaling the reserved slots can resize an auto-height root. Its final
    // dimensions were recorded by layout, so don't feed that back into composition.
    if (changes.some(change => change.target !== root)
      || root.clientWidth !== lastWidth || root.clientHeight !== lastHeight) schedule();
  });
  observer.observe(root);
  entries.forEach(({ stage }) => observer.observe(stage));
  root.addEventListener('scroll', onScroll, { passive: true });
  win.addEventListener('scroll', onScroll, { passive: true });
  win.addEventListener('resize', schedule, { passive: true });
  if (keyboardEnabled) root.addEventListener('keydown', onKeyDown);
  if (hashEnabled) {
    win.addEventListener('hashchange', onHashOrPop);
    win.addEventListener('popstate', onHashOrPop);
  }

  const cleanup = () => {
    destroyed = true;
    win.cancelAnimationFrame(frame);
    win.cancelAnimationFrame(scrollFrame);
    observer.disconnect();
    win.removeEventListener('beforeprint', beforePrint);
    win.removeEventListener('afterprint', afterPrint);
    printMedia.removeEventListener('change', onPrintMedia);
    root.removeEventListener('scroll', onScroll);
    win.removeEventListener('scroll', onScroll);
    win.removeEventListener('resize', schedule);
    if (keyboardEnabled) root.removeEventListener('keydown', onKeyDown);
    if (hashEnabled) {
      win.removeEventListener('hashchange', onHashOrPop);
      win.removeEventListener('popstate', onHashOrPop);
    }
    stageWarnings.clear();
    preserveState(root, () => {
      unmountSpreadRows();
      prose.forEach((element, index) => {
        const value = hiddenBefore[index];
        if (value == null) element.removeAttribute('data-enc-hidden');
        else element.setAttribute('data-enc-hidden', value);
      });
      for (const item of [...disposables].reverse()) item.destroy();
      restoreStages();
    });
    if (!enhancedBefore) root.removeAttribute('data-enc-enhanced');
    if (modeBefore === null) root.removeAttribute('data-enc-mode');
    else root.setAttribute('data-enc-mode', modeBefore);
    if (zoomBefore === null) root.removeAttribute('data-enc-zoom');
    else root.setAttribute('data-enc-zoom', zoomBefore);
    if (directionBefore === null) root.removeAttribute('data-enc-direction');
    else root.setAttribute('data-enc-direction', directionBefore);
    if (tabIndexBefore === null) root.removeAttribute('tabindex');
    else root.setAttribute('tabindex', tabIndexBefore);
    readers.delete(root);
  };

  try {
    model = indexComposition(root, book);
    cuts = enhanceCuts(root, book);
    disposables.push(cuts);
    composition = enhanceComposition(root, model);
    const initialMotion = options.motion ?? parseMotionPreference(root.dataset.encMotion) ?? 'auto';
    effects = enhanceEffects(root, book, initialMotion, composition.syncDecoration);
    disposables.push(effects, composition);
    breakouts = normalizeBreakouts(root, model);
    lettering = decorateBalloons(root, book, model, breakouts.refresh);
    disposables.push(lettering, breakouts);
  } catch (error) {
    cleanup();
    throw error;
  }

  // Resolve initial stage from hash (when opt-in) or options.initialStage.
  const initialFromHash = hashEnabled ? parseReaderHash(win.location.hash) : null;
  const initialFallback = options.initialStage !== undefined ? resolveTarget(options.initialStage) : null;
  const initialTarget = (initialFromHash && resolveTarget(initialFromHash)) ?? initialFallback;
  if (initialTarget) {
    activeStop = initialTarget.index;
  }

  const reader: Reader = {
    stages: stageInfos,
    direction,
    get mode() { return mode; },
    get zoom() { return zoom; },
    get scale() { return currentScale; },
    get position() { return currentPosition; },
    spreads,
    get motion() { return effects.motion; },
    next: () => stepBy(1),
    previous: () => stepBy(-1),
    goTo(target) {
      const resolved = resolveTarget(target);
      if (!resolved) return false;
      return navigateTo(resolved.index, resolved.offsetY);
    },
    setMode(nextMode) {
      if (destroyed || !readerModes.includes(nextMode) || nextMode === mode) return;
      const previous = currentPosition;
      if (isContinuous()) activeStop = measureContinuousStop();
      const offset = measureTopOffset();
      mode = nextMode;
      activePanel = 0;
      root.setAttribute('data-enc-mode', mode);
      emitTransition(relayout(offset, 'mode'), previous, true);
    },
    setZoom(nextZoom) {
      if (destroyed) return;
      const parsed = parseReaderZoom(nextZoom);
      if (parsed === null || parsed === zoom) return;
      const previous = currentPosition;
      zoom = parsed;
      root.setAttribute('data-enc-zoom', String(zoom));
      emitTransition(relayout(measureTopOffset(), 'zoom'), previous, true);
    },
    setMotion(nextMotion) {
      effects.setMotion(nextMotion);
    },
    triggerEffect(element) {
      return effects.triggerEffect(element);
    },
    refresh() {
      if (destroyed) return;
      effects.refresh();
      schedule();
    },
    destroy() {
      if (destroyed) return;
      cleanup();
    },
  };
  readers.set(root, reader);
  try {
    printing = printMedia.matches;
    layout();
    if (!isContinuous()) resetHorizontal(direction);
  } catch (error) {
    cleanup();
    throw error;
  }
  if (initialTarget && (isContinuous() || initialTarget.offsetY > 0)) {
    scrollToStop(activeStop, initialTarget.offsetY);
  }
  const initialPos = positionFor(activeStop, measureTopOffset());
  emitTransition(initialPos, null, false);
  root.dispatchEvent(new win.CustomEvent<ReaderReadyEventDetail>('enc:reader-ready', { detail: { reader } }));
  return reader;
}
