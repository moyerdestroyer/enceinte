import { layoutOffset, layoutSize, rotationOf } from '../geometry/layout.js';

interface Member {
  stage: HTMLElement | null;
  style: CSSStyleDeclaration;
}

export function paragraphGroup(balloon: HTMLElement) {
  const parent = balloon.parentElement;
  return balloon.matches('p, .enc-balloon') && parent?.classList.contains('enc-balloon-group') ? parent : null;
}

/** Resolve authored links in DOM order. The earliest member hosts the outline. */
export function connectedBalloons(
  balloonMeta: ReadonlyMap<HTMLElement, Member>,
  warnConnection: (balloon: HTMLElement, message: string) => void,
) {
  const balloons = [...balloonMeta.keys()];
  const byStageId = new Map<HTMLElement, Map<string, HTMLElement>>();
  for (const [balloon, { stage }] of balloonMeta) {
    if (stage && balloon.id) {
      const map = byStageId.get(stage) ?? new Map<string, HTMLElement>();
      if (!map.has(balloon.id)) map.set(balloon.id, balloon);
      byStageId.set(stage, map);
    }
  }

  // Build connected balloon groups from valid data-enc-connect references.
  const uf = new Map<HTMLElement, HTMLElement>(balloons.map((b) => [b, b]));
  const findRoot = (b: HTMLElement): HTMLElement => {
    let cur = b;
    while (uf.get(cur) !== cur) cur = uf.get(cur)!;
    return cur;
  };

  const anchors = new Map<HTMLElement, HTMLElement>();
  for (const balloon of balloons) {
    const group = paragraphGroup(balloon);
    if (group) {
      const first = anchors.get(group);
      if (first) uf.set(findRoot(balloon), findRoot(first));
      else anchors.set(group, balloon);
    }
    const rawConnect = balloon.dataset.encConnect?.trim();
    if (!rawConnect) continue;
    const meta = balloonMeta.get(balloon)!;
    if (!meta.stage) {
      warnConnection(balloon, 'data-enc-connect requires balloons inside an authored stage.');
      continue;
    }
    const ids = rawConnect.split(/\s+/).filter(Boolean);
    for (const id of ids) {
      const target = byStageId.get(meta.stage)?.get(id);
      const targetMeta = target ? balloonMeta.get(target) : undefined;
      if (!target || target === balloon || !targetMeta) {
        warnConnection(balloon, `Unknown or invalid data-enc-connect target "${id}".`);
        continue;
      }
      // Hidden stage slots have no offset parent. Validate their geometry on entry.
      if (meta.stage.closest('.enc-stage-slot[data-enc-hidden]')) continue;
      const sameParent = balloon.offsetParent !== null && balloon.offsetParent === target.offsetParent;
      const rotA = rotationOf(balloon);
      const rotB = rotationOf(target);
      const sameRot = !Number.isNaN(rotA) && !Number.isNaN(rotB) && Math.abs(rotA - rotB) <= 0.01;
      const sameBand = meta.style.zIndex === targetMeta.style.zIndex;
      if (!sameParent || !sameRot || !sameBand) {
        warnConnection(balloon, `Connected balloons must share the same coordinate container, rotation and layer band ("${id}").`);
        continue;
      }
      uf.set(findRoot(balloon), findRoot(target));
    }
  }

  const components = new Map<HTMLElement, HTMLElement[]>();
  for (const balloon of balloons) {
    const groupRoot = findRoot(balloon);
    const list = components.get(groupRoot) ?? [];
    list.push(balloon);
    components.set(groupRoot, list);
  }

  return components.values();
}

export interface BalloonOverlap {
  readonly first: HTMLElement;
  readonly second: HTMLElement;
  readonly stage: HTMLElement;
  /** Fraction (0–1) of the smaller balloon's area covered by the overlap. */
  readonly ratio: number;
}

/**
 * Inspect a stage or reader root for significantly overlapping unconnected balloons.
 * Connected `data-enc-connect` pairs are excluded because they intentionally merge.
 */
export function findBalloonOverlaps(scope: Element, minRatio = 0.15): BalloonOverlap[] {
  const win = scope.ownerDocument.defaultView;
  if (!win) return [];
  const balloons = [...scope.querySelectorAll<HTMLElement>('.enc-balloon')]
    .filter((balloon) => balloon.closest('[data-enc-hidden]') === null);
  const meta = new Map<HTMLElement, Member>();
  for (const balloon of balloons) {
    meta.set(balloon, {
      stage: balloon.closest<HTMLElement>('.enc-page, .enc-spread'),
      style: win.getComputedStyle(balloon),
    });
  }
  const groupOf = new Map<HTMLElement, number>();
  let groupId = 0;
  for (const group of connectedBalloons(meta, () => {})) {
    if (group.length < 2) continue;
    const id = ++groupId;
    for (const member of group) groupOf.set(member, id);
  }
  const boxesByStage = new Map<HTMLElement, { balloon: HTMLElement; x: number; y: number; w: number; h: number }[]>();
  for (const balloon of balloons) {
    const stage = meta.get(balloon)?.stage;
    if (!stage) continue;
    const off = layoutOffset(balloon, stage);
    const size = layoutSize(balloon);
    if (!off || !(size.width > 0) || !(size.height > 0)) continue;
    const list = boxesByStage.get(stage) ?? [];
    list.push({ balloon, x: off.x, y: off.y, w: size.width, h: size.height });
    boxesByStage.set(stage, list);
  }
  const overlaps: BalloonOverlap[] = [];
  for (const [stage, list] of boxesByStage) {
    for (let i = 0; i < list.length; i++) {
      const a = list[i]!;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j]!;
        const gA = groupOf.get(a.balloon);
        if (gA !== undefined && gA === groupOf.get(b.balloon)) continue;
        const ix = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
        const iy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
        if (ix <= 12 || iy <= 12) continue;
        const smallerArea = Math.min(a.w * a.h, b.w * b.h);
        const ratio = smallerArea > 0 ? (ix * iy) / smallerArea : 0;
        if (ratio > minRatio) overlaps.push({ first: a.balloon, second: b.balloon, stage, ratio });
      }
    }
  }
  return overlaps;
}
