import { rollD100 } from './dice';
import { assertInteger, EngineError } from './errors';
import { DEFAULT_GAME_DATA, type GameData } from './game-data';
import { lookupAttackTable, lookupCriticalTable, type CriticalResult } from './lookup';
import { cryptoRandomSource, type RandomSource } from './random';
import type { CriticalLetter } from './tables/attack-table';
import type { WeaponDefinition } from './tables/weapons';

export interface RollModifier {
  readonly label: string;
  readonly value: number;
}

/** One line of the mechanical log: how a roll became a table result. */
export interface RollAuditEntry {
  readonly purpose: 'attack' | 'critical';
  readonly roll: number;
  readonly modifiers: readonly RollModifier[];
  readonly total: number;
  readonly table: string;
  readonly row: string;
  readonly result: string;
}

export interface CriticalRoll {
  readonly letter: CriticalLetter;
  readonly roll: number;
  readonly modifier: number;
  readonly modified: number;
}

export interface AttackResult {
  readonly weaponId: string;
  readonly attackTableId: string;
  readonly armorType: string;
  readonly ob: number;
  readonly db: number;
  /** Unmodified d100 attack roll (1–100). */
  readonly roll: number;
  /** roll + OB − DB. */
  readonly total: number;
  /** Hits from the attack table. */
  readonly hits: number;
  readonly criticalLetter: CriticalLetter | null;
  readonly criticalRoll: CriticalRoll | null;
  readonly critical: CriticalResult | null;
  /** Attack hits + critical extra hits. */
  readonly totalHits: number;
  /** The attack table cell exactly as printed, e.g. "15B". */
  readonly rawTableResult: string;
  readonly audit: readonly RollAuditEntry[];
}

export interface AttackInput {
  readonly weaponId: string;
  readonly ob: number;
  readonly db: number;
  readonly armorType: string;
  /** Unmodified d100 attack roll, 1–100. */
  readonly attackRoll: number;
  /** Unmodified d100 critical roll, 1–100. Required only when the attack produces a critical. */
  readonly criticalRoll?: number;
}

function assertD100(value: number, label: string): void {
  assertInteger(value, label);
  if (value < 1 || value > 100) throw new EngineError('INVALID_INPUT', `${label} must be 1–100, got ${value}`);
}

function getWeapon(weaponId: string, data: GameData): WeaponDefinition {
  const weapon = data.weapons.get(weaponId);
  if (weapon === undefined) {
    throw new EngineError('UNKNOWN_WEAPON', `unknown weapon "${weaponId}" (known: ${[...data.weapons.keys()].join(', ') || 'none'})`);
  }
  return weapon;
}

/**
 * Pure combat resolution from given rolls: d100 + OB − DB → attack table → hits (+ critical).
 * Not yet applied (see FEATURES.md ENG-02, ENG-06): open-ended rolls and weapon fumbles.
 */
export function resolveAttackWithRolls(input: AttackInput, data: GameData = DEFAULT_GAME_DATA): AttackResult {
  assertInteger(input.ob, 'ob');
  assertInteger(input.db, 'db');
  assertD100(input.attackRoll, 'attackRoll');
  const weapon = getWeapon(input.weaponId, data);
  const total = input.attackRoll + input.ob - input.db;
  const attack = lookupAttackTable(weapon.attackTableId, total, input.armorType, data);

  const audit: RollAuditEntry[] = [{
    purpose: 'attack',
    roll: input.attackRoll,
    modifiers: [{ label: 'OB', value: input.ob }, { label: 'DB', value: -input.db }],
    total,
    table: `${attack.tableId} (${input.armorType})`,
    row: attack.row,
    result: attack.rawTableResult,
  }];

  let criticalRoll: CriticalRoll | null = null;
  let critical: CriticalResult | null = null;
  if (attack.criticalLetter !== null) {
    if (input.criticalRoll === undefined) {
      throw new EngineError('INVALID_INPUT', `attack produced a ${attack.criticalLetter} critical but no criticalRoll was given`);
    }
    assertD100(input.criticalRoll, 'criticalRoll');
    const modifier = data.critical.severityModifiers[attack.criticalLetter];
    const modified = input.criticalRoll + modifier;
    critical = lookupCriticalTable(weapon.criticalTableId, modified, data);
    criticalRoll = { letter: attack.criticalLetter, roll: input.criticalRoll, modifier, modified };
    audit.push({
      purpose: 'critical',
      roll: input.criticalRoll,
      modifiers: [{ label: `severity ${attack.criticalLetter}`, value: modifier }],
      total: modified,
      table: `${critical.tableId} ${critical.tableName}`,
      row: critical.row,
      result: critical.description,
    });
  }

  return {
    weaponId: weapon.id,
    attackTableId: attack.tableId,
    armorType: input.armorType,
    ob: input.ob,
    db: input.db,
    roll: input.attackRoll,
    total,
    hits: attack.hits,
    criticalLetter: attack.criticalLetter,
    criticalRoll,
    critical,
    totalHits: attack.hits + (critical?.extraHits ?? 0),
    rawTableResult: attack.rawTableResult,
    audit,
  };
}

/**
 * Roll and resolve an attack. Rolls the attack d100, then a critical d100 only if the
 * attack table produced a critical, and hands both to resolveAttackWithRolls.
 */
export function resolveAttack(
  attackerOB: number,
  defenderDB: number,
  weaponType: string,
  armorType: string,
  options: { readonly random?: RandomSource; readonly data?: GameData } = {},
): AttackResult {
  const random = options.random ?? cryptoRandomSource;
  const data = options.data ?? DEFAULT_GAME_DATA;
  assertInteger(attackerOB, 'ob');
  assertInteger(defenderDB, 'db');
  const weapon = getWeapon(weaponType, data);
  const attackRoll = rollD100(random);
  const preview = lookupAttackTable(weapon.attackTableId, attackRoll + attackerOB - defenderDB, armorType, data);
  const criticalRoll = preview.criticalLetter === null ? undefined : rollD100(random);
  return resolveAttackWithRolls(
    { weaponId: weaponType, ob: attackerOB, db: defenderDB, armorType, attackRoll, ...(criticalRoll === undefined ? {} : { criticalRoll }) },
    data,
  );
}
