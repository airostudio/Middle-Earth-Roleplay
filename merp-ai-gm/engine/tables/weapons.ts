import {
  asArray, asBoolean, asNullableInteger, asNullableString, asObject, asString, checkKeys, checkSchemaVersion, invalid, parseSource, type TableSource,
} from './schema';

/** Which tables a weapon attacks and criticals on. */
export interface WeaponDefinition {
  readonly id: string;
  readonly name: string;
  readonly attackTableId: string;
  readonly criticalTableId: string;
  /** Unmodified attack rolls ≤ this fumble; null = no fumble range transcribed yet. */
  readonly fumbleMax: number | null;
  /** Fumble table rolled on a fumble; required when fumbleMax is set. */
  readonly fumbleTableId: string | null;
  readonly verified: boolean;
  readonly source: TableSource;
}

const WEAPON_KEYS = ['id', 'name', 'attackTableId', 'criticalTableId', 'fumbleMax', 'fumbleTableId', 'verified', 'source'] as const;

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
      fumbleMax: asNullableInteger(obj['fumbleMax'], `${p}.fumbleMax`),
      fumbleTableId: asNullableString(obj['fumbleTableId'], `${p}.fumbleTableId`),
      verified: asBoolean(obj['verified'], `${p}.verified`),
      source: parseSource(obj['source'], `${p}.source`),
    };
    if (weapon.fumbleMax !== null && (weapon.fumbleMax < 1 || weapon.fumbleMax > 100)) invalid(`${p}.fumbleMax`, 'must be 1–100 or null');
    if ((weapon.fumbleMax === null) !== (weapon.fumbleTableId === null)) invalid(p, 'fumbleMax and fumbleTableId must both be set or both be null');
    if (weapons.has(weapon.id)) invalid(`${p}.id`, `duplicate weapon id "${weapon.id}"`);
    weapons.set(weapon.id, weapon);
  });
  return weapons;
}
