import { describe, expect, it } from 'vitest';
import { EngineError } from './errors';
import { lookupAttackTable, lookupCriticalTable } from './lookup';
import { fixtureGameData } from './test-fixtures';

const data = fixtureGameData();

function errorCode(fn: () => unknown): string | undefined {
  try {
    fn();
  } catch (e: unknown) {
    return e instanceof EngineError ? e.code : 'NOT_AN_ENGINE_ERROR';
  }
  return undefined;
}

describe('lookupAttackTable', () => {
  it('returns hits, critical letter and the exact printed cell', () => {
    expect(lookupAttackTable('FX-AT', 70, 'none', data)).toEqual({
      tableId: 'FX-AT', armorType: 'none', roll: 70, row: '61–100', hits: 9, criticalLetter: 'A', rawTableResult: '9A',
    });
    expect(lookupAttackTable('FX-AT', 70, 'plate', data)).toMatchObject({ hits: 4, criticalLetter: null, rawTableResult: '4' });
  });

  it('handles roll 1 and roll 100', () => {
    expect(lookupAttackTable('FX-AT', 1, 'plate', data)).toMatchObject({ row: '≤20', hits: 0, criticalLetter: null });
    expect(lookupAttackTable('FX-AT', 100, 'none', data)).toMatchObject({ row: '61–100', hits: 9, criticalLetter: 'A' });
  });

  it('respects row boundaries and open-ended first/last rows', () => {
    expect(lookupAttackTable('FX-AT', 20, 'none', data).hits).toBe(0);
    expect(lookupAttackTable('FX-AT', 21, 'none', data).hits).toBe(5);
    expect(lookupAttackTable('FX-AT', -75, 'none', data).row).toBe('≤20');
    expect(lookupAttackTable('FX-AT', 400, 'none', data)).toMatchObject({ row: '150+', rawTableResult: '20E' });
  });

  it('rejects unknown table IDs and armor types', () => {
    expect(errorCode(() => lookupAttackTable('AT-99', 50, 'plate', data))).toBe('UNKNOWN_TABLE');
    expect(errorCode(() => lookupAttackTable('FX-AT', 50, 'mithril', data))).toBe('UNKNOWN_ARMOR_TYPE');
  });

  it('rejects non-integer rolls', () => {
    expect(errorCode(() => lookupAttackTable('FX-AT', 50.5, 'plate', data))).toBe('INVALID_INPUT');
    expect(errorCode(() => lookupAttackTable('FX-AT', Number.NaN, 'plate', data))).toBe('INVALID_INPUT');
  });

  it('reports rows that are not transcribed yet instead of guessing', () => {
    expect(errorCode(() => lookupAttackTable('FX-GAP', 60, 'plate', data))).toBe('TABLE_ROW_MISSING');
    expect(() => lookupAttackTable('FX-GAP', 60, 'plate', data)).toThrow(/rows 41–80 missing/);
  });

  it('uses the shipped /data tables by default (currently untranscribed)', () => {
    expect(errorCode(() => lookupAttackTable('AT-1', 50, 'plate'))).toBe('TABLE_ROW_MISSING');
    expect(errorCode(() => lookupAttackTable('AT-1', 50, 'rigid-chain'))).toBe('UNKNOWN_ARMOR_TYPE');
    expect(errorCode(() => lookupAttackTable('AT-2', 50, 'plate'))).toBe('UNKNOWN_TABLE');
  });
});

describe('lookupCriticalTable', () => {
  it('returns the full critical result shape', () => {
    expect(lookupCriticalTable('FX-CT', 75, data)).toEqual({
      tableId: 'FX-CT', tableName: 'Fixture Critical', roll: 75, row: '51–100', description: 'Deep wound.',
      extraHits: 6, bleedingPerRound: 2, stunRounds: 1, stunNoParryRounds: 1, mustParryRounds: 2,
      activityPenalty: -10, attackerBonus: 10, incapacitated: false, unconscious: false, deathInRounds: null,
    });
  });

  it('fills omitted effects with "no effect"', () => {
    expect(lookupCriticalTable('FX-CT', -5, data)).toMatchObject({
      description: 'Glancing blow.', extraHits: 0, bleedingPerRound: 0, activityPenalty: 0, incapacitated: false, deathInRounds: null,
    });
  });

  it('handles roll 1, roll 100 and the modified extremes −19 and 120', () => {
    expect(lookupCriticalTable('FX-CT', 1, data)).toMatchObject({ row: '1–50', extraHits: 3 });
    expect(lookupCriticalTable('FX-CT', 100, data)).toMatchObject({ row: '51–100' });
    expect(lookupCriticalTable('FX-CT', -19, data)).toMatchObject({ row: '≤0' });
    expect(lookupCriticalTable('FX-CT', 120, data)).toMatchObject({ row: '111+', deathInRounds: 0 });
  });

  it('rejects unknown table IDs and non-integer rolls', () => {
    expect(errorCode(() => lookupCriticalTable('CT-99', 50, data))).toBe('UNKNOWN_TABLE');
    expect(errorCode(() => lookupCriticalTable('FX-CT', 2.5, data))).toBe('INVALID_INPUT');
  });

  it('uses the shipped /data tables by default (currently untranscribed)', () => {
    expect(errorCode(() => lookupCriticalTable('CT-1', 50))).toBe('TABLE_ROW_MISSING');
    expect(errorCode(() => lookupCriticalTable('CT-11', 50))).toBe('UNKNOWN_TABLE');
  });
});
