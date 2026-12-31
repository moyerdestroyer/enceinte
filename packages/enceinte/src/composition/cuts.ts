import { resolveCssLength } from '../geometry/cut-syntax.js';
import { expandCutRegionOuter, solvePlanarCuts } from '../geometry/cuts.js';
import type { CutRegion, OuterOutsets } from '../geometry/cuts.js';
import { layoutOffset } from '../geometry/layout.js';
import type { ReadingDirection } from '../reader/spreads.js';
import { createWarningReporter } from './warnings.js';
import type { CompositionWarningDetail } from './warnings.js';

const CUT_CONTAINER_SELECTOR = '.enc-layout--cuts, .enc-layout--cuts-row, .enc-layout--cuts-column';

const MANAGED_PANEL_PROPS = [
  'position',
  'inset',
  'left',
  'top',
  'width',
  'height',
  'margin',
  'border-radius',
  'clip-path',
] as const;

interface SavedPanelStyle {
  hadStyle: boolean;
  rawStyle: string | null;
  unmanagedSnapshot: string;
  props: Map<string, readonly [string, string]>;
}

interface SavedContainerState {
  hadActiveAttr: boolean;
  activeAttrValue: string | null;
}

export interface CutsController {
  refresh(direction: ReadingDirection): void;
  report(): void;
  destroy(): void;
}

function assignPanelsToRegions(
  panels: readonly HTMLElement[],
  regions: readonly CutRegion[],
  win: Window & typeof globalThis,
): { assignments: Map<HTMLElement, CutRegion>; warning: CompositionWarningDetail | null } {
  const assignments = new Map<HTMLElement, CutRegion>();
  if (panels.length === 0) return { assignments, warning: null };

  if (panels.length > regions.length) {
    const overflowPanel = panels[regions.length]!;
    return {
      assignments: new Map(),
      warning: {
        element: overflowPanel,
        reason: 'invalid-cuts',
        owners: [overflowPanel],
        message: `Container has ${panels.length} panels but --enc-cuts defines only ${regions.length} regions; retaining grid fallback.`,
      },
    };
  }

  const claimed = new Set<number>();
  const autoPanels: HTMLElement[] = [];

  for (const panel of panels) {
    const raw = win.getComputedStyle(panel).getPropertyValue('--enc-panel-region').trim();
    if (!raw || raw === 'auto') {
      autoPanels.push(panel);
      continue;
    }
    if (!/^[1-9]\d*$/.test(raw)) {
      return {
        assignments: new Map(),
        warning: {
          element: panel,
          reason: 'invalid-cuts',
          owners: [panel],
          message: `Invalid --enc-panel-region "${raw}"; use "auto" or a 1-based integer within 1..${regions.length}.`,
        },
      };
    }
    const regionIdx = Number.parseInt(raw, 10);
    if (regionIdx < 1 || regionIdx > regions.length) {
      return {
        assignments: new Map(),
        warning: {
          element: panel,
          reason: 'invalid-cuts',
          owners: [panel],
          message: `--enc-panel-region ${regionIdx} exceeds available cut regions (1..${regions.length}).`,
        },
      };
    }
    if (claimed.has(regionIdx)) {
      return {
        assignments: new Map(),
        warning: {
          element: panel,
          reason: 'invalid-cuts',
          owners: [panel],
          message: `Duplicate --enc-panel-region ${regionIdx}; each panel in a cut container must claim a distinct region.`,
        },
      };
    }
    claimed.add(regionIdx);
    assignments.set(panel, regions[regionIdx - 1]!);
  }

  let nextRegionIdx = 1;
  for (const panel of autoPanels) {
    while (claimed.has(nextRegionIdx) && nextRegionIdx <= regions.length) {
      nextRegionIdx++;
    }
    if (nextRegionIdx > regions.length) {
      return {
        assignments: new Map(),
        warning: {
          element: panel,
          reason: 'invalid-cuts',
          owners: [panel],
          message: `Not enough unclaimed regions in --enc-cuts for panel.`,
        },
      };
    }
    claimed.add(nextRegionIdx);
    assignments.set(panel, regions[nextRegionIdx - 1]!);
  }

  return { assignments, warning: null };
}

export function enhanceCuts(root: HTMLElement, book: HTMLElement): CutsController {
  const win = root.ownerDocument.defaultView!;
  const containers = [
    ...(book.matches(CUT_CONTAINER_SELECTOR) ? [book] : []),
    ...book.querySelectorAll<HTMLElement>(CUT_CONTAINER_SELECTOR),
  ].filter((el) => el.closest('.enc-book') === book && el.closest('.enc-reader') === root);

  const savedPanels = new Map<HTMLElement, SavedPanelStyle>();
  const savedContainers = new Map<HTMLElement, SavedContainerState>();
  const reporter = createWarningReporter(root);
  const warningsByContainer = new Map<HTMLElement, CompositionWarningDetail>();
  let destroyed = false;

  const ensureSavedContainer = (container: HTMLElement) => {
    if (savedContainers.has(container)) return;
    savedContainers.set(container, {
      hadActiveAttr: container.hasAttribute('data-enc-cuts-active'),
      activeAttrValue: container.getAttribute('data-enc-cuts-active'),
    });
  };

  const restoreContainerAttr = (container: HTMLElement) => {
    const saved = savedContainers.get(container);
    if (!saved) return;
    if (saved.hadActiveAttr && saved.activeAttrValue !== null) {
      container.setAttribute('data-enc-cuts-active', saved.activeAttrValue);
    } else {
      container.removeAttribute('data-enc-cuts-active');
    }
  };

  const snapshotUnmanaged = (panel: HTMLElement): string => {
    const entries: string[] = [];
    for (let i = 0; i < panel.style.length; i++) {
      const name = panel.style.item(i);
      if ((MANAGED_PANEL_PROPS as readonly string[]).includes(name)) continue;
      entries.push(`${name}:${panel.style.getPropertyValue(name)}!${panel.style.getPropertyPriority(name)}`);
    }
    return entries.sort().join(';');
  };

  const ensureSavedPanel = (panel: HTMLElement) => {
    if (savedPanels.has(panel)) return;
    const props = new Map<string, readonly [string, string]>();
    for (const prop of MANAGED_PANEL_PROPS) {
      props.set(prop, [panel.style.getPropertyValue(prop), panel.style.getPropertyPriority(prop)]);
    }
    savedPanels.set(panel, {
      hadStyle: panel.hasAttribute('style'),
      rawStyle: panel.getAttribute('style'),
      unmanagedSnapshot: snapshotUnmanaged(panel),
      props,
    });
  };

  const restorePanel = (panel: HTMLElement, exactAttrRestore = false) => {
    const saved = savedPanels.get(panel);
    if (!saved) return;
    for (const prop of MANAGED_PANEL_PROPS) {
      const [val, prio] = saved.props.get(prop)!;
      if (val) panel.style.setProperty(prop, val, prio);
      else panel.style.removeProperty(prop);
    }
    if (exactAttrRestore && snapshotUnmanaged(panel) === saved.unmanagedSnapshot) {
      panel.setAttribute('style', saved.rawStyle ?? '');
      if (saved.rawStyle === null) panel.removeAttribute('style');
      return;
    }
    if (!saved.hadStyle && panel.getAttribute('style') === '') {
      panel.removeAttribute('style');
    }
  };

  const deactivateContainer = (container: HTMLElement, panels: readonly HTMLElement[]) => {
    restoreContainerAttr(container);
    for (const panel of panels) restorePanel(panel);
  };

  const refresh = (direction: ReadingDirection) => {
    if (destroyed) return;

    for (const container of containers) {
      const stage = container.closest<HTMLElement>('.enc-page, .enc-spread');
      const slot = stage?.closest<HTMLElement>('.enc-stage-slot');
      if (slot?.hasAttribute('data-enc-hidden')) continue;

      warningsByContainer.delete(container);
      ensureSavedContainer(container);
      const panels = [...container.children].filter(
        (child): child is HTMLElement => child instanceof win.HTMLElement && child.matches('.enc-panel'),
      );
      for (const panel of panels) ensureSavedPanel(panel);

      const style = win.getComputedStyle(container);
      const rawCuts = style.getPropertyValue('--enc-cuts').trim();
      if (!rawCuts || rawCuts.toLowerCase() === 'none') {
        deactivateContainer(container, panels);
        continue;
      }

      // Take panels out of flow temporarily so an auto-height container without
      // an explicit height, ratio, or sized parent grid track reveals height 0.
      for (const panel of panels) {
        panel.style.position = 'absolute';
      }

      const padLeft = Number.parseFloat(style.paddingLeft) || 0;
      const padRight = Number.parseFloat(style.paddingRight) || 0;
      const padTop = Number.parseFloat(style.paddingTop) || 0;
      const padBottom = Number.parseFloat(style.paddingBottom) || 0;
      const borderLeft = Number.parseFloat(style.borderLeftWidth) || 0;
      const borderRight = Number.parseFloat(style.borderRightWidth) || 0;
      const borderTop = Number.parseFloat(style.borderTopWidth) || 0;
      const borderBottom = Number.parseFloat(style.borderBottomWidth) || 0;

      // Read fractional border-box dimensions via computed style when available.
      const computedW = Number.parseFloat(style.width);
      const computedH = Number.parseFloat(style.height);
      const padBoxWidth = Number.isFinite(computedW)
        ? computedW - borderLeft - borderRight
        : container.clientWidth;
      const padBoxHeight = Number.isFinite(computedH)
        ? computedH - borderTop - borderBottom
        : container.clientHeight;

      const usableWidth = padBoxWidth - padLeft - padRight;
      const usableHeight = padBoxHeight - padTop - padBottom;
      // Measure actual column-gap / row-gap resolved by CSS on this grid/cuts container!
      const parsedBaseGutter = Number.parseFloat(style.getPropertyValue('--enc-gutter')) || 0;
      const parsedColGap = Number.parseFloat(style.columnGap);
      const parsedRowGap = Number.parseFloat(style.rowGap);
      const gutterInline = Number.isFinite(parsedColGap) ? Math.max(0, parsedColGap) : Math.max(0, parsedBaseGutter);
      const gutterBlock = Number.isFinite(parsedRowGap) ? Math.max(0, parsedRowGap) : Math.max(0, parsedBaseGutter);

      const solved = solvePlanarCuts(rawCuts, usableWidth, usableHeight, gutterInline, direction, gutterBlock);
      if (solved.error) {
        deactivateContainer(container, panels);
        warningsByContainer.set(container, {
          element: container,
          reason: 'invalid-cuts',
          owners: [],
          message: solved.error,
        });
        continue;
      }

      const { assignments, warning } = assignPanelsToRegions(panels, solved.regions, win);
      if (warning) {
        deactivateContainer(container, panels);
        warningsByContainer.set(container, warning);
        continue;
      }

      const stageStyle = stage ? win.getComputedStyle(stage) : null;
      const stagePadTop = stageStyle ? Number.parseFloat(stageStyle.paddingTop) || 0 : padTop;
      const stagePadRight = stageStyle ? Number.parseFloat(stageStyle.paddingRight) || 0 : padRight;
      const stagePadBottom = stageStyle ? Number.parseFloat(stageStyle.paddingBottom) || 0 : padBottom;
      const stagePadLeft = stageStyle ? Number.parseFloat(stageStyle.paddingLeft) || 0 : padLeft;
      const rawBleed = stageStyle?.getPropertyValue('--enc-page-bleed').trim() ?? '0px';
      const pageBleed = Math.max(0, resolveCssLength(rawBleed, stage ? stage.clientWidth : usableWidth) ?? (Number.parseFloat(rawBleed) || 0));

      // Only expand bleed on edges where this cut container actually meets the stage safe-area boundary.
      let atTop = true;
      let atRight = true;
      let atBottom = true;
      let atLeft = true;
      if (stage && container !== stage) {
        const off = layoutOffset(container, stage);
        const stageW = Number.parseFloat(stageStyle?.width ?? '') || stage.offsetWidth;
        const stageH = Number.parseFloat(stageStyle?.height ?? '') || stage.offsetHeight;
        if (off && stageW > 0 && stageH > 0) {
          atTop = off.y <= stagePadTop + 1;
          atLeft = off.x <= stagePadLeft + 1;
          atRight = off.x + padBoxWidth + borderLeft + borderRight >= stageW - stagePadRight - 1;
          atBottom = off.y + padBoxHeight + borderTop + borderBottom >= stageH - stagePadBottom - 1;
        }
      }

      container.setAttribute('data-enc-cuts-active', '');
      for (const panel of panels) {
        let region = assignments.get(panel)!;
        const bleedAll = panel.classList.contains('enc-panel--bleed');
        const bleedInline = bleedAll || panel.classList.contains('enc-panel--bleed-inline');
        const bleedBlock = bleedAll || panel.classList.contains('enc-panel--bleed-block');
        const outsets: OuterOutsets = {
          top: atTop && (bleedBlock || panel.classList.contains('enc-panel--bleed-top')) ? stagePadTop + pageBleed : 0,
          right: atRight && (bleedInline || panel.classList.contains('enc-panel--bleed-right')) ? stagePadRight + pageBleed : 0,
          bottom: atBottom && (bleedBlock || panel.classList.contains('enc-panel--bleed-bottom')) ? stagePadBottom + pageBleed : 0,
          left: atLeft && (bleedInline || panel.classList.contains('enc-panel--bleed-left')) ? stagePadLeft + pageBleed : 0,
        };
        if (outsets.top > 0 || outsets.right > 0 || outsets.bottom > 0 || outsets.left > 0) {
          region = expandCutRegionOuter(region, usableWidth, usableHeight, gutterInline, gutterBlock, outsets) ?? region;
        }
        panel.style.position = 'absolute';
        panel.style.inset = 'auto';
        panel.style.left = `${padLeft + region.x}px`;
        panel.style.top = `${padTop + region.y}px`;
        panel.style.width = `${region.width}px`;
        panel.style.height = `${region.height}px`;
        panel.style.margin = '0';
        panel.style.borderRadius = '0';
        panel.style.clipPath = region.clipPath;
      }
    }
  };

  return {
    refresh,
    report() {
      if (!destroyed) reporter.report([...warningsByContainer.values()]);
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      warningsByContainer.clear();
      reporter.clear();
      for (const panel of savedPanels.keys()) restorePanel(panel, true);
      for (const container of savedContainers.keys()) restoreContainerAttr(container);
    },
  };
}
