import { describe, expect, it } from 'vitest';
import { describeStage, pagePlacements, pageTypes, parsePagePlacement, parsePageType } from '../src/composition/stages';

function fakeStage({ id = '', spread = false, dataset = {} }: {
  id?: string;
  spread?: boolean;
  dataset?: Record<string, string | undefined>;
} = {}): HTMLElement {
  return {
    id,
    dataset,
    matches: (selector: string) => selector === '.enc-spread' ? spread : !spread,
  } as unknown as HTMLElement;
}

describe('page type and placement parsing', () => {
  it('accepts all documented page types and defaults empty values to ordinary', () => {
    expect(parsePageType(undefined)).toBe('ordinary');
    expect(parsePageType('')).toBe('ordinary');
    expect(parsePageType('   ')).toBe('ordinary');
    for (const type of pageTypes) expect(parsePageType(type)).toBe(type);
  });

  it('rejects splash and unrecognized page types', () => {
    expect(parsePageType('splash')).toBeNull();
    expect(parsePageType('title')).toBeNull();
  });

  it('accepts all documented placement hints and defaults empty values to auto', () => {
    expect(parsePagePlacement(undefined)).toBe('auto');
    expect(parsePagePlacement('')).toBe('auto');
    for (const placement of pagePlacements) expect(parsePagePlacement(placement)).toBe(placement);
    expect(parsePagePlacement('top')).toBeNull();
  });
});

describe('stage metadata description', () => {
  it('defaults omitted type to ordinary and auto placement', () => {
    const stage = fakeStage({ id: 'page-01', dataset: { encNumber: '1' } });
    const { info, warnings } = describeStage(stage, 0);
    expect(warnings).toEqual([]);
    expect(info).toEqual({
      element: stage, id: 'page-01', kind: 'page', type: 'ordinary',
      placement: 'auto', number: '1', index: 0,
    });
    expect(Object.isFrozen(info)).toBe(true);
  });

  it('resolves covers to standalone by default while allowing explicit placement overrides', () => {
    const cover = fakeStage({ id: 'cover', dataset: { encType: 'cover' } });
    expect(describeStage(cover, 0)).toMatchObject({
      warnings: [],
      info: { id: 'cover', kind: 'page', type: 'cover', placement: 'standalone', number: null },
    });

    const forcedCover = fakeStage({ id: 'back-cover', dataset: { encType: 'cover', encPlacement: 'left' } });
    expect(describeStage(forcedCover, 1)).toMatchObject({
      warnings: [],
      info: { type: 'cover', placement: 'left' },
    });
  });

  it('keeps authored spreads standalone and warns if a spread requests left/right/center pairing', () => {
    const spread = fakeStage({ id: 'spread-01', spread: true, dataset: { encType: 'divider' } });
    expect(describeStage(spread, 2)).toMatchObject({
      warnings: [],
      info: { kind: 'spread', type: 'divider', placement: 'standalone' },
    });

    const invalidSpread = fakeStage({ id: 'spread-02', spread: true, dataset: { encPlacement: 'left' } });
    const result = describeStage(invalidSpread, 3);
    expect(result.info.placement).toBe('standalone');
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]!.reason).toBe('invalid-placement');
  });

  it('falls back safely with diagnostics on invalid page types or placement values', () => {
    const bad = fakeStage({ id: 'bad', dataset: { encType: 'splash', encPlacement: 'floating' } });
    const result = describeStage(bad, 4);
    expect(result.info).toMatchObject({ type: 'ordinary', placement: 'auto', number: null });
    expect(result.warnings.map((warning) => warning.reason)).toEqual(['invalid-page-type', 'invalid-placement']);
  });
});
