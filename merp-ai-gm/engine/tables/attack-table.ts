import {
  asArray, asBoolean, asNullableString, asObject, asString, checkKeys, checkRows, checkSchemaVersion,
  invalid, parseRange, parseSource, type RollRange, type TableSource,
} from './schema';

export const CRITICAL_LETTERS = ['A', 'B', 'C', 'D', 'E'] as const;
export type CriticalLetter = (typeof CRITICAL_LETTERS)[number];

export function isCriticalLetter(value: string): value is CriticalLetter {
  return (CRITICAL_LETTERS as readonly string[]).includes(value);
}

/** A parsed attack table cell, e.g. "15B" → 15 hits + B critical; "4" → 4 hits; "0" → no effect. */
export interface AttackCell {
  readonly raw: string;
  readonly hits: number;
  readonly criticalLetter: CriticalLetter | null;
}

const CELL_PATTERN = /^(0|[1-9]\d*)([A-E])?$/;

export function parseAttackCell(raw: string): AttackCell | null {
  const match = CELL_PATTERN.exec(raw);
  if (match === null) return null;
  const hits = Number(match[1]);
  const letter = match[2];
  return { raw, hits, criticalLetter: letter !== undefined && isCriticalLetter(letter) ? letter : null };
}

export interface AttackTableRow extends RollRange {
  /** One parsed cell per armor type of the table. */
  readonly results: ReadonlyMap<string, AttackCell>;
}

export interface AttackTable {
  readonly id: string;
  readonly name: string;
  /** Column keys, e.g. "plate", "chain", … */
  readonly armorTypes: readonly string[];
  /** True once every row has been checked against the source book. */
  readonly verified: boolean;
  /** True once the rows cover every possible total. */
  readonly complete: boolean;
  readonly source: TableSource;
  /** What is still missing from the transcription, or null when nothing is. */
  readonly todo: string | null;
  readonly rows: readonly AttackTableRow[];
}

const TABLE_KEYS = ['id', 'name', 'armorTypes', 'verified', 'complete', 'source', 'todo', 'rows'] as const;

function parseRow(value: unknown, armorTypes: readonly string[], path: string): AttackTableRow {
  const obj = asObject(value, path);
  checkKeys(obj, ['min', 'max', 'results'], ['min', 'max', 'results'], path);
  const range = parseRange(obj, path);
  const resultsObj = asObject(obj['results'], `${path}.results`);
  checkKeys(resultsObj, armorTypes, armorTypes, `${path}.results`);
  const results = new Map<string, AttackCell>();
  for (const armorType of armorTypes) {
    const cellPath = `${path}.results.${armorType}`;
    const raw = asString(resultsObj[armorType], cellPath);
    const cell = parseAttackCell(raw);
    if (cell === null) invalid(cellPath, `cell "${raw}" must be hits with an optional critical letter A–E (e.g. "0", "4", "15B")`);
    results.set(armorType, cell);
  }
  return { ...range, results };
}

function parseTable(value: unknown, path: string): AttackTable {
  const obj = asObject(value, path);
  checkKeys(obj, TABLE_KEYS, TABLE_KEYS, path);
  const armorTypes = asArray(obj['armorTypes'], `${path}.armorTypes`).map((a, i) => asString(a, `${path}.armorTypes[${i}]`));
  if (armorTypes.length === 0) invalid(`${path}.armorTypes`, 'needs at least one armor type');
  if (new Set(armorTypes).size !== armorTypes.length) invalid(`${path}.armorTypes`, 'duplicate armor type');
  const complete = asBoolean(obj['complete'], `${path}.complete`);
  const rows = asArray(obj['rows'], `${path}.rows`).map((r, i) => parseRow(r, armorTypes, `${path}.rows[${i}]`));
  checkRows(rows, complete, `${path}.rows`);
  return {
    id: asString(obj['id'], `${path}.id`),
    name: asString(obj['name'], `${path}.name`),
    armorTypes,
    verified: asBoolean(obj['verified'], `${path}.verified`),
    complete,
    source: parseSource(obj['source'], `${path}.source`),
    todo: asNullableString(obj['todo'], `${path}.todo`),
    rows,
  };
}

/** Validate the contents of data/attack-tables.json. Throws EngineError('INVALID_TABLE_DATA') on any problem. */
export function parseAttackTables(json: unknown, path = 'attack-tables.json'): ReadonlyMap<string, AttackTable> {
  const root = asObject(json, path);
  checkKeys(root, ['schemaVersion', 'notes', 'tables'], ['schemaVersion', 'tables'], path);
  checkSchemaVersion(root, 1, path);
  const tables = new Map<string, AttackTable>();
  asArray(root['tables'], `${path}.tables`).forEach((t, i) => {
    const table = parseTable(t, `${path}.tables[${i}]`);
    if (tables.has(table.id)) invalid(`${path}.tables[${i}].id`, `duplicate table id "${table.id}"`);
    tables.set(table.id, table);
  });
  return tables;
}
