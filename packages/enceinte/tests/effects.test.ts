import { describe, expect, it } from 'vitest';
import {
  atmospherePresets,
  computeParallaxShift,
  effectPresets,
  effectTriggers,
  motionPreferences,
  parseEffectPreset,
  parseEffectTrigger,
  parseMotionPreference,
  parseParallaxFactor,
} from '../src/effects/presets.js';
import { parseVideoPlayPolicy, videoPlayPolicies } from '../src/media/presets.js';

describe('M4 effect & parallax preset helpers', () => {
  it('validates known presets, triggers, motion preferences and video policies', () => {
    expect(effectPresets).toEqual(['fade', 'rise', 'pop', 'flash', 'shake', 'wipe']);
    expect(effectTriggers).toEqual(['enter', 'stage', 'manual']);
    expect(atmospherePresets).toContain('rain');
    expect(atmospherePresets).toContain('motes');
    expect(videoPlayPolicies).toEqual(['visible', 'enter', 'manual']);
    expect(motionPreferences).toEqual(['auto', 'reduced']);

    expect(parseEffectPreset('RISE')).toBe('rise');
    expect(parseEffectPreset('  pop  ')).toBe('pop');
    expect(parseEffectPreset('unknown')).toBeNull();
    expect(parseEffectPreset('')).toBeNull();

    expect(parseEffectTrigger('stage')).toBe('stage');
    expect(parseEffectTrigger('manual')).toBe('manual');
    expect(parseEffectTrigger('bogus')).toBe('enter');
    expect(parseEffectTrigger(undefined)).toBe('enter');

    expect(parseVideoPlayPolicy('visible')).toBe('visible');
    expect(parseVideoPlayPolicy('enter')).toBe('enter');
    expect(parseVideoPlayPolicy('autoplay')).toBeNull();

    expect(parseMotionPreference('reduced')).toBe('reduced');
    expect(parseMotionPreference('auto')).toBe('auto');
    expect(parseMotionPreference('fast')).toBeNull();
  });

  it('parses signed parallax factors and computes bounded centered shifts', () => {
    expect(parseParallaxFactor('0.6')).toBe(0.6);
    expect(parseParallaxFactor('-0.5')).toBe(-0.5);
    expect(parseParallaxFactor('0')).toBe(0);
    expect(parseParallaxFactor('invalid')).toBe(0);

    // At viewport midpoint, shift is 0.
    expect(computeParallaxShift(450, 900, 0.8, 48)).toBe(0);
    // Above midpoint -> positive shift; below midpoint -> negative shift (symmetric).
    const above = computeParallaxShift(200, 900, 1, 48);
    const below = computeParallaxShift(700, 900, 1, 48);
    expect(above).toBeGreaterThan(0);
    expect(below).toBe(-above);
    // Far outside viewport clamps cleanly to ±range * |factor|.
    expect(computeParallaxShift(-1000, 900, 0.5, 48)).toBe(24);
    expect(computeParallaxShift(3000, 900, 0.5, 48)).toBe(-24);
    // Negative factor reverses direction.
    expect(computeParallaxShift(-1000, 900, -0.5, 48)).toBe(-24);
    // Zero factor or invalid viewport disables movement.
    expect(computeParallaxShift(200, 900, 0, 48)).toBe(0);
    expect(computeParallaxShift(200, 0, 1, 48)).toBe(0);
  });
});
