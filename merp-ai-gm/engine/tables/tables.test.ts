import { describe, expect, it } from 'vitest';
import { EngineError } from '../errors';
import { buildGameData, DEFAULT_GAME_DATA } from '../game-data';
import { fixtureRaw } from '../test-fixtures';
import { parseAttackCell } from './attack-table';

function expectInvalid(mutate: (raw: ReturnType<typeof fixtureRaw>) => void, message: RegExp): void {
  const raw = fixtureRaw();
  mutate(raw);
  let error: unknown;
  try {
    buildGameData(raw);
  } catch (e: unknown) {
    error = e;
  }
  expect(error).toBeInstanceOf(EngineError);
  expect((error as EngineError).code).toBe('INVALID_TABLE_DATA');
  expect((error as EngineError).message).toMatch(message);
}

function attackTable(raw: ReturnType<typeof fixtureRaw>, i = 0): Record<string, unknown> {
  const table = raw.attackTables.tables[i];
  if (table === undefined) throw new Error('fixture missing');
  return table;
}

describe('parseAttackCell', () => {
  it('parses hits with and without a critical letter', () => {
    expect(parseAttackCell('0')).toEqual({ raw: '0', hits: 0, criticalLetter: null });
    expect(parseAttackCell('4')).toEqual({ raw: '4', hits: 4, criticalLetter: null });
    expect(parseAttackCell('15B')).toEqual({ raw: '15B', hits: 15, criticalLetter: 'B' });
  });

  it('rejects malformed cells', () => {
    for (const bad of ['', '15F', 'B', '-3', '04', '15 B', '1.5']) expect(parseAttackCell(bad)).toBeNull();
  });
});

describe('table data validation', () => {
  it('accepts well-formed data', () => {
    const data = buildGameData(fixtureRaw());
    expect([...data.attackTables.keys()]).toEqual(['FX-AT', 'FX-GAP']);
    expect([...data.critical.tables.keys()]).toEqual(['FX-CT']);
    expect(data.weapons.get('fx-sword')?.criticalTableId).toBe('FX-CT');
  });

  it('validates the shipped /data files at load', () => {
    expect([...DEFAULT_GAME_DATA.attackTables.keys()]).toEqual(['AT-1', 'AT-3', 'AT-5']);
    expect([...DEFAULT_GAME_DATA.critical.tables.keys()]).toEqual(['CT-1', 'CT-2', 'CT-3']);
    expect(DEFAULT_GAME_DATA.critical.severityModifiers).toEqual({ A: -20, B: -10, C: 0, D: 10, E: 20 });
    for (const table of DEFAULT_GAME_DATA.attackTables.values()) {
      expect(table.armorTypes).toEqual(['plate', 'chain', 'rigid-leather', 'soft-leather', 'no-armor']);
      // Nothing has been transcribed and verified yet: the data must say so.
      expect(table.verified).toBe(false);
      expect(table.todo).toMatch(/TODO/);
    }
  });

  it('rejects a non-object root and a wrong schema version', () => {
    expect(() => buildGameData({ ...fixtureRaw(), attackTables: [] })).toThrow(/attack-tables\.json: expected an object/);
    expectInvalid((raw) => { raw.criticalTables.schemaVersion = 2; }, /schemaVersion: expected 1, got 2/);
  });

  it('rejects malformed attack cells with their path', () => {
    expectInvalid((raw) => {
      const rows = attackTable(raw)['rows'] as { results: Record<string, string> }[];
      const row = rows[2];
      if (row) row.results['none'] = '15X';
    }, /tables\[0\]\.rows\[2\]\.results\.none: cell "15X"/);
  });

  it('rejects a missing armor-type cell and unknown (typo) fields', () => {
    expectInvalid((raw) => {
      const rows = attackTable(raw)['rows'] as { results: Record<string, string> }[];
      if (rows[0]) delete rows[0].results['plate'];
    }, /results\.plate: missing required field/);
    expectInvalid((raw) => { attackTable(raw)['armourTypes'] = []; }, /armourTypes: unknown field/);
  });

  it('rejects overlapping, unordered and inverted rows', () => {
    expectInvalid((raw) => {
      const rows = attackTable(raw)['rows'] as { min: number | null }[];
      if (rows[2]) rows[2].min = 55;
    }, /overlaps or precedes/);
    expectInvalid((raw) => {
      const rows = attackTable(raw)['rows'] as { min: number | null; max: number | null }[];
      if (rows[1]) { rows[1].min = 50; rows[1].max = 40; }
    }, /min \(50\) is greater than max \(40\)/);
  });

  it('rejects gaps and closed ends in a complete table but allows gaps while incomplete', () => {
    expectInvalid((raw) => {
      const rows = attackTable(raw)['rows'] as { min: number | null }[];
      if (rows[2]) rows[2].min = 62;
    }, /gap between 21–60 and 62–100/);
    expectInvalid((raw) => {
      const rows = attackTable(raw)['rows'] as { min: number | null }[];
      if (rows[0]) rows[0].min = 1;
    }, /must start open below/);
    expectInvalid((raw) => {
      const rows = attackTable(raw)['rows'] as { min: number | null }[];
      if (rows[3]) rows[3].min = null;
    }, /only the first row may be open below/);
    expect(() => buildGameData(fixtureRaw())).not.toThrow(); // FX-GAP has a gap but is incomplete
  });

  it('rejects duplicate table ids and dangling weapon references', () => {
    expectInvalid((raw) => { attackTable(raw, 1)['id'] = 'FX-AT'; }, /duplicate table id "FX-AT"/);
    expectInvalid((raw) => {
      const weapon = raw.weapons.weapons[0];
      if (weapon) weapon['criticalTableId'] = 'CT-99';
    }, /unknown critical table "CT-99"/);
  });

  it('rejects invalid critical effects', () => {
    const effects = (raw: ReturnType<typeof fixtureRaw>): Record<string, unknown> => {
      const rows = raw.criticalTables.tables[0]?.['rows'] as { effects: Record<string, unknown> }[] | undefined;
      const row = rows?.[2];
      if (row === undefined) throw new Error('fixture missing');
      return row.effects;
    };
    expectInvalid((raw) => { effects(raw)['activityPenalty'] = 10; }, /activityPenalty: must be ≤ 0/);
    expectInvalid((raw) => { effects(raw)['extraHits'] = -1; }, /extraHits: must be ≥ 0/);
    expectInvalid((raw) => { effects(raw)['stun'] = 1; }, /effects\.stun: unknown field/);
    expectInvalid((raw) => { raw.criticalTables.severityModifiers = { A: -20 }; }, /severityModifiers\.B: missing required field/);
  });
});
