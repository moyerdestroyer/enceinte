import { panelPointToStage } from '../geometry/panel-map.js';
import { panelMetrics } from '../geometry/layout.js';
import { isElongatedStage } from '../geometry/scale.js';
import type { Composition } from '../composition/model.js';

export interface PanelFocusBox {
  x: number;
  y: number;
  width: number;
  height: number;
  scale: number;
}

/** Return the authored `.enc-panel` elements belonging to a comic stage in reading order. */
export function stagePanels(stage: HTMLElement): HTMLElement[] {
  return [...stage.querySelectorAll<HTMLElement>('.enc-panel')]
    .filter((panel) => panel.closest('.enc-page, .enc-spread') === stage);
}

function paintedBounds(element: HTMLElement, stage: HTMLElement) {
  const box = panelMetrics(element, stage);
  if (!box || !(box.width > 0 && box.height > 0)) return null;
  if (!Number.isFinite(box.rotate)) box.rotate = 0;
  const corners = [0, box.width].flatMap(x => [0, box.height].map(y => panelPointToStage(box, x, y)));
  // Layout offsets already contain ancestor positions but omit their rotations.
  for (let node = element.parentElement; node && node !== stage; node = node.parentElement) {
    const parent = panelMetrics(node, stage);
    if (!parent?.rotate) continue;
    for (const point of corners) {
      Object.assign(point, panelPointToStage(parent, point.x - parent.x, point.y - parent.y));
    }
  }
  return {
    left: Math.min(...corners.map(p => p.x)),
    top: Math.min(...corners.map(p => p.y)),
    right: Math.max(...corners.map(p => p.x)),
    bottom: Math.max(...corners.map(p => p.y)),
  };
}

/**
 * Compute the design-space bounding box and display scale for framing a single
 * panel (plus any owned breakout balloons/art) inside the reader viewport.
 */
export function computePanelFocus(
  stage: HTMLElement,
  panel: HTMLElement | undefined,
  model: Composition,
  stageWidth: number,
  stageHeight: number,
  availableWidth: number,
  availableHeight: number,
  maxScale = 2.5,
): PanelFocusBox {
  if (!(stageWidth > 0) || !(stageHeight > 0)) {
    return { x: 0, y: 0, width: Math.max(1, stageWidth), height: Math.max(1, stageHeight), scale: 1 };
  }

  let left = 0;
  let top = 0;
  let right = stageWidth;
  let bottom = stageHeight;

  if (panel) {
    const panels = stagePanels(stage).flatMap(element => {
      const bounds = paintedBounds(element, stage);
      return bounds ? [{ element, bounds }] : [];
    });
    const focus = panels.find(item => item.element === panel);
    if (focus) {
      ({ left, top, right, bottom } = focus.bounds);
      const owners = new Map(model.entries.filter(entry => entry.stage === stage)
        .map(entry => [entry.element, entry.owners]));
      // Include ordinary prose headings and lines outside panels, even when
      // authored without a framework class. Assign each to one reading stop.
      const candidates = stage.querySelectorAll<HTMLElement>(
        '.enc-balloon, .enc-balloon-group, .enc-caption, .enc-sfx, .enc-art--breakout, [data-enc-owner], h1, h2, h3, h4, h5, h6, p, figcaption, blockquote',
      );
      for (const element of candidates) {
        if (element.closest('[aria-hidden="true"]') || element.hasAttribute('data-enc-generated') ||
            element.parentElement?.closest('.enc-balloon-group, .enc-balloon')) continue;
        const assigned = owners.get(element);
        const parent = element.closest('.enc-panel');
        if (assigned?.length ? !assigned.includes(panel) : parent && parent !== panel) continue;
        const bounds = paintedBounds(element, stage);
        if (!bounds) continue;
        if (!assigned?.length && !parent) {
          const x = (bounds.left + bounds.right) / 2;
          const y = (bounds.top + bounds.bottom) / 2;
          const distance = (b: typeof bounds) => Math.hypot(
            Math.max(0, b.left - x, x - b.right), Math.max(0, b.top - y, y - b.bottom),
          );
          const nearest = panels.reduce((a, b) => distance(b.bounds) < distance(a.bounds) ? b : a);
          if (nearest !== focus) continue;
        }
        left = Math.min(left, bounds.left);
        top = Math.min(top, bounds.top);
        right = Math.max(right, bounds.right);
        bottom = Math.max(bottom, bounds.bottom);
      }

      const pad = 16;
      left = Math.max(0, left - pad);
      top = Math.max(0, top - pad);
      right = Math.min(stageWidth, right + pad);
      bottom = Math.min(stageHeight, bottom + pad);
    }
  }

  const width = Math.max(1, right - left);
  const height = Math.max(1, bottom - top);
  const targetH = availableHeight > 0 ? availableHeight : stageHeight;
  const scaleX = availableWidth > 0 ? availableWidth / width : 1;
  const scaleY = targetH / height;
  const scale = isElongatedStage(width, height)
    ? Math.max(0.1, Math.min(scaleX, 1))
    : Math.max(0.1, Math.min(scaleX, scaleY, maxScale));
  return { x: left, y: top, width, height, scale };
}
