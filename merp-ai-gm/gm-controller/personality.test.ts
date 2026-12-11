import { describe, expect, it } from 'vitest';
import { GmControllerError } from './errors';
import { CHRONICLER, parsePersonality, PERSONALITY_TRAITS, PHYSICS_BENDER, PRESETS, RULES_LAWYER } from './personality';

function code(fn: () => unknown): string | undefined {
  try { fn(); } catch (e: unknown) { return e instanceof GmControllerError ? e.code : 'OTHER'; }
  return undefined;
}

describe('personality vector schema (GM-01)', () => {
  const valid = { strictness: 0.5, patience: 0.5, humor: 0.5, lethality: 0.5, improvisation: 0.5, fairness: 0.5 };

  it('has exactly six traits', () => {
    expect(PERSONALITY_TRAITS).toEqual(['strictness', 'patience', 'humor', 'lethality', 'improvisation', 'fairness']);
  });

  it('accepts values from 0 to 1 inclusive', () => {
    expect(parsePersonality(valid)).toEqual(valid);
    expect(parsePersonality({ ...valid, humor: 0, fairness: 1 })).toMatchObject({ humor: 0, fairness: 1 });
  });

  it('rejects missing traits', () => {
    for (const trait of PERSONALITY_TRAITS) {
      const partial = Object.fromEntries(Object.entries(valid).filter(([k]) => k !== trait));
      expect(code(() => parsePersonality(partial))).toBe('INVALID_PERSONALITY');
    }
  });

  it('rejects values outside [0, 1] and non-numbers', () => {
    for (const bad of [-0.01, 1.01, Number.NaN, Number.POSITIVE_INFINITY, '0.5', null]) {
      expect(code(() => parsePersonality({ ...valid, lethality: bad }))).toBe('INVALID_PERSONALITY');
    }
  });

  it('rejects unknown traits and non-objects', () => {
    expect(code(() => parsePersonality({ ...valid, cruelty: 0.5 }))).toBe('INVALID_PERSONALITY');
    expect(code(() => parsePersonality(null))).toBe('INVALID_PERSONALITY');
    expect(code(() => parsePersonality([0.5]))).toBe('INVALID_PERSONALITY');
  });
});

describe('presets (GM-02, GM-03, GM-04)', () => {
  it('Hardnosed Rules-Lawyer has the exact values', () => {
    expect(RULES_LAWYER.name).toBe('Hardnosed Rules-Lawyer');
    expect(RULES_LAWYER.personality).toEqual({ strictness: 0.95, patience: 0.3, humor: 0.1, lethality: 0.9, improvisation: 0.2, fairness: 0.95 });
  });

  it('Jovial Physics-Bender has the exact values', () => {
    expect(PHYSICS_BENDER.name).toBe('Jovial Physics-Bender');
    expect(PHYSICS_BENDER.personality).toEqual({ strictness: 0.2, patience: 0.8, humor: 0.9, lethality: 0.3, improvisation: 0.9, fairness: 0.5 });
  });

  it('Matter-of-Fact Chronicler has the exact values', () => {
    expect(CHRONICLER.name).toBe('Matter-of-Fact Chronicler');
    expect(CHRONICLER.personality).toEqual({ strictness: 0.7, patience: 0.6, humor: 0.2, lethality: 0.6, improvisation: 0.4, fairness: 0.8 });
  });

  it('every preset passes validation and is frozen', () => {
    expect(PRESETS.map((p) => p.id)).toEqual(['rules-lawyer', 'physics-bender', 'chronicler']);
    for (const preset of PRESETS) {
      expect(parsePersonality(preset.personality)).toEqual(preset.personality);
      expect(Object.isFrozen(preset.personality)).toBe(true);
    }
  });
});
