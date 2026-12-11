import { describe, expect, it } from 'vitest';
import { FULL_PP_RECOVERY_REST_HOURS, SPELL_LEARNING_PERCENT_PER_RANK } from './rules';
import {
  attemptSpellListLearning, castSpell, castSpellFromList, restorePowerPoints, spellListLearningChance, spellPowerPointCost,
} from './spells';
import { errorCode } from './test-helpers';
import { fixtureGameData } from './test-fixtures';

const data = fixtureGameData();

describe('spell list learning (ENG-08)', () => {
  it('gives ranks × 20% chance, capped at 100% (automatic from rank 5)', () => {
    expect(SPELL_LEARNING_PERCENT_PER_RANK).toBe(20);
    expect([0, 1, 2, 3, 4, 5, 6, 9].map(spellListLearningChance)).toEqual([0, 20, 40, 60, 80, 100, 100, 100]);
  });

  it('learns when roll ≤ chance and resets ranks to 0', () => {
    expect(attemptSpellListLearning({ ranks: 2, roll: 40 })).toMatchObject({ ranks: 2, chance: 40, roll: 40, learned: true, ranksAfter: 0 });
    expect(attemptSpellListLearning({ ranks: 2, roll: 41 })).toMatchObject({ ranks: 2, chance: 40, roll: 41, learned: false, ranksAfter: 2 });
  });

  it('handles roll 1 and roll 100', () => {
    expect(attemptSpellListLearning({ ranks: 1, roll: 1 }).learned).toBe(true);
    expect(attemptSpellListLearning({ ranks: 0, roll: 1 }).learned).toBe(false);
    expect(attemptSpellListLearning({ ranks: 4, roll: 100 }).learned).toBe(false);
    expect(attemptSpellListLearning({ ranks: 5, roll: 100 })).toMatchObject({ chance: 100, learned: true, ranksAfter: 0 });
  });

  it('rejects invalid ranks and rolls', () => {
    expect(errorCode(() => attemptSpellListLearning({ ranks: -1, roll: 50 }))).toBe('INVALID_INPUT');
    expect(errorCode(() => attemptSpellListLearning({ ranks: 1.5, roll: 50 }))).toBe('INVALID_INPUT');
    expect(errorCode(() => attemptSpellListLearning({ ranks: 1, roll: 0 }))).toBe('INVALID_INPUT');
    expect(errorCode(() => attemptSpellListLearning({ ranks: 1, roll: 101 }))).toBe('INVALID_INPUT');
  });
});

describe('power points and casting', () => {
  const caster = { level: 5, currentPP: 6, knownListIds: ['fx-list'] } as const;

  it('costs PP equal to spell level', () => {
    expect([1, 3, 10].map(spellPowerPointCost)).toEqual([1, 3, 10]);
    expect(errorCode(() => spellPowerPointCost(0))).toBe('INVALID_INPUT');
  });

  it('deducts PP for a valid cast', () => {
    expect(castSpell(caster, { listId: 'fx-list', spellLevel: 3 })).toEqual({
      listId: 'fx-list', spellLevel: 3, ppCost: 3, ppBefore: 6, ppAfter: 3, cast: true, refusal: null,
    });
  });

  it('allows a spell at exactly the caster level and spending every PP', () => {
    expect(castSpell({ ...caster, currentPP: 5 }, { listId: 'fx-list', spellLevel: 5 })).toMatchObject({ cast: true, ppAfter: 0 });
  });

  it('refuses unknown lists, spells above caster level, and short PP without spending PP', () => {
    expect(castSpell(caster, { listId: 'other', spellLevel: 1 })).toMatchObject({ cast: false, refusal: 'LIST_NOT_KNOWN', ppAfter: 6 });
    expect(castSpell(caster, { listId: 'fx-list', spellLevel: 6 })).toMatchObject({ cast: false, refusal: 'SPELL_LEVEL_TOO_HIGH', ppAfter: 6 });
    expect(castSpell({ ...caster, currentPP: 2 }, { listId: 'fx-list', spellLevel: 3 })).toMatchObject({ cast: false, refusal: 'INSUFFICIENT_PP', ppAfter: 2 });
  });

  it('casts by spell ID using the level from data', () => {
    expect(castSpellFromList(caster, 'fx-list', 'fx-glow', data)).toMatchObject({ spellId: 'fx-glow', spellName: 'Glow', spellLevel: 3, cast: true, ppAfter: 3 });
    expect(castSpellFromList(caster, 'fx-list', 'fx-blaze', data)).toMatchObject({ cast: false, refusal: 'SPELL_LEVEL_TOO_HIGH' });
  });

  it('rejects unknown lists and spells in data', () => {
    expect(errorCode(() => castSpellFromList(caster, 'nope', 'fx-glow', data))).toBe('UNKNOWN_SPELL_LIST');
    expect(errorCode(() => castSpellFromList(caster, 'fx-list', 'nope', data))).toBe('UNKNOWN_SPELL');
    expect(() => castSpellFromList(caster, 'fx-empty', 'x', data)).toThrow(/spells not transcribed/);
  });

  it('knows the shipped list headers but has no spells yet', () => {
    expect(errorCode(() => castSpellFromList(caster, 'fire-law', 'anything'))).toBe('UNKNOWN_SPELL');
  });

  it('restores PP to maximum after 8 hours of rest, not before', () => {
    expect(FULL_PP_RECOVERY_REST_HOURS).toBe(8);
    expect(restorePowerPoints(2, 10, 8)).toEqual({ hoursRested: 8, ppBefore: 2, ppAfter: 10, restored: true });
    expect(restorePowerPoints(2, 10, 7.5)).toEqual({ hoursRested: 7.5, ppBefore: 2, ppAfter: 2, restored: false });
    expect(errorCode(() => restorePowerPoints(11, 10, 8))).toBe('INVALID_INPUT');
    expect(errorCode(() => restorePowerPoints(2, 10, -1))).toBe('INVALID_INPUT');
  });
});
