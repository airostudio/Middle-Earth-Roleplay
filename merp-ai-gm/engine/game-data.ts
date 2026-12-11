import attackTablesJson from '../data/attack-tables.json';
import criticalTablesJson from '../data/critical-tables.json';
import weaponsJson from '../data/weapons.json';
import { parseAttackTables, type AttackTable } from './tables/attack-table';
import { parseCriticalTables, type CriticalTableSet } from './tables/critical-table';
import { invalid } from './tables/schema';
import { parseWeapons, type WeaponDefinition } from './tables/weapons';

/** All validated rules data the engine reads. Inject a different GameData in tests. */
export interface GameData {
  readonly attackTables: ReadonlyMap<string, AttackTable>;
  readonly critical: CriticalTableSet;
  readonly weapons: ReadonlyMap<string, WeaponDefinition>;
}

export interface RawGameData {
  readonly attackTables: unknown;
  readonly criticalTables: unknown;
  readonly weapons: unknown;
}

/** Validate raw JSON and cross-check references. Throws EngineError('INVALID_TABLE_DATA'). */
export function buildGameData(raw: RawGameData): GameData {
  const attackTables = parseAttackTables(raw.attackTables);
  const critical = parseCriticalTables(raw.criticalTables);
  const weapons = parseWeapons(raw.weapons);
  for (const weapon of weapons.values()) {
    if (!attackTables.has(weapon.attackTableId)) {
      invalid(`weapons.json "${weapon.id}".attackTableId`, `unknown attack table "${weapon.attackTableId}"`);
    }
    if (!critical.tables.has(weapon.criticalTableId)) {
      invalid(`weapons.json "${weapon.id}".criticalTableId`, `unknown critical table "${weapon.criticalTableId}"`);
    }
  }
  return { attackTables, critical, weapons };
}

/** The game's data from /data, validated when this module loads. */
export const DEFAULT_GAME_DATA: GameData = buildGameData({
  attackTables: attackTablesJson,
  criticalTables: criticalTablesJson,
  weapons: weaponsJson,
});
