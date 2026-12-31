export const pageTypes = ['ordinary', 'cover', 'divider', 'credits', 'blank'] as const;
export type PageType = typeof pageTypes[number];

export const pagePlacements = ['auto', 'standalone', 'left', 'right', 'center'] as const;
export type PagePlacement = typeof pagePlacements[number];

export interface StageInfo {
  readonly element: HTMLElement;
  readonly id: string | null;
  readonly kind: 'page' | 'spread';
  readonly type: PageType;
  readonly placement: PagePlacement;
  readonly number: string | null;
  readonly index: number;
}

export interface StageWarning {
  element: HTMLElement;
  reason: 'invalid-page-type' | 'invalid-placement' | 'unbounded-stage';
  message: string;
}

export function parsePageType(raw: string | undefined): PageType | null {
  const value = raw?.trim();
  if (!value) return 'ordinary';
  return pageTypes.includes(value as PageType) ? (value as PageType) : null;
}

export function parsePagePlacement(raw: string | undefined): PagePlacement | null {
  const value = raw?.trim();
  if (!value) return 'auto';
  return pagePlacements.includes(value as PagePlacement) ? (value as PagePlacement) : null;
}

/** Derive authored stage metadata without mutating DOM or changing sequence. */
export function describeStage(stage: HTMLElement, index: number): { info: StageInfo; warnings: StageWarning[] } {
  const warnings: StageWarning[] = [];
  const kind: 'page' | 'spread' = stage.matches('.enc-spread') ? 'spread' : 'page';

  const parsedType = parsePageType(stage.dataset.encType);
  const type: PageType = parsedType ?? 'ordinary';
  if (parsedType === null) {
    warnings.push({
      element: stage,
      reason: 'invalid-page-type',
      message: `Unknown data-enc-type "${stage.dataset.encType}"; expected one of ${pageTypes.join(', ')}. Splash is a layout, not a page type.`,
    });
  }

  const parsedPlacement = parsePagePlacement(stage.dataset.encPlacement);
  let placement: PagePlacement;
  if (parsedPlacement === null) {
    placement = kind === 'spread' || type === 'cover' ? 'standalone' : 'auto';
    warnings.push({
      element: stage,
      reason: 'invalid-placement',
      message: `Unknown data-enc-placement "${stage.dataset.encPlacement}"; expected one of ${pagePlacements.join(', ')}.`,
    });
  } else if (kind === 'spread') {
    placement = 'standalone';
    if (parsedPlacement !== 'auto' && parsedPlacement !== 'standalone') {
      warnings.push({
        element: stage,
        reason: 'invalid-placement',
        message: `Authored spreads are always standalone; ignoring data-enc-placement="${parsedPlacement}".`,
      });
    }
  } else if (parsedPlacement === 'auto') {
    placement = type === 'cover' ? 'standalone' : 'auto';
  } else {
    placement = parsedPlacement;
  }

  const rawNumber = stage.dataset.encNumber?.trim();
  const info: StageInfo = Object.freeze({
    element: stage,
    id: stage.id || null,
    kind,
    type,
    placement,
    number: rawNumber ? rawNumber : null,
    index,
  });
  return { info, warnings };
}
