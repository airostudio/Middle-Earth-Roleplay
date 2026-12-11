import {
  asArray, asBoolean, asInteger, asNullableString, asObject, asString, checkKeys, checkSchemaVersion, invalid,
  parseSource, type TableSource,
} from './schema';

export interface CreatureAttack {
  readonly name: string;
  readonly ob: number;
  /** Attack table used (must exist in attack-tables.json), or null if not yet known. */
  readonly attackTableId: string | null;
  readonly notes: string | null;
}

export interface Creature {
  readonly id: string;
  readonly name: string;
  readonly level: number;
  readonly hits: number;
  /** An armor column key of the attack tables, e.g. "chain". */
  readonly armorType: string;
  readonly db: number;
  readonly attacks: readonly CreatureAttack[];
  readonly notes: string | null;
  readonly verified: boolean;
  readonly source: TableSource;
}

const CREATURE_KEYS = ['id', 'name', 'level', 'hits', 'armorType', 'db', 'attacks', 'notes', 'verified', 'source'] as const;
const ATTACK_KEYS = ['name', 'ob', 'attackTableId', 'notes'] as const;

/** Validate the contents of data/creatures.json. Table/armor references are checked when GameData is assembled. */
export function parseCreatures(json: unknown, path = 'creatures.json'): ReadonlyMap<string, Creature> {
  const root = asObject(json, path);
  checkKeys(root, ['schemaVersion', 'notes', 'todo', 'creatures'], ['schemaVersion', 'creatures'], path);
  checkSchemaVersion(root, 1, path);
  const creatures = new Map<string, Creature>();
  asArray(root['creatures'], `${path}.creatures`).forEach((c, i) => {
    const p = `${path}.creatures[${i}]`;
    const obj = asObject(c, p);
    checkKeys(obj, CREATURE_KEYS, CREATURE_KEYS, p);
    const level = asInteger(obj['level'], `${p}.level`);
    if (level < 0) invalid(`${p}.level`, 'must be ≥ 0');
    const hits = asInteger(obj['hits'], `${p}.hits`);
    if (hits < 1) invalid(`${p}.hits`, 'must be ≥ 1');
    const attacks = asArray(obj['attacks'], `${p}.attacks`).map((a, j): CreatureAttack => {
      const ap = `${p}.attacks[${j}]`;
      const ao = asObject(a, ap);
      checkKeys(ao, ATTACK_KEYS, ATTACK_KEYS, ap);
      return {
        name: asString(ao['name'], `${ap}.name`),
        ob: asInteger(ao['ob'], `${ap}.ob`),
        attackTableId: asNullableString(ao['attackTableId'], `${ap}.attackTableId`),
        notes: asNullableString(ao['notes'], `${ap}.notes`),
      };
    });
    const creature: Creature = {
      id: asString(obj['id'], `${p}.id`),
      name: asString(obj['name'], `${p}.name`),
      level,
      hits,
      armorType: asString(obj['armorType'], `${p}.armorType`),
      db: asInteger(obj['db'], `${p}.db`),
      attacks,
      notes: asNullableString(obj['notes'], `${p}.notes`),
      verified: asBoolean(obj['verified'], `${p}.verified`),
      source: parseSource(obj['source'], `${p}.source`),
    };
    if (creatures.has(creature.id)) invalid(`${p}.id`, `duplicate creature id "${creature.id}"`);
    creatures.set(creature.id, creature);
  });
  return creatures;
}
