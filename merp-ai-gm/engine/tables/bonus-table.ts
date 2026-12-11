import {
  asArray, asBoolean, asInteger, asNullableString, asObject, asString, checkKeys, checkRows, checkSchemaVersion,
  invalid, parseRange, parseSource, type RollRange, type TableSource,
} from './schema';

/** A BT-1 row: a range of stat values and the bonus it gives. Provisional shape; extend if the book has more columns. */
export interface BonusTableRow extends RollRange {
  readonly bonus: number;
}

export interface BonusTable {
  readonly id: string;
  readonly name: string;
  readonly verified: boolean;
  readonly complete: boolean;
  readonly source: TableSource;
  readonly todo: string | null;
  readonly rows: readonly BonusTableRow[];
}

const TABLE_KEYS = ['id', 'name', 'verified', 'complete', 'source', 'todo', 'rows'] as const;

/** Validate the contents of data/bonus-tables.json. */
export function parseBonusTables(json: unknown, path = 'bonus-tables.json'): ReadonlyMap<string, BonusTable> {
  const root = asObject(json, path);
  checkKeys(root, ['schemaVersion', 'notes', 'tables'], ['schemaVersion', 'tables'], path);
  checkSchemaVersion(root, 1, path);
  const tables = new Map<string, BonusTable>();
  asArray(root['tables'], `${path}.tables`).forEach((t, i) => {
    const p = `${path}.tables[${i}]`;
    const obj = asObject(t, p);
    checkKeys(obj, TABLE_KEYS, TABLE_KEYS, p);
    const complete = asBoolean(obj['complete'], `${p}.complete`);
    const rows = asArray(obj['rows'], `${p}.rows`).map((r, j): BonusTableRow => {
      const rp = `${p}.rows[${j}]`;
      const ro = asObject(r, rp);
      checkKeys(ro, ['min', 'max', 'bonus'], ['min', 'max', 'bonus'], rp);
      return { ...parseRange(ro, rp), bonus: asInteger(ro['bonus'], `${rp}.bonus`) };
    });
    checkRows(rows, complete, `${p}.rows`);
    const table: BonusTable = {
      id: asString(obj['id'], `${p}.id`),
      name: asString(obj['name'], `${p}.name`),
      verified: asBoolean(obj['verified'], `${p}.verified`),
      complete,
      source: parseSource(obj['source'], `${p}.source`),
      todo: asNullableString(obj['todo'], `${p}.todo`),
      rows,
    };
    if (tables.has(table.id)) invalid(`${p}.id`, `duplicate table id "${table.id}"`);
    tables.set(table.id, table);
  });
  return tables;
}
