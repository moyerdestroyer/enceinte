/** Panel metrics in stage design space; rotation defaults to the panel center. */
export interface PanelMetrics {
  x: number;
  y: number;
  width: number;
  height: number;
  rotate: number;
  originX?: number;
  originY?: number;
}

/** Parse a "panel-id:x,y" reference with 0–100 coordinates. */
export function parseRef(ref: string): { id: string; x: number; y: number } | null {
  const match = /^([A-Za-z][\w-]*):(\d+(?:\.\d+)?),(\d+(?:\.\d+)?)$/.exec(ref.trim());
  if (!match) return null;
  return { id: match[1]!, x: Number.parseFloat(match[2]!), y: Number.parseFloat(match[3]!) };
}

/**
 * Map a point from a panel's local design space to its authored stage.
 * The rotation is applied about its authored origin, matching CSS `rotate`
 * property, so the result never depends on transformed bounding boxes.
 */
export function panelPointToStage(panel: PanelMetrics, localX: number, localY: number): { x: number; y: number } {
  const originX = panel.originX ?? panel.width / 2;
  const originY = panel.originY ?? panel.height / 2;
  const centerX = panel.x + originX;
  const centerY = panel.y + originY;
  const radians = (panel.rotate * Math.PI) / 180;
  const dx = localX - originX;
  const dy = localY - originY;
  return {
    x: centerX + dx * Math.cos(radians) - dy * Math.sin(radians),
    y: centerY + dx * Math.sin(radians) + dy * Math.cos(radians),
  };
}

/**
 * Inverse of panelPointToStage: map a stage design-space point back into a
 * panel's (or rotated box's) local border-box coordinate space.
 */
export function stagePointToPanel(panel: PanelMetrics, stageX: number, stageY: number): { x: number; y: number } {
  const originX = panel.originX ?? panel.width / 2;
  const originY = panel.originY ?? panel.height / 2;
  const dx = stageX - (panel.x + originX);
  const dy = stageY - (panel.y + originY);
  const radians = (-panel.rotate * Math.PI) / 180;
  return {
    x: originX + dx * Math.cos(radians) - dy * Math.sin(radians),
    y: originY + dx * Math.sin(radians) + dy * Math.cos(radians),
  };
}
