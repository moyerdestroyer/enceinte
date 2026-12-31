import { formatReaderHash, parseReaderHash } from '../src/reader/history';
import { describe, expect, it } from 'vitest';
import { buildSpreads, findSpreadIndex } from '../src/reader/spreads';
import type { SpreadStage } from '../src/reader/spreads';

const stage = (index: number, placement: SpreadStage['placement'] = 'auto', kind: SpreadStage['kind'] = 'page'): SpreadStage => ({
  index, kind, placement,
});

describe('synthetic spread pairing', () => {
  it('keeps covers and authored spreads standalone while pairing ordinary pages in LTR', () => {
    const stages = [
      stage(0, 'standalone'), // cover
      stage(1, 'auto'),
      stage(2, 'auto'),
      stage(3, 'auto'),
      stage(4, 'standalone', 'spread'), // true authored spread
      stage(5, 'auto'),
      stage(6, 'auto'),
    ];
    expect(buildSpreads(stages, 'ltr')).toEqual([
      [0],
      [1, 2],
      [3],
      [4],
      [5, 6],
    ]);
  });

  it('respects explicit left/right/center placements in LTR', () => {
    const stages = [
      stage(0, 'right'), // forces right without a preceding left -> solo
      stage(1, 'left'),
      stage(2, 'right'),
      stage(3, 'center'),
      stage(4, 'left'),
      stage(5, 'left'), // starts a new left pair, flushing 4 solo
      stage(6, 'auto'),
    ];
    expect(buildSpreads(stages, 'ltr')).toEqual([
      [0],
      [1, 2],
      [3],
      [4],
      [5, 6],
    ]);
  });

  it('flips first/second pairing slots for RTL reading direction while preserving reading order', () => {
    const stages = [
      stage(0, 'standalone'), // cover
      stage(1, 'left'), // second slot in RTL with no preceding right -> solo
      stage(2, 'right'), // first slot in RTL
      stage(3, 'left'), // completes [2, 3] in RTL reading order
      stage(4, 'right'),
      stage(5, 'right'), // starts new RTL pair, flushing 4 solo
      stage(6, 'auto'),
    ];
    expect(buildSpreads(stages, 'rtl')).toEqual([
      [0],
      [1],
      [2, 3],
      [4],
      [5, 6],
    ]);
  });

  it('never pairs auto stages that are not adjacent siblings', () => {
    const stages: SpreadStage[] = [
      stage(0, 'auto'),
      { ...stage(1, 'auto'), adjacent: false }, // separated by a prose interlude or grouping section
      stage(2, 'auto'),
      stage(3, 'auto'),
    ];
    expect(buildSpreads(stages, 'ltr')).toEqual([
      [0],
      [1, 2],
      [3],
    ]);
  });

  it('flushes an explicit first-slot page when the second-slot page is not adjacent', () => {
    const stages: SpreadStage[] = [
      stage(0, 'left'),
      { ...stage(1, 'right'), adjacent: false }, // right page lives in another container
      stage(2, 'auto'),
    ];
    expect(buildSpreads(stages, 'ltr')).toEqual([
      [0],
      [1],
      [2],
    ]);
  });

  it('finds the spread group containing any stage index', () => {
    const spreads = [[0], [1, 2], [3], [4, 5]];
    expect(findSpreadIndex(spreads, 0)).toBe(0);
    expect(findSpreadIndex(spreads, 2)).toBe(1);
    expect(findSpreadIndex(spreads, 5)).toBe(3);
    expect(findSpreadIndex(spreads, 99)).toBe(0);
  });
});

describe('reader deep-link hash helpers', () => {
  it.each(["part@10", "100%25", "雪#1", "%40"])("round trips %s with an offset", pageId => {
    expect(parseReaderHash(formatReaderHash(pageId, 0.42))).toEqual({ pageId, offsetY: 0.42 });
  });
  it('parses stage IDs with optional normalized vertical offset', () => {
    expect(parseReaderHash('#page-02')).toEqual({ pageId: 'page-02', offsetY: 0 });
    expect(parseReaderHash('#chase@45')).toEqual({ pageId: 'chase', offsetY: 0.45 });
    expect(parseReaderHash('#spread-01@100')).toEqual({ pageId: 'spread-01', offsetY: 1 });
    expect(parseReaderHash('#01')).toEqual({ pageId: '01', offsetY: 0 });
    expect(parseReaderHash('#ch1.p2@25')).toEqual({ pageId: 'ch1.p2', offsetY: 0.25 });
    expect(parseReaderHash('')).toBeNull();
    expect(parseReaderHash('#@50')).toBeNull();
    expect(parseReaderHash('#bad@120')).toBeNull();
  });

  it('formats stable hashes cleanly', () => {
    expect(formatReaderHash('page-01', 0)).toBe('#page-01');
    expect(formatReaderHash('chase', 0.424)).toBe('#chase@42');
    expect(formatReaderHash('chase', 1.4)).toBe('#chase@100');
  });
});
