import { assertInteger, EngineError } from './errors';
import { DEFAULT_GAME_DATA, type GameData } from './game-data';
import type { CriticalLetter } from './tables/attack-table';
import type { CriticalEffects } from './tables/critical-table';
import type { FumbleResult } from './results';
import { findRow, formatRange } from './tables/schema';

export interface AttackTableLookup {
  readonly tableId: string;
  readonly armorType: string;
  /** The adjusted total that was looked up (roll + OB − DB). */
  readonly roll: number;
  /** The matched row's range, e.g. "86–90". */
  readonly row: string;
  readonly hits: number;
  readonly criticalLetter: CriticalLetter | null;
  /** The cell exactly as printed in the table, e.g. "15B". */
  readonly rawTableResult: string;
}

function missingRow(tableId: string, roll: number, todo: string | null): EngineError {
  const detail = todo === null ? '' : ` (table incomplete: ${todo})`;
  return new EngineError('TABLE_ROW_MISSING', `${tableId} has no row for ${roll}${detail}`);
}

/** Cross-reference an adjusted attack total against an attack table and armor type. */
export function lookupAttackTable(
  tableId: string,
  roll: number,
  armorType: string,
  data: GameData = DEFAULT_GAME_DATA,
): AttackTableLookup {
  assertInteger(roll, 'roll');
  const table = data.attackTables.get(tableId);
  if (table === undefined) {
    throw new EngineError('UNKNOWN_TABLE', `unknown attack table "${tableId}" (known: ${[...data.attackTables.keys()].join(', ') || 'none'})`);
  }
  if (!table.armorTypes.includes(armorType)) {
    throw new EngineError('UNKNOWN_ARMOR_TYPE', `${tableId} has no armor type "${armorType}" (known: ${table.armorTypes.join(', ')})`);
  }
  const row = findRow(table.rows, roll);
  const cell = row?.results.get(armorType);
  if (row === undefined || cell === undefined) throw missingRow(tableId, roll, table.todo);
  return {
    tableId,
    armorType,
    roll,
    row: formatRange(row),
    hits: cell.hits,
    criticalLetter: cell.criticalLetter,
    rawTableResult: cell.raw,
  };
}

export interface CriticalResult extends CriticalEffects {
  readonly tableId: string;
  readonly tableName: string;
  /** The (already modified) roll that was looked up. */
  readonly roll: number;
  /** The matched row's range, e.g. "66–70". */
  readonly row: string;
  readonly description: string;
}

/** Look up a critical table with an already-modified roll (d100 + severity modifier). */
export function lookupCriticalTable(tableId: string, roll: number, data: GameData = DEFAULT_GAME_DATA): CriticalResult {
  assertInteger(roll, 'roll');
  const table = data.critical.tables.get(tableId);
  if (table === undefined) {
    throw new EngineError('UNKNOWN_TABLE', `unknown critical table "${tableId}" (known: ${[...data.critical.tables.keys()].join(', ') || 'none'})`);
  }
  const row = findRow(table.rows, roll);
  if (row === undefined) throw missingRow(tableId, roll, table.todo);
  return {
    tableId,
    tableName: table.name,
    roll,
    row: formatRange(row),
    description: row.description,
    extraHits: row.extraHits,
    bleedingPerRound: row.bleedingPerRound,
    stunRounds: row.stunRounds,
    stunNoParryRounds: row.stunNoParryRounds,
    mustParryRounds: row.mustParryRounds,
    activityPenalty: row.activityPenalty,
    attackerBonus: row.attackerBonus,
    incapacitated: row.incapacitated,
    unconscious: row.unconscious,
    deathInRounds: row.deathInRounds,
  };
}

export type FumbleTableLookup = Omit<FumbleResult, 'attackRoll'>;

/** Look up a fumble table with an (unmodified) d100 fumble roll. */
export function lookupFumbleTable(tableId: string, roll: number, data: GameData = DEFAULT_GAME_DATA): FumbleTableLookup {
  assertInteger(roll, 'roll');
  const table = data.fumbleTables.get(tableId);
  if (table === undefined) {
    throw new EngineError('UNKNOWN_TABLE', `unknown fumble table "${tableId}" (known: ${[...data.fumbleTables.keys()].join(', ') || 'none'})`);
  }
  const row = findRow(table.rows, roll);
  if (row === undefined) throw missingRow(tableId, roll, table.todo);
  return {
    tableId,
    tableName: table.name,
    roll,
    row: formatRange(row),
    description: row.description,
    extraHits: row.extraHits,
    bleedingPerRound: row.bleedingPerRound,
    stunRounds: row.stunRounds,
    stunNoParryRounds: row.stunNoParryRounds,
    mustParryRounds: row.mustParryRounds,
    activityPenalty: row.activityPenalty,
    attackerBonus: row.attackerBonus,
    incapacitated: row.incapacitated,
    unconscious: row.unconscious,
    deathInRounds: row.deathInRounds,
  };
}

export interface StatBonusLookup {
  readonly tableId: string;
  readonly stat: number;
  readonly row: string;
  readonly bonus: number;
}

/** Look up the bonus for a stat value on BT-1 (ENG-14). */
export function lookupStatBonus(stat: number, data: GameData = DEFAULT_GAME_DATA, tableId = 'BT-1'): StatBonusLookup {
  assertInteger(stat, 'stat');
  const table = data.bonusTables.get(tableId);
  if (table === undefined) {
    throw new EngineError('UNKNOWN_TABLE', `unknown bonus table "${tableId}" (known: ${[...data.bonusTables.keys()].join(', ') || 'none'})`);
  }
  const row = findRow(table.rows, stat);
  if (row === undefined) throw missingRow(tableId, stat, table.todo);
  return { tableId, stat, row: formatRange(row), bonus: row.bonus };
}
