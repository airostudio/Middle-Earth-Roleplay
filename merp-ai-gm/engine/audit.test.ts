import { describe, expect, it } from 'vitest';
import { createAuditEntry, createSequentialIdSource, cryptoIdSource, parseRollAuditEntry, type RollAuditEntry } from './audit';
import { resolveAttackWithRolls } from './combat';
import { resolveManeuver } from './maneuvers';
import { attemptSpellListLearning } from './spells';
import { errorCode } from './test-helpers';
import { fixtureGameData } from './test-fixtures';

const data = fixtureGameData();

/** Every resolution that consumes a roll, with deterministic IDs. */
function allAudits(): RollAuditEntry[] {
  const ids = createSequentialIdSource();
  return [
    ...resolveAttackWithRolls({ weaponId: 'fx-sword', ob: 30, db: 10, armorType: 'none', attackRoll: 50, criticalRoll: 50 }, data, { ids }).audit,
    ...resolveAttackWithRolls({ weaponId: 'fx-axe', ob: 30, db: 10, armorType: 'none', attackRoll: 2, fumbleRoll: 95 }, data, { ids }).audit,
    ...resolveManeuver({ kind: 'static', roll: 60, skillBonus: 35, difficulty: 'hard' }, { ids }).audit,
    ...attemptSpellListLearning({ ranks: 2, roll: 40 }, { ids }).audit,
  ];
}

describe('roll audit record (ENG-03)', () => {
  it('every rolled resolution returns audit entries with unique IDs, purpose, roll, modifiers and total', () => {
    const audits = allAudits();
    expect(audits.map((a) => a.purpose)).toEqual(['attack', 'critical', 'attack', 'fumble', 'maneuver', 'spell-learning']);
    expect(audits.map((a) => a.id)).toEqual(['roll-1', 'roll-2', 'roll-3', 'roll-4', 'roll-5', 'roll-6']);
    for (const a of audits) expect(a.total).toBe(a.roll + a.modifiers.reduce((s, m) => s + m.value, 0));
    expect(audits[4]).toMatchObject({ roll: 60, total: 85, table: null, row: null, result: 'failure (total 85 vs > 100)' });
    expect(audits[5]).toMatchObject({ roll: 40, total: 40, result: 'learned (roll ≤ 40% needed; 2 ranks)' });
  });

  it('entries are deeply frozen', () => {
    for (const a of allAudits()) {
      expect(Object.isFrozen(a)).toBe(true);
      expect(Object.isFrozen(a.modifiers)).toBe(true);
      for (const m of a.modifiers) expect(Object.isFrozen(m)).toBe(true);
    }
    const result = resolveManeuver({ kind: 'static', roll: 60, skillBonus: 35, difficulty: 'hard' });
    expect(Object.isFrozen(result.audit)).toBe(true);
    expect(() => { (result.audit[0] as { roll: number }).roll = 1; }).toThrow(TypeError);
  });

  it('round-trips through JSON losslessly', () => {
    for (const a of allAudits()) {
      const restored = parseRollAuditEntry(JSON.parse(JSON.stringify(a)));
      expect(restored).toEqual(a);
      expect(Object.isFrozen(restored)).toBe(true);
    }
  });

  it('rejects malformed or tampered entries on deserialization', () => {
    const good = JSON.parse(JSON.stringify(allAudits()[0])) as Record<string, unknown>;
    expect(errorCode(() => parseRollAuditEntry({ ...good, total: 999 }))).toBe('INVALID_INPUT');
    expect(errorCode(() => parseRollAuditEntry({ ...good, purpose: 'cheat' }))).toBe('INVALID_INPUT');
    expect(errorCode(() => parseRollAuditEntry({ ...good, roll: 0 }))).toBe('INVALID_INPUT');
    expect(errorCode(() => parseRollAuditEntry({ ...good, id: '' }))).toBe('INVALID_INPUT');
    expect(errorCode(() => parseRollAuditEntry({ ...good, extra: 1 }))).toBe('INVALID_INPUT');
    expect(errorCode(() => parseRollAuditEntry({ ...good, modifiers: [{ label: 'OB', value: 1.5 }] }))).toBe('INVALID_INPUT');
    expect(errorCode(() => parseRollAuditEntry('nope'))).toBe('INVALID_INPUT');
  });

  it('computes total from roll + modifiers', () => {
    const e = createAuditEntry(createSequentialIdSource('x'), { purpose: 'maneuver', roll: 10, modifiers: [{ label: 'a', value: 5 }, { label: 'b', value: -20 }], table: null, row: null, result: 'r' });
    expect(e).toMatchObject({ id: 'x-1', total: -5 });
  });

  it('uses crypto UUIDs by default', () => {
    const ids = new Set(Array.from({ length: 100 }, () => cryptoIdSource.nextId()));
    expect(ids.size).toBe(100);
    for (const id of ids) expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});
