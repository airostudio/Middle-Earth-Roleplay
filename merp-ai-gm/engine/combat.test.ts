import { describe, expect, it } from 'vitest';
import { createSequentialIdSource } from './audit';
import { resolveAttack, resolveAttackWithRolls } from './combat';
import { createD100Script, createSeededRandomSource } from './random';
import { errorCode } from './test-helpers';
import { fixtureGameData } from './test-fixtures';

const data = fixtureGameData();
const base = { weaponId: 'fx-sword', ob: 30, db: 10 } as const;


describe('resolveAttackWithRolls', () => {
  it('computes roll + OB − DB and returns hits with no critical', () => {
    const result = resolveAttackWithRolls({ ...base, armorType: 'plate', attackRoll: 50 }, data, { ids: createSequentialIdSource() });
    expect(result).toMatchObject({
      weaponId: 'fx-sword', attackTableId: 'FX-AT', armorType: 'plate', ob: 30, db: 10,
      roll: 50, total: 70, hits: 4, criticalLetter: null, criticalRoll: null, critical: null, totalHits: 4, rawTableResult: '4',
    });
    expect(result.audit).toEqual([
      { id: 'roll-1', purpose: 'attack', roll: 50, modifiers: [{ label: 'OB', value: 30 }, { label: 'DB', value: -10 }], total: 70, table: 'FX-AT (plate)', row: '61–100', result: '4' },
    ]);
  });

  it('applies the severity modifier to the critical roll and adds critical hits', () => {
    const result = resolveAttackWithRolls({ ...base, armorType: 'none', attackRoll: 50, criticalRoll: 50 }, data);
    expect(result.criticalLetter).toBe('A');
    expect(result.criticalRoll).toEqual({ letter: 'A', roll: 50, modifier: -20, modified: 30 });
    expect(result.critical).toMatchObject({ tableId: 'FX-CT', roll: 30, row: '1–50', extraHits: 3 });
    expect(result.totalHits).toBe(9 + 3);
    expect(result.audit.map((a) => a.purpose)).toEqual(['attack', 'critical']);
    expect(result.audit[1]).toMatchObject({ roll: 50, modifiers: [{ label: 'severity A', value: -20 }], total: 30, table: 'FX-CT Fixture Critical' });
  });

  it('handles attack roll 1 and attack roll 100', () => {
    expect(resolveAttackWithRolls({ ...base, ob: 0, db: 0, armorType: 'plate', attackRoll: 1 }, data)).toMatchObject({ total: 1, hits: 0, critical: null });
    const high = resolveAttackWithRolls({ ...base, ob: 60, db: 0, armorType: 'none', attackRoll: 100, criticalRoll: 100 }, data);
    expect(high).toMatchObject({ total: 160, rawTableResult: '20E', criticalRoll: { letter: 'E', modifier: 20, modified: 120 } });
    expect(high.critical).toMatchObject({ deathInRounds: 0, extraHits: 15 });
  });

  it('allows totals below zero (DB larger than roll + OB)', () => {
    expect(resolveAttackWithRolls({ ...base, ob: 0, db: 80, armorType: 'none', attackRoll: 5 }, data)).toMatchObject({ total: -75, hits: 0 });
  });

  it('requires a critical roll when the table produces a critical', () => {
    expect(errorCode(() => resolveAttackWithRolls({ ...base, armorType: 'none', attackRoll: 50 }, data))).toBe('INVALID_INPUT');
  });

  it('rejects invalid rolls, bonuses, weapons and armor types', () => {
    expect(errorCode(() => resolveAttackWithRolls({ ...base, armorType: 'plate', attackRoll: 0 }, data))).toBe('INVALID_INPUT');
    expect(errorCode(() => resolveAttackWithRolls({ ...base, armorType: 'plate', attackRoll: 101 }, data))).toBe('INVALID_INPUT');
    expect(errorCode(() => resolveAttackWithRolls({ ...base, ob: 1.5, armorType: 'plate', attackRoll: 50 }, data))).toBe('INVALID_INPUT');
    expect(errorCode(() => resolveAttackWithRolls({ ...base, armorType: 'none', attackRoll: 50, criticalRoll: 0 }, data))).toBe('INVALID_INPUT');
    expect(errorCode(() => resolveAttackWithRolls({ ...base, weaponId: 'broadsword', armorType: 'plate', attackRoll: 50 }, data))).toBe('UNKNOWN_WEAPON');
    expect(errorCode(() => resolveAttackWithRolls({ ...base, armorType: 'mithril', attackRoll: 50 }, data))).toBe('UNKNOWN_ARMOR_TYPE');
  });

  it('is deterministic and JSON-serializable', () => {
    const input = { ...base, armorType: 'none', attackRoll: 90, criticalRoll: 77 } as const;
    const a = resolveAttackWithRolls(input, data, { ids: createSequentialIdSource() });
    expect(resolveAttackWithRolls(input, data, { ids: createSequentialIdSource() })).toEqual(a);
    expect(JSON.parse(JSON.stringify(a))).toEqual(a);
  });
});

describe('resolveAttack', () => {
  it('rolls only the attack die when there is no critical', () => {
    const result = resolveAttack(30, 10, 'fx-sword', 'plate', { random: createD100Script([50]), data });
    expect(result).toMatchObject({ roll: 50, total: 70, hits: 4, critical: null });
  });

  it('rolls the critical die only when the attack produces a critical', () => {
    const result = resolveAttack(30, 10, 'fx-sword', 'none', { random: createD100Script([50, 50]), data });
    expect(result).toMatchObject({ roll: 50, total: 70, criticalRoll: { roll: 50, modified: 30 }, totalHits: 12 });
  });

  it('handles roll 1 and roll 100 from the dice', () => {
    expect(resolveAttack(0, 0, 'fx-sword', 'none', { random: createD100Script([1]), data })).toMatchObject({ roll: 1, hits: 0 });
    expect(resolveAttack(0, 0, 'fx-sword', 'none', { random: createD100Script([100, 100]), data })).toMatchObject({
      roll: 100, criticalRoll: { roll: 100, modified: 80 },
    });
  });

  it('returns a valid result shape with the default crypto dice', () => {
    for (let i = 0; i < 500; i += 1) {
      const r = resolveAttack(50, 20, 'fx-sword', 'none', { data });
      expect(r.roll).toBeGreaterThanOrEqual(1);
      expect(r.roll).toBeLessThanOrEqual(100);
      expect(r.total).toBe(r.roll + 30);
      expect(r.critical === null).toBe(r.criticalLetter === null);
      expect(r.totalHits).toBe(r.hits + (r.critical?.extraHits ?? 0));
    }
  });

  it('reproduces the same fight from the same seed', () => {
    const run = (seed: number): unknown[] => {
      const random = createSeededRandomSource(seed);
      const ids = createSequentialIdSource();
      return Array.from({ length: 10 }, () => resolveAttack(40, 15, 'fx-sword', 'none', { random, data, ids }));
    };
    expect(run(7)).toEqual(run(7));
  });

  it('rejects unknown weapons against the shipped /data (weapons not transcribed yet)', () => {
    expect(errorCode(() => resolveAttack(50, 20, 'broadsword', 'plate'))).toBe('UNKNOWN_WEAPON');
  });
});
