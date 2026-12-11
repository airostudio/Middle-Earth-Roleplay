import { describe, expect, it } from 'vitest';
import { createD100Script } from './random';
import { resolveAttack, resolveAttackWithRolls } from './combat';
import { lookupFumbleTable, lookupStatBonus } from './lookup';
import { errorCode } from './test-helpers';
import { fixtureGameData } from './test-fixtures';

const data = fixtureGameData();
const axe = { weaponId: 'fx-axe', ob: 80, db: 0, armorType: 'none' } as const;

describe('lookupFumbleTable (ENG-06)', () => {
  it('returns the full fumble row', () => {
    expect(lookupFumbleTable('FX-FT', 95, data)).toEqual({
      tableId: 'FX-FT', tableName: 'Fixture Fumble', roll: 95, row: '91+', description: 'Strikes own foot.',
      extraHits: 4, bleedingPerRound: 0, stunRounds: 1, stunNoParryRounds: 0, mustParryRounds: 0,
      activityPenalty: 0, attackerBonus: 0, incapacitated: false, unconscious: false, deathInRounds: null,
    });
  });

  it('handles roll 1, roll 100 and row boundaries', () => {
    expect(lookupFumbleTable('FX-FT', 1, data).row).toBe('≤40');
    expect(lookupFumbleTable('FX-FT', 40, data).description).toBe('Stumbles.');
    expect(lookupFumbleTable('FX-FT', 41, data).description).toBe('Drops weapon.');
    expect(lookupFumbleTable('FX-FT', 100, data).row).toBe('91+');
  });

  it('rejects unknown tables and non-integer rolls; reports untranscribed rows', () => {
    expect(errorCode(() => lookupFumbleTable('FT-9', 50, data))).toBe('UNKNOWN_TABLE');
    expect(errorCode(() => lookupFumbleTable('FX-FT', 5.5, data))).toBe('INVALID_INPUT');
    expect(errorCode(() => lookupFumbleTable('FT-1', 50))).toBe('TABLE_ROW_MISSING');
  });
});

describe('fumbles in combat', () => {
  it('an unmodified roll within the weapon fumble range fumbles, whatever the OB', () => {
    const r = resolveAttackWithRolls({ ...axe, attackRoll: 3, fumbleRoll: 95 }, data);
    expect(r).toMatchObject({ roll: 3, total: 83, hits: 0, critical: null, rawTableResult: null, totalHits: 0 });
    expect(r.fumble).toMatchObject({ tableId: 'FX-FT', attackRoll: 3, roll: 95, description: 'Strikes own foot.', extraHits: 4 });
    expect(r.audit.map((a) => [a.purpose, a.result])).toEqual([['attack', 'fumble (unmodified 3 ≤ 3)'], ['fumble', 'Strikes own foot.']]);
  });

  it('a roll just above the range resolves normally', () => {
    expect(resolveAttackWithRolls({ ...axe, attackRoll: 4, criticalRoll: 50 }, data)).toMatchObject({ fumble: null, total: 84, rawTableResult: '9A' });
  });

  it('weapons without a fumble range never fumble', () => {
    expect(resolveAttackWithRolls({ ...axe, weaponId: 'fx-sword', attackRoll: 1, criticalRoll: 50 }, data)).toMatchObject({ fumble: null, total: 81 });
  });

  it('requires a fumble roll when the attack fumbles', () => {
    expect(errorCode(() => resolveAttackWithRolls({ ...axe, attackRoll: 1 }, data))).toBe('INVALID_INPUT');
    expect(errorCode(() => resolveAttackWithRolls({ ...axe, attackRoll: 1, fumbleRoll: 101 }, data))).toBe('INVALID_INPUT');
  });

  it('resolveAttack rolls the fumble die only on a fumble', () => {
    expect(resolveAttack(80, 0, 'fx-axe', 'none', { random: createD100Script([2, 50]), data }).fumble).toMatchObject({ roll: 50, description: 'Drops weapon.' });
    expect(resolveAttack(0, 0, 'fx-axe', 'plate', { random: createD100Script([50]), data })).toMatchObject({ fumble: null, hits: 2 });
  });
});

describe('lookupStatBonus (ENG-14)', () => {
  it('returns the bonus for every row, boundaries included', () => {
    expect([1, 10, 11, 89, 90, 99, 100, 102].map((s) => lookupStatBonus(s, data).bonus)).toEqual([-10, -10, 0, 0, 5, 5, 15, 15]);
    expect(lookupStatBonus(95, data)).toEqual({ tableId: 'BT-1', stat: 95, row: '90–99', bonus: 5 });
  });

  it('rejects non-integer stats and unknown tables; reports the untranscribed shipped table', () => {
    expect(errorCode(() => lookupStatBonus(50.5, data))).toBe('INVALID_INPUT');
    expect(errorCode(() => lookupStatBonus(50, data, 'BT-9'))).toBe('UNKNOWN_TABLE');
    expect(errorCode(() => lookupStatBonus(50))).toBe('TABLE_ROW_MISSING');
  });
});
