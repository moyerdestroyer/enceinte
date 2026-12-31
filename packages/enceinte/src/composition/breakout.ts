import { writeInline } from './inline.js';
import { panelPointToStage } from '../geometry/panel-map.js';
import { layoutOffset, layoutSize, panelMetrics, rotationOf } from '../geometry/layout.js';
import type { Composition, CompositionEntry } from './model.js';
import { preserveState } from './preserve-state.js';
import { createWarningReporter } from './warnings.js';
import type { CompositionWarningReason } from './warnings.js';

interface Hoisted {
  element: HTMLElement;
  parent: HTMLElement;
  nextSibling: Node | null;
  restore: () => void;
}

function hasOwnTransform(element: HTMLElement): boolean {
  const style = element.ownerDocument.defaultView!.getComputedStyle(element);
  return !['none', 'matrix(1, 0, 0, 1, 0, 0)'].includes(style.transform)
    || !['none', '1'].includes(style.scale) || style.translate !== 'none' || rotationOf(element) !== 0;
}

function isDecorativeOverlay(element: Element): boolean {
  return element.hasAttribute('data-enc-generated')
    || element.getAttribute('aria-hidden') === 'true'
    || element.classList.contains('enc-effect')
    || element.classList.contains('enc-anchor');
}

/** A suffix can leave its panel without crossing any later authored narrative content. */
function isNarrativeSuffix(element: HTMLElement, panel: HTMLElement, candidates: Set<Element>): boolean {
  let node: Node | null = element;
  while (node && node !== panel) {
    for (let sibling = node.nextSibling; sibling; sibling = sibling.nextSibling) {
      if (sibling.nodeType === 3 && sibling.textContent?.trim()) return false;
      if (sibling instanceof element.ownerDocument.defaultView!.Element
        && !isDecorativeOverlay(sibling) && !candidates.has(sibling)) return false;
    }
    node = node.parentNode;
  }
  return node === panel;
}

/** Keep inheritance when moving a local element into its panel's parent. */
function inheritedStyle(element: HTMLElement): [string, string][] {
  const style = element.ownerDocument.defaultView!.getComputedStyle(element);
  const properties = [...style].filter((name) => name.startsWith('--enc-'));
  properties.push('color', 'font-family', 'font-size', 'font-weight', 'font-style', 'line-height', 'letter-spacing', 'text-transform', 'text-shadow', 'direction', 'writing-mode');
  return properties.map((name) => [name, style.getPropertyValue(name)]);
}

/** Bounded paint normalization; unsafe arrangements retain their authored DOM. */
export function normalizeBreakouts(root: HTMLElement, model: Composition) {
  const win = root.ownerDocument.defaultView!;
  const candidates = model.entries.filter(({ element }) => element.matches('.enc-balloon--breakout, .enc-art--breakout'));
  let hoisted: Hoisted[] = [];
  let destroyed = false;
  const warnings = new Map<HTMLElement, { entry: CompositionEntry; reason: Extract<CompositionWarningReason, 'narrative-order' | 'unsupported-geometry'> }>();
  const reporter = createWarningReporter(root);

  const restore = () => {
    for (const entry of [...hoisted].reverse()) {
      entry.restore();
      entry.parent.insertBefore(entry.element, entry.nextSibling?.parentNode === entry.parent ? entry.nextSibling : null);
    }
    hoisted = [];
  };

  const hoist = () => {
    warnings.clear();
    const eligible = new Set<HTMLElement>();
    // Work backwards so a suffix of several breakouts retains its own order.
    for (const entry of [...candidates].reverse()) {
      const { element, stage, panel } = entry;
      if (!stage || !panel) continue;
      const ancestors: HTMLElement[] = [];
      let node = element.parentElement;
      while (node && node !== stage) { ancestors.push(node); node = node.parentElement; }
      const rotated = ancestors.filter((ancestor) => rotationOf(ancestor) !== 0);
      const clipped = ancestors.some((ancestor) => win.getComputedStyle(ancestor).clipPath !== 'none');
      // Hoisting one child out of a composited group changes its appearance.
      // Keep group alpha/filter/blending intact instead of copying it per child.
      const groupedPaint = ancestors.some((ancestor) => {
        const style = win.getComputedStyle(ancestor);
        return style.opacity !== '1' || style.filter !== 'none' || style.mixBlendMode !== 'normal'
          || Boolean(style.backdropFilter && style.backdropFilter !== 'none');
      });
      if (!rotated.length && !clipped && !groupedPaint) continue;
      let reason: Extract<CompositionWarningReason, 'narrative-order' | 'unsupported-geometry'> | null = null;
      // 3D or otherwise non-angle `rotate` values resolve to NaN; they cannot be mapped into stage space.
      const invalidRotation = ancestors.some((ancestor) => Number.isNaN(rotationOf(ancestor)));
      if (groupedPaint || invalidRotation || rotated.some((ancestor) => ancestor !== panel) || hasOwnTransform(element) || win.getComputedStyle(element).position !== 'absolute'
        || ancestors.some((ancestor) => {
          const style = win.getComputedStyle(ancestor);
          return style.transform !== 'none' || style.scale !== 'none' || style.translate !== 'none'
            || (ancestor !== panel && (style.clipPath !== 'none' || style.isolation === 'isolate'
              || style.opacity !== '1' || style.filter !== 'none' || style.perspective !== 'none'
              || style.contain !== 'none' || style.zIndex !== 'auto'
              || style.overflowX !== 'visible' || style.overflowY !== 'visible'));
        })) reason = 'unsupported-geometry';
      else if (!isNarrativeSuffix(element, panel, eligible)) reason = 'narrative-order';
      if (reason) warnings.set(element, { entry, reason });
      else eligible.add(element);
    }
    const insertAfter = new Map<HTMLElement, HTMLElement>();
    for (const { element, stage, panel } of candidates) {
      if (!eligible.has(element) || !stage || !panel) continue;
      const local = layoutOffset(element, panel);
      const metrics = panelMetrics(panel, stage);
      const { width, height } = layoutSize(element);
      if (!local || !metrics || !width || !height) continue;
      // Local offsets use the panel padding edge; rotation uses its border box.
      // Rotate around the same point that hover will scale around. Project
      // that pivot through the panel instead of forcing a top-left origin.
      const isSpeech = element.matches('.enc-balloon, .enc-balloon-group');
      const pivot = isSpeech ? win.getComputedStyle(element).transformOrigin.split(' ').map(Number.parseFloat) : [];
      const ox = pivot[0] || 0;
      const oy = pivot[1] || 0;
      const point = panelPointToStage(metrics, local.x + panel.clientLeft + ox, local.y + panel.clientTop + oy);
      const inherited = inheritedStyle(element);
      const parent = element.parentElement!;
      const nextSibling = element.nextSibling;
      (insertAfter.get(panel) ?? panel).after(element);
      // Stay in the authored band/group. Its untransformed context can share
      // the stage's paint bands; only the rotated panel needs to be escaped.
      const target = element.offsetParent;
      const origin = target instanceof win.HTMLElement
        ? (target === stage ? { x: 0, y: 0 } : layoutOffset(target, stage))
        : null;
      if (!(target instanceof win.HTMLElement) || !origin) {
        parent.insertBefore(element, nextSibling);
        continue;
      }
      insertAfter.set(panel, element);
      const restoreStyle = writeInline(element, style => {
        for (const [name, value] of inherited) style.setProperty(name, value);
        style.inset = 'auto';
        style.margin = '0';
        style.left = `${point.x - ox - origin.x - (target === stage ? 0 : target.clientLeft)}px`;
        style.top = `${point.y - oy - origin.y - (target === stage ? 0 : target.clientTop)}px`;
        // Freeze the used width measured in the original containing block,
        // including percentage limits, shrink-to-fit and the final RTL anchor.
        style.width = `${width}px`;
        if (isSpeech) style.maxWidth = 'none';
        else style.height = `${height}px`;
        if (metrics.rotate !== 0) {
          style.rotate = `${metrics.rotate}deg`;
          if (!isSpeech) style.transformOrigin = '0 0';
        }
      });
      hoisted.push({ element, parent, nextSibling, restore: restoreStyle });
    }
  };

  return {
    refresh(draw: () => void) {
      if (destroyed) return;
      if (!candidates.length) return draw();
      preserveState(root, () => {
        restore();
        draw();
        hoist();
      });
    },
    report() {
      reporter.report([...warnings].map(([element, { entry, reason }]) => ({
        element,
        reason,
        owners: entry.owners,
        message: 'Breakout kept in its authored panel; use an external stage-level overlay for this arrangement.',
      })));
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      reporter.clear();
      preserveState(root, restore);
    },
  };
}
