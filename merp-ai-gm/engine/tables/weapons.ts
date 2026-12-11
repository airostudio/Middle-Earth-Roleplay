import {
  asArray, asBoolean, asObject, asString, checkKeys, checkSchemaVersion, invalid, parseSource, type TableSource,
} from './schema';

/** Which tables a weapon attacks and criticals on. */
export interface WeaponDefinition {
  readonly id: string;
  readonly name: string;
  readonly attackTableId: string;
  readonly criticalTableId: string;
  readonly verified: boolean;
  readonly source: TableSource;
}

const WEAPON_KEYS = ['id', 'name', 'attackTableId', 'criticalTableId', 'verified', 'source'] as const;

/** Validate the contents of data/weapons.json. Cross-references are checked when GameData is assembled. */
export function parseWeapons(json: unknown, path = 'weapons.json'): ReadonlyMap<string, WeaponDefinition> {
  const root = asObject(json, path);
  checkKeys(root, ['schemaVersion', 'notes', 'todo', 'weapons'], ['schemaVersion', 'weapons'], path);
  checkSchemaVersion(root, 1, path);
  const weapons = new Map<string, WeaponDefinition>();
  asArray(root['weapons'], `${path}.weapons`).forEach((w, i) => {
    const p = `${path}.weapons[${i}]`;
    const obj = asObject(w, p);
    checkKeys(obj, WEAPON_KEYS, WEAPON_KEYS, p);
    const weapon: WeaponDefinition = {
      id: asString(obj['id'], `${p}.id`),
      name: asString(obj['name'], `${p}.name`),
      attackTableId: asString(obj['attackTableId'], `${p}.attackTableId`),
      criticalTableId: asString(obj['criticalTableId'], `${p}.criticalTableId`),
      verified: asBoolean(obj['verified'], `${p}.verified`),
      source: parseSource(obj['source'], `${p}.source`),
    };
    if (weapons.has(weapon.id)) invalid(`${p}.id`, `duplicate weapon id "${weapon.id}"`);
    weapons.set(weapon.id, weapon);
  });
  return weapons;
}
