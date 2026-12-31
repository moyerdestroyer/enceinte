import type { PanelMetrics } from './panel-map.js';

export function rotationOf(element: HTMLElement): number {
  const raw = element.ownerDocument.defaultView!.getComputedStyle(element).rotate;
  if (raw === 'none') return 0;
  const match = /^(-?[\d.]+)(deg|rad|grad|turn)$/.exec(raw);
  if (!match) return Number.NaN;
  const factors = { deg: 1, rad: 180 / Math.PI, grad: 0.9, turn: 360 };
  return Number(match[1]) * factors[match[2] as keyof typeof factors];
}

/** Border-box dimensions retain fractional design pixels. */
export function layoutSize(element: HTMLElement) {
  const style = element.ownerDocument.defaultView!.getComputedStyle(element);
  return { width: Number.parseFloat(style.width), height: Number.parseFloat(style.height) };
}

/** Border-box origin relative to an ancestor's padding edge, before rotation. */
export function layoutOffset(element: HTMLElement, stop: HTMLElement): { x: number; y: number } | null {
  let x = 0;
  let y = 0;
  let node: HTMLElement | null = element;
  while (node && node !== stop) {
    const style = element.ownerDocument.defaultView!.getComputedStyle(node);
    const absolute = style.position === 'absolute';
    x += absolute && style.left.endsWith('px') ? Number.parseFloat(style.left) + Number.parseFloat(style.marginLeft) : node.offsetLeft;
    y += absolute && style.top.endsWith('px') ? Number.parseFloat(style.top) + Number.parseFloat(style.marginTop) : node.offsetTop;
    const parent: Element | null = node.offsetParent;
    node = parent instanceof element.ownerDocument.defaultView!.HTMLElement ? parent : null;
    if (node && node !== stop) {
      x += node.clientLeft;
      y += node.clientTop;
    }
  }
  return node === stop ? { x, y } : null;
}

export function panelMetrics(panel: HTMLElement, stage: HTMLElement): PanelMetrics | null {
  const offset = layoutOffset(panel, stage);
  if (!offset) return null;
  const { width, height } = layoutSize(panel);
  const origin = panel.ownerDocument.defaultView!.getComputedStyle(panel).transformOrigin.split(' ').map(Number.parseFloat);
  const originX = origin[0];
  const originY = origin[1];
  return {
    ...offset, width, height, rotate: rotationOf(panel),
    originX: originX !== undefined && Number.isFinite(originX) ? originX : width / 2,
    originY: originY !== undefined && Number.isFinite(originY) ? originY : height / 2,
  };
}
