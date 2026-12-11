import { createAuditEntry, cryptoIdSource, type IdSource, type RollAuditEntry } from './audit';
import { rollD100 } from './dice';
import { assertD100, assertInteger, EngineError } from './errors';
import { DEFAULT_GAME_DATA, type GameData } from './game-data';
import { lookupAttackTable, lookupCriticalTable, lookupFumbleTable, type CriticalResult } from './lookup';
import { cryptoRandomSource, type RandomSource } from './random';
import type { FumbleResult } from './results';
import type { CriticalLetter } from './tables/attack-table';
import type { WeaponDefinition } from './tables/weapons';

export type { RollAuditEntry, RollModifier } from './audit';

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
  /** Hits from the attack table (0 on a fumble). */
  readonly hits: number;
  readonly criticalLetter: CriticalLetter | null;
  readonly criticalRoll: CriticalRoll | null;
  readonly critical: CriticalResult | null;
  /** Set when the unmodified roll fell in the weapon's fumble range; the attack table is not consulted. */
  readonly fumble: FumbleResult | null;
  /** Attack hits + critical extra hits (hits to the defender; a fumble's hits land on the attacker). */
  readonly totalHits: number;
  /** The attack table cell exactly as printed, e.g. "15B"; null on a fumble. */
  readonly rawTableResult: string | null;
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
  /** Unmodified d100 fumble roll, 1–100. Required only when the attack roll fumbles. */
  readonly fumbleRoll?: number;
}

export interface ResolveOptions {
  /** Audit entry IDs. Defaults to crypto UUIDs. */
  readonly ids?: IdSource;
}

function getWeapon(weaponId: string, data: GameData): WeaponDefinition {
  const weapon = data.weapons.get(weaponId);
  if (weapon === undefined) {
    throw new EngineError('UNKNOWN_WEAPON', `unknown weapon "${weaponId}" (known: ${[...data.weapons.keys()].join(', ') || 'none'})`);
  }
  return weapon;
}

export function isFumbleRoll(weapon: WeaponDefinition, attackRoll: number): boolean {
  return weapon.fumbleMax !== null && attackRoll <= weapon.fumbleMax;
}

/**
 * Pure combat resolution from given rolls.
 * Fumble: unmodified roll ≤ the weapon's fumbleMax → fumble table, no attack table.
 * Otherwise: d100 + OB − DB → attack table → hits (+ critical: d100 + severity modifier → critical table).
 * Not yet applied: open-ended rolls (ENG-02).
 */
export function resolveAttackWithRolls(input: AttackInput, data: GameData = DEFAULT_GAME_DATA, options: ResolveOptions = {}): AttackResult {
  const ids = options.ids ?? cryptoIdSource;
  assertInteger(input.ob, 'ob');
  assertInteger(input.db, 'db');
  assertD100(input.attackRoll, 'attackRoll');
  const weapon = getWeapon(input.weaponId, data);
  const total = input.attackRoll + input.ob - input.db;
  const attackModifiers = [{ label: 'OB', value: input.ob }, { label: 'DB', value: -input.db }];

  if (isFumbleRoll(weapon, input.attackRoll) && weapon.fumbleTableId !== null) {
    if (input.fumbleRoll === undefined) {
      throw new EngineError('INVALID_INPUT', `attack roll ${input.attackRoll} fumbles (≤ ${String(weapon.fumbleMax)}) but no fumbleRoll was given`);
    }
    assertD100(input.fumbleRoll, 'fumbleRoll');
    const lookup = lookupFumbleTable(weapon.fumbleTableId, input.fumbleRoll, data);
    const fumble: FumbleResult = { ...lookup, attackRoll: input.attackRoll };
    const audit = Object.freeze([
      createAuditEntry(ids, {
        purpose: 'attack', roll: input.attackRoll, modifiers: attackModifiers, table: null, row: null,
        result: `fumble (unmodified ${input.attackRoll} ≤ ${String(weapon.fumbleMax)})`,
      }),
      createAuditEntry(ids, {
        purpose: 'fumble', roll: input.fumbleRoll, modifiers: [], table: `${lookup.tableId} ${lookup.tableName}`, row: lookup.row, result: lookup.description,
      }),
    ]);
    return {
      weaponId: weapon.id, attackTableId: weapon.attackTableId, armorType: input.armorType, ob: input.ob, db: input.db,
      roll: input.attackRoll, total, hits: 0, criticalLetter: null, criticalRoll: null, critical: null, fumble,
      totalHits: 0, rawTableResult: null, audit,
    };
  }

  const attack = lookupAttackTable(weapon.attackTableId, total, input.armorType, data);
  const audit: RollAuditEntry[] = [createAuditEntry(ids, {
    purpose: 'attack', roll: input.attackRoll, modifiers: attackModifiers,
    table: `${attack.tableId} (${input.armorType})`, row: attack.row, result: attack.rawTableResult,
  })];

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
    audit.push(createAuditEntry(ids, {
      purpose: 'critical', roll: input.criticalRoll, modifiers: [{ label: `severity ${attack.criticalLetter}`, value: modifier }],
      table: `${critical.tableId} ${critical.tableName}`, row: critical.row, result: critical.description,
    }));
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
    fumble: null,
    totalHits: attack.hits + (critical?.extraHits ?? 0),
    rawTableResult: attack.rawTableResult,
    audit: Object.freeze(audit),
  };
}

/**
 * Roll and resolve an attack: rolls the attack d100, then a fumble d100 only on a fumble,
 * or a critical d100 only if the attack table produced a critical.
 */
export function resolveAttack(
  attackerOB: number,
  defenderDB: number,
  weaponType: string,
  armorType: string,
  options: { readonly random?: RandomSource; readonly data?: GameData; readonly ids?: IdSource } = {},
): AttackResult {
  const random = options.random ?? cryptoRandomSource;
  const data = options.data ?? DEFAULT_GAME_DATA;
  assertInteger(attackerOB, 'ob');
  assertInteger(defenderDB, 'db');
  const weapon = getWeapon(weaponType, data);
  const attackRoll = rollD100(random);
  const base = { weaponId: weaponType, ob: attackerOB, db: defenderDB, armorType, attackRoll };
  const resolveOptions = options.ids === undefined ? {} : { ids: options.ids };
  if (isFumbleRoll(weapon, attackRoll)) {
    return resolveAttackWithRolls({ ...base, fumbleRoll: rollD100(random) }, data, resolveOptions);
  }
  const preview = lookupAttackTable(weapon.attackTableId, attackRoll + attackerOB - defenderDB, armorType, data);
  const criticalRoll = preview.criticalLetter === null ? undefined : rollD100(random);
  return resolveAttackWithRolls({ ...base, ...(criticalRoll === undefined ? {} : { criticalRoll }) }, data, resolveOptions);
}
