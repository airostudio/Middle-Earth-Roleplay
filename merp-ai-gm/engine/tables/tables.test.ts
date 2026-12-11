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

describe('spell list, creature and experience data validation', () => {
  it('validates the shipped files', () => {
    const lists = [...DEFAULT_GAME_DATA.spellLists.lists.values()];
    expect(lists).toHaveLength(40);
    expect(lists.every((l) => !l.verified && l.spells.length === 0)).toBe(true); // names only; every spell still TODO
    const perCategory = Object.fromEntries([...DEFAULT_GAME_DATA.spellLists.categories.keys()].map((c) => [c, lists.filter((l) => l.categoryId === c).length]));
    expect(perCategory).toEqual({ 'open-essence': 8, 'open-channeling': 8, mage: 8, animist: 8, ranger: 4, bard: 4 });
    expect([...DEFAULT_GAME_DATA.spellLists.categories.keys()]).toEqual(['open-essence', 'open-channeling', 'mage', 'animist', 'ranger', 'bard']);
    expect(DEFAULT_GAME_DATA.creatures.size).toBe(0);
    expect(DEFAULT_GAME_DATA.experienceAwards).toMatchObject({ verified: false, criticalPoints: null, killPoints: null, maneuverPoints: null, spellPoints: null });
  });

  it('accepts the fixture spell lists, creatures and awards', () => {
    const data = buildGameData(fixtureRaw());
    expect(data.spellLists.lists.get('fx-list')?.spells.map((s) => s.level)).toEqual([1, 3, 10]);
    expect(data.creatures.get('fx-beast')?.attacks).toHaveLength(2);
    expect(data.experienceAwards.killPoints).toHaveLength(2);
  });

  it('rejects bad spell lists', () => {
    const list = (raw: ReturnType<typeof fixtureRaw>): Record<string, unknown> => {
      const l = raw.spellLists.lists[0];
      if (l === undefined) throw new Error('fixture missing');
      return l;
    };
    expectInvalid((raw) => { list(raw)['categoryId'] = 'nope'; }, /unknown category "nope"/);
    expectInvalid((raw) => { list(raw)['spells'] = [{ id: 'a', name: 'A', level: 3 }, { id: 'b', name: 'B', level: 1 }]; }, /ascending level order/);
    expectInvalid((raw) => { list(raw)['spells'] = [{ id: 'a', name: 'A', level: 1 }, { id: 'a', name: 'B', level: 2 }]; }, /duplicate spell id "a"/);
    expectInvalid((raw) => { list(raw)['spells'] = [{ id: 'a', name: 'A', level: 0 }]; }, /level: must be 1–50/);
    expectInvalid((raw) => { raw.spellLists.categories[0] = { id: 'fx-open', name: 'X', realm: 'Mentalism', todo: null }; }, /realm must be one of/);
  });

  it('rejects bad creatures', () => {
    const creature = (raw: ReturnType<typeof fixtureRaw>): Record<string, unknown> => {
      const c = raw.creatures.creatures[0];
      if (c === undefined) throw new Error('fixture missing');
      return c;
    };
    expectInvalid((raw) => { creature(raw)['armorType'] = 'rigid-chain'; }, /"rigid-chain" is not an attack table armor type/);
    expectInvalid((raw) => { creature(raw)['attacks'] = [{ name: 'bite', ob: 30, attackTableId: 'AT-99', notes: null }]; }, /unknown attack table "AT-99"/);
    expectInvalid((raw) => { creature(raw)['hits'] = 0; }, /hits: must be ≥ 1/);
    expectInvalid((raw) => { creature(raw)['speed'] = 'fast'; }, /speed: unknown field/);
  });

  it('rejects bad experience award tables', () => {
    expectInvalid((raw) => { raw.experience['criticalPoints'] = { A: 1, B: 2, C: 3, D: 4 }; }, /criticalPoints\.E: missing required field/);
    expectInvalid((raw) => { raw.experience['killPoints'] = [{ min: null, max: 2, points: 50 }, { min: 4, max: null, points: 150 }]; }, /gap between/);
    expectInvalid((raw) => { raw.experience['spellPoints'] = [{ min: null, max: null, points: -1 }]; }, /points: must be ≥ 0/);
  });
});

describe('fumble, bonus and weapon-fumble validation', () => {
  it('validates the shipped fumble and bonus files', () => {
    expect([...DEFAULT_GAME_DATA.fumbleTables.keys()]).toEqual(['FT-1', 'FT-2', 'FT-3', 'FT-4']);
    expect([...DEFAULT_GAME_DATA.bonusTables.keys()]).toEqual(['BT-1']);
    for (const t of [...DEFAULT_GAME_DATA.fumbleTables.values(), ...DEFAULT_GAME_DATA.bonusTables.values()]) {
      expect(t.verified).toBe(false);
      expect(t.todo).toMatch(/TODO/);
    }
  });

  it('rejects bad fumble and bonus rows', () => {
    const fumbleRows = (raw: ReturnType<typeof fixtureRaw>): Record<string, unknown>[] => raw.fumbleTables.tables[0]?.['rows'] as Record<string, unknown>[];
    expectInvalid((raw) => { fumbleRows(raw)[1] = { min: 30, max: 90, description: 'x', effects: {} }; }, /overlaps or precedes/);
    expectInvalid((raw) => { fumbleRows(raw)[0] = { min: null, max: 40, description: 'x', effects: { extraHits: -2 } }; }, /extraHits: must be ≥ 0/);
    const bonusRows = (raw: ReturnType<typeof fixtureRaw>): Record<string, unknown>[] => raw.bonusTables.tables[0]?.['rows'] as Record<string, unknown>[];
    expectInvalid((raw) => { bonusRows(raw)[1] = { min: 11, max: 89, bonus: 'zero' }; }, /bonus: expected an integer/);
    expectInvalid((raw) => { bonusRows(raw)[2] = { min: 91, max: 99, bonus: 5 }; }, /gap between 11–89 and 91–99/);
  });

  it('checks weapon fumble fields', () => {
    const axe = (raw: ReturnType<typeof fixtureRaw>): Record<string, unknown> => raw.weapons.weapons[1] ?? {};
    expectInvalid((raw) => { axe(raw)['fumbleTableId'] = 'FT-9'; }, /unknown fumble table "FT-9"/);
    expectInvalid((raw) => { axe(raw)['fumbleTableId'] = null; }, /fumbleMax and fumbleTableId must both be set or both be null/);
    expectInvalid((raw) => { axe(raw)['fumbleMax'] = 0; }, /fumbleMax: must be 1–100 or null/);
  });
});
