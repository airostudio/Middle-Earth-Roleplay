import attackTablesJson from '../data/attack-tables.json';
import criticalTablesJson from '../data/critical-tables.json';
import weaponsJson from '../data/weapons.json';
import spellListsJson from '../data/spell-lists.json';
import creaturesJson from '../data/creatures.json';
import experienceJson from '../data/experience.json';
import fumbleTablesJson from '../data/fumble-tables.json';
import bonusTablesJson from '../data/bonus-tables.json';
import { parseAttackTables, type AttackTable } from './tables/attack-table';
import { parseCriticalTables, parseFumbleTables, type CriticalTableSet, type FumbleTable } from './tables/critical-table';
import { parseBonusTables, type BonusTable } from './tables/bonus-table';
import { invalid } from './tables/schema';
import { parseWeapons, type WeaponDefinition } from './tables/weapons';
import { parseSpellLists, type SpellListSet } from './tables/spell-lists';
import { parseCreatures, type Creature } from './tables/creatures';
import { parseExperienceAwards, type ExperienceAwards } from './tables/experience-awards';

/** All validated rules data the engine reads. Inject a different GameData in tests. */
export interface GameData {
  readonly attackTables: ReadonlyMap<string, AttackTable>;
  readonly critical: CriticalTableSet;
  readonly weapons: ReadonlyMap<string, WeaponDefinition>;
  readonly spellLists: SpellListSet;
  readonly creatures: ReadonlyMap<string, Creature>;
  readonly experienceAwards: ExperienceAwards;
  readonly fumbleTables: ReadonlyMap<string, FumbleTable>;
  readonly bonusTables: ReadonlyMap<string, BonusTable>;
}

export interface RawGameData {
  readonly attackTables: unknown;
  readonly criticalTables: unknown;
  readonly weapons: unknown;
  readonly spellLists: unknown;
  readonly creatures: unknown;
  readonly experience: unknown;
  readonly fumbleTables: unknown;
  readonly bonusTables: unknown;
}

/** Validate raw JSON and cross-check references. Throws EngineError('INVALID_TABLE_DATA'). */
export function buildGameData(raw: RawGameData): GameData {
  const attackTables = parseAttackTables(raw.attackTables);
  const critical = parseCriticalTables(raw.criticalTables);
  const weapons = parseWeapons(raw.weapons);
  const fumbleTables = parseFumbleTables(raw.fumbleTables);
  for (const weapon of weapons.values()) {
    if (!attackTables.has(weapon.attackTableId)) {
      invalid(`weapons.json "${weapon.id}".attackTableId`, `unknown attack table "${weapon.attackTableId}"`);
    }
    if (!critical.tables.has(weapon.criticalTableId)) {
      invalid(`weapons.json "${weapon.id}".criticalTableId`, `unknown critical table "${weapon.criticalTableId}"`);
    }
    if (weapon.fumbleTableId !== null && !fumbleTables.has(weapon.fumbleTableId)) {
      invalid(`weapons.json "${weapon.id}".fumbleTableId`, `unknown fumble table "${weapon.fumbleTableId}"`);
    }
  }
  const creatures = parseCreatures(raw.creatures);
  const armorTypes = new Set([...attackTables.values()].flatMap((t) => t.armorTypes));
  for (const creature of creatures.values()) {
    if (!armorTypes.has(creature.armorType)) {
      invalid(`creatures.json "${creature.id}".armorType`, `"${creature.armorType}" is not an attack table armor type`);
    }
    for (const attack of creature.attacks) {
      if (attack.attackTableId !== null && !attackTables.has(attack.attackTableId)) {
        invalid(`creatures.json "${creature.id}" attack "${attack.name}"`, `unknown attack table "${attack.attackTableId}"`);
      }
    }
  }
  return {
    attackTables,
    critical,
    weapons,
    spellLists: parseSpellLists(raw.spellLists),
    creatures,
    experienceAwards: parseExperienceAwards(raw.experience),
    fumbleTables,
    bonusTables: parseBonusTables(raw.bonusTables),
  };
}

/** The game's data from /data, validated when this module loads. */
export const DEFAULT_GAME_DATA: GameData = buildGameData({
  attackTables: attackTablesJson,
  criticalTables: criticalTablesJson,
  weapons: weaponsJson,
  spellLists: spellListsJson,
  creatures: creaturesJson,
  experience: experienceJson,
  fumbleTables: fumbleTablesJson,
  bonusTables: bonusTablesJson,
});
