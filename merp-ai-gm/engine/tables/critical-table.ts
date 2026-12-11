import { CRITICAL_LETTERS, type CriticalLetter } from './attack-table';
import {
  asArray, asBoolean, asInteger, asNullableInteger, asNullableString, asObject, asString, checkKeys, checkRows,
  checkSchemaVersion, invalid, parseRange, parseSource, type JsonObject, type RollRange, type TableSource,
} from './schema';

/** Mechanical effects of one critical result row. Fields omitted in JSON default to "no effect". */
export interface CriticalEffects {
  readonly extraHits: number;
  readonly bleedingPerRound: number;
  readonly stunRounds: number;
  readonly stunNoParryRounds: number;
  readonly mustParryRounds: number;
  /** Activity penalty, ≤ 0 (e.g. -10). */
  readonly activityPenalty: number;
  /** Bonus to the attacker's next action (may be 0). */
  readonly attackerBonus: number;
  readonly incapacitated: boolean;
  readonly unconscious: boolean;
  /** null = no death; 0 = instant death; n = dies in n rounds. */
  readonly deathInRounds: number | null;
}

export interface CriticalTableRow extends RollRange, CriticalEffects {
  readonly description: string;
}

export interface CriticalTable {
  readonly id: string;
  readonly name: string;
  readonly verified: boolean;
  readonly complete: boolean;
  readonly source: TableSource;
  readonly todo: string | null;
  readonly rows: readonly CriticalTableRow[];
}

export interface CriticalTableSet {
  readonly tables: ReadonlyMap<string, CriticalTable>;
  /** Added to the critical roll by severity (brief: A −20, B −10, C 0, D +10, E +20). */
  readonly severityModifiers: Readonly<Record<CriticalLetter, number>>;
}

const EFFECT_KEYS = [
  'extraHits', 'bleedingPerRound', 'stunRounds', 'stunNoParryRounds', 'mustParryRounds',
  'activityPenalty', 'attackerBonus', 'incapacitated', 'unconscious', 'deathInRounds',
] as const;

function optionalNonNegative(obj: JsonObject, key: string, path: string): number {
  if (!(key in obj)) return 0;
  const value = asInteger(obj[key], `${path}.${key}`);
  if (value < 0) invalid(`${path}.${key}`, 'must be ≥ 0');
  return value;
}

function parseEffects(value: unknown, path: string): CriticalEffects {
  const obj = asObject(value, path);
  checkKeys(obj, EFFECT_KEYS, [], path);
  const activityPenalty = 'activityPenalty' in obj ? asInteger(obj['activityPenalty'], `${path}.activityPenalty`) : 0;
  if (activityPenalty > 0) invalid(`${path}.activityPenalty`, 'must be ≤ 0');
  const deathInRounds = 'deathInRounds' in obj ? asNullableInteger(obj['deathInRounds'], `${path}.deathInRounds`) : null;
  if (deathInRounds !== null && deathInRounds < 0) invalid(`${path}.deathInRounds`, 'must be ≥ 0 or null');
  return {
    extraHits: optionalNonNegative(obj, 'extraHits', path),
    bleedingPerRound: optionalNonNegative(obj, 'bleedingPerRound', path),
    stunRounds: optionalNonNegative(obj, 'stunRounds', path),
    stunNoParryRounds: optionalNonNegative(obj, 'stunNoParryRounds', path),
    mustParryRounds: optionalNonNegative(obj, 'mustParryRounds', path),
    activityPenalty,
    attackerBonus: 'attackerBonus' in obj ? asInteger(obj['attackerBonus'], `${path}.attackerBonus`) : 0,
    incapacitated: 'incapacitated' in obj ? asBoolean(obj['incapacitated'], `${path}.incapacitated`) : false,
    unconscious: 'unconscious' in obj ? asBoolean(obj['unconscious'], `${path}.unconscious`) : false,
    deathInRounds,
  };
}

function parseRow(value: unknown, path: string): CriticalTableRow {
  const obj = asObject(value, path);
  checkKeys(obj, ['min', 'max', 'description', 'effects'], ['min', 'max', 'description', 'effects'], path);
  return {
    ...parseRange(obj, path),
    description: asString(obj['description'], `${path}.description`),
    ...parseEffects(obj['effects'], `${path}.effects`),
  };
}

const TABLE_KEYS = ['id', 'name', 'verified', 'complete', 'source', 'todo', 'rows'] as const;

/** Parse one effect table (critical or fumble): {id, name, verified, complete, source, todo, rows}. */
export function parseEffectTable(value: unknown, path: string): CriticalTable {
  const obj = asObject(value, path);
  checkKeys(obj, TABLE_KEYS, TABLE_KEYS, path);
  const complete = asBoolean(obj['complete'], `${path}.complete`);
  const rows = asArray(obj['rows'], `${path}.rows`).map((r, i) => parseRow(r, `${path}.rows[${i}]`));
  checkRows(rows, complete, `${path}.rows`);
  return {
    id: asString(obj['id'], `${path}.id`),
    name: asString(obj['name'], `${path}.name`),
    verified: asBoolean(obj['verified'], `${path}.verified`),
    complete,
    source: parseSource(obj['source'], `${path}.source`),
    todo: asNullableString(obj['todo'], `${path}.todo`),
    rows,
  };
}

function parseSeverityModifiers(value: unknown, path: string): Readonly<Record<CriticalLetter, number>> {
  const obj = asObject(value, path);
  checkKeys(obj, CRITICAL_LETTERS, CRITICAL_LETTERS, path);
  return {
    A: asInteger(obj['A'], `${path}.A`),
    B: asInteger(obj['B'], `${path}.B`),
    C: asInteger(obj['C'], `${path}.C`),
    D: asInteger(obj['D'], `${path}.D`),
    E: asInteger(obj['E'], `${path}.E`),
  };
}

/** Validate the contents of data/critical-tables.json. Throws EngineError('INVALID_TABLE_DATA') on any problem. */
export function parseCriticalTables(json: unknown, path = 'critical-tables.json'): CriticalTableSet {
  const root = asObject(json, path);
  checkKeys(root, ['schemaVersion', 'notes', 'severityModifiers', 'tables'], ['schemaVersion', 'severityModifiers', 'tables'], path);
  checkSchemaVersion(root, 1, path);
  const tables = new Map<string, CriticalTable>();
  asArray(root['tables'], `${path}.tables`).forEach((t, i) => {
    const table = parseEffectTable(t, `${path}.tables[${i}]`);
    if (tables.has(table.id)) invalid(`${path}.tables[${i}].id`, `duplicate table id "${table.id}"`);
    tables.set(table.id, table);
  });
  return { tables, severityModifiers: parseSeverityModifiers(root['severityModifiers'], `${path}.severityModifiers`) };
}

/** Fumble tables share the critical table row format (description + effects; extraHits = hits to the fumbler). */
export type FumbleTable = CriticalTable;

/** Validate the contents of data/fumble-tables.json. */
export function parseFumbleTables(json: unknown, path = 'fumble-tables.json'): ReadonlyMap<string, FumbleTable> {
  const root = asObject(json, path);
  checkKeys(root, ['schemaVersion', 'notes', 'tables'], ['schemaVersion', 'tables'], path);
  checkSchemaVersion(root, 1, path);
  const tables = new Map<string, FumbleTable>();
  asArray(root['tables'], `${path}.tables`).forEach((t, i) => {
    const table = parseEffectTable(t, `${path}.tables[${i}]`);
    if (tables.has(table.id)) invalid(`${path}.tables[${i}].id`, `duplicate table id "${table.id}"`);
    tables.set(table.id, table);
  });
  return tables;
}
