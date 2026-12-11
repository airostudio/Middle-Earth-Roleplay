import {
  asArray, asBoolean, asInteger, asNullableString, asObject, asString, checkKeys, checkSchemaVersion, invalid,
  parseSource, type TableSource,
} from './schema';

export const REALMS = ['Essence', 'Channeling'] as const;
export type Realm = (typeof REALMS)[number];

export interface Spell {
  readonly id: string;
  readonly name: string;
  readonly level: number;
}

export interface SpellListCategory {
  readonly id: string;
  readonly name: string;
  /** null until checked against the rulebook. */
  readonly realm: Realm | null;
  readonly todo: string | null;
}

export interface SpellList {
  readonly id: string;
  readonly name: string;
  readonly categoryId: string;
  readonly verified: boolean;
  readonly source: TableSource;
  readonly todo: string | null;
  /** Ascending by level. PP cost is derived from level (see engine/rules.ts). */
  readonly spells: readonly Spell[];
}

export interface SpellListSet {
  readonly categories: ReadonlyMap<string, SpellListCategory>;
  readonly lists: ReadonlyMap<string, SpellList>;
}

function parseRealm(value: unknown, path: string): Realm | null {
  if (value === null) return null;
  const realm = asString(value, path);
  if (!(REALMS as readonly string[]).includes(realm)) invalid(path, `realm must be one of ${REALMS.join(', ')} or null`);
  return realm as Realm;
}

function parseSpells(value: unknown, path: string): Spell[] {
  const spells = asArray(value, path).map((v, i): Spell => {
    const p = `${path}[${i}]`;
    const obj = asObject(v, p);
    checkKeys(obj, ['id', 'name', 'level'], ['id', 'name', 'level'], p);
    const level = asInteger(obj['level'], `${p}.level`);
    if (level < 1 || level > 50) invalid(`${p}.level`, 'must be 1–50');
    return { id: asString(obj['id'], `${p}.id`), name: asString(obj['name'], `${p}.name`), level };
  });
  const ids = new Set<string>();
  spells.forEach((spell, i) => {
    if (ids.has(spell.id)) invalid(`${path}[${i}].id`, `duplicate spell id "${spell.id}"`);
    ids.add(spell.id);
    const prev = spells[i - 1];
    if (prev !== undefined && spell.level < prev.level) invalid(`${path}[${i}].level`, 'spells must be in ascending level order');
  });
  return spells;
}

/** Validate the contents of data/spell-lists.json. */
export function parseSpellLists(json: unknown, path = 'spell-lists.json'): SpellListSet {
  const root = asObject(json, path);
  checkKeys(root, ['schemaVersion', 'notes', 'categories', 'lists'], ['schemaVersion', 'categories', 'lists'], path);
  checkSchemaVersion(root, 1, path);
  const categories = new Map<string, SpellListCategory>();
  asArray(root['categories'], `${path}.categories`).forEach((c, i) => {
    const p = `${path}.categories[${i}]`;
    const obj = asObject(c, p);
    checkKeys(obj, ['id', 'name', 'realm', 'todo'], ['id', 'name', 'realm', 'todo'], p);
    const category: SpellListCategory = {
      id: asString(obj['id'], `${p}.id`),
      name: asString(obj['name'], `${p}.name`),
      realm: parseRealm(obj['realm'], `${p}.realm`),
      todo: asNullableString(obj['todo'], `${p}.todo`),
    };
    if (categories.has(category.id)) invalid(`${p}.id`, `duplicate category id "${category.id}"`);
    categories.set(category.id, category);
  });
  const lists = new Map<string, SpellList>();
  const LIST_KEYS = ['id', 'name', 'categoryId', 'verified', 'source', 'todo', 'spells'] as const;
  asArray(root['lists'], `${path}.lists`).forEach((l, i) => {
    const p = `${path}.lists[${i}]`;
    const obj = asObject(l, p);
    checkKeys(obj, LIST_KEYS, LIST_KEYS, p);
    const list: SpellList = {
      id: asString(obj['id'], `${p}.id`),
      name: asString(obj['name'], `${p}.name`),
      categoryId: asString(obj['categoryId'], `${p}.categoryId`),
      verified: asBoolean(obj['verified'], `${p}.verified`),
      source: parseSource(obj['source'], `${p}.source`),
      todo: asNullableString(obj['todo'], `${p}.todo`),
      spells: parseSpells(obj['spells'], `${p}.spells`),
    };
    if (!categories.has(list.categoryId)) invalid(`${p}.categoryId`, `unknown category "${list.categoryId}"`);
    if (lists.has(list.id)) invalid(`${p}.id`, `duplicate spell list id "${list.id}"`);
    lists.set(list.id, list);
  });
  return { categories, lists };
}
