import { EngineError } from './errors';

/**
 * A player character record (ENG-16). STRUCTURE ONLY: it stores what is written on the character
 * sheet and never computes rules. Derived values (stat bonuses, skill bonuses, OB/DB, maximum hits and PP)
 * come from engine lookups (BT-1 via lookupStatBonus) or are still to be built (ENG-17).
 *
 * `maxHits` and `maxPP` are recorded values until ENG-17 derives them.
 */
export interface CharacterSkill {
  readonly id: string;
  readonly name: string;
  readonly ranks: number;
}

export interface EquipmentItem {
  readonly name: string;
  readonly notes: string;
}

export interface Character {
  readonly schemaVersion: 1;
  readonly id: string;
  readonly name: string;
  readonly race: string;
  readonly profession: string;
  /** Stat values by abbreviation (e.g. "St"), in sheet order. */
  readonly stats: readonly { readonly id: string; readonly value: number }[];
  readonly skills: readonly CharacterSkill[];
  /** Spell list IDs (see /data/spell-lists.json). */
  readonly spellListsKnown: readonly string[];
  readonly experiencePoints: number;
  readonly hitsTaken: number;
  readonly maxHits: number;
  readonly currentPP: number;
  readonly maxPP: number;
  readonly equipment: readonly EquipmentItem[];
}

type Obj = { readonly [key: string]: unknown };

const fail = (path: string, message: string): never => {
  throw new EngineError('INVALID_INPUT', `${path}: ${message}`);
};

function obj(value: unknown, path: string, keys: readonly string[]): Obj {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return fail(path, 'expected an object');
  const o = value as Obj;
  for (const k of Object.keys(o)) if (!keys.includes(k)) fail(path, `unknown field "${k}"`);
  return o;
}

function text(o: Obj, key: string, path: string, max: number, allowEmpty = false): string {
  const v = o[key];
  if (typeof v !== 'string') return fail(`${path}.${key}`, 'expected a string');
  if (!allowEmpty && v.trim() === '') fail(`${path}.${key}`, 'must not be empty');
  if (v.length > max) fail(`${path}.${key}`, `at most ${max} characters`);
  return v;
}

function count(o: Obj, key: string, path: string): number {
  const v = o[key];
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 0) return fail(`${path}.${key}`, 'expected an integer ≥ 0');
  return v;
}

function list(o: Obj, key: string, path: string, max: number): readonly unknown[] {
  const v = o[key];
  if (!Array.isArray(v)) return fail(`${path}.${key}`, 'expected an array');
  if (v.length > max) fail(`${path}.${key}`, `at most ${max} entries`);
  return v as readonly unknown[];
}

const CHARACTER_KEYS = [
  'schemaVersion', 'id', 'name', 'race', 'profession', 'stats', 'skills', 'spellListsKnown',
  'experiencePoints', 'hitsTaken', 'maxHits', 'currentPP', 'maxPP', 'equipment',
] as const;

/** Validate a character record (e.g. from a save file). Throws EngineError INVALID_INPUT naming the field. */
export function parseCharacter(value: unknown, path = 'character'): Character {
  const o = obj(value, path, CHARACTER_KEYS);
  if (o['schemaVersion'] !== 1) fail(`${path}.schemaVersion`, 'expected 1');
  const stats = list(o, 'stats', path, 20).map((s, i) => {
    const p = `${path}.stats[${i}]`;
    const so = obj(s, p, ['id', 'value']);
    return { id: text(so, 'id', p, 8), value: count(so, 'value', p) };
  });
  const statIds = new Set<string>();
  for (const s of stats) {
    if (statIds.has(s.id)) fail(`${path}.stats`, `duplicate stat "${s.id}"`);
    statIds.add(s.id);
  }
  const skills = list(o, 'skills', path, 100).map((s, i) => {
    const p = `${path}.skills[${i}]`;
    const so = obj(s, p, ['id', 'name', 'ranks']);
    return { id: text(so, 'id', p, 60), name: text(so, 'name', p, 80), ranks: count(so, 'ranks', p) };
  });
  const spellListsKnown = list(o, 'spellListsKnown', path, 50).map((s, i) => {
    if (typeof s !== 'string' || s.trim() === '' || s.length > 60) return fail(`${path}.spellListsKnown[${i}]`, 'expected a list id');
    return s;
  });
  const equipment = list(o, 'equipment', path, 100).map((e, i) => {
    const p = `${path}.equipment[${i}]`;
    const eo = obj(e, p, ['name', 'notes']);
    return { name: text(eo, 'name', p, 80), notes: text(eo, 'notes', p, 500, true) };
  });
  const character: Character = {
    schemaVersion: 1,
    id: text(o, 'id', path, 64), name: text(o, 'name', path, 60),
    race: text(o, 'race', path, 60), profession: text(o, 'profession', path, 60),
    stats, skills, spellListsKnown,
    experiencePoints: count(o, 'experiencePoints', path),
    hitsTaken: count(o, 'hitsTaken', path), maxHits: count(o, 'maxHits', path),
    currentPP: count(o, 'currentPP', path), maxPP: count(o, 'maxPP', path),
    equipment,
  };
  if (character.currentPP > character.maxPP) fail(`${path}.currentPP`, `exceeds maxPP (${character.maxPP})`);
  return character;
}
