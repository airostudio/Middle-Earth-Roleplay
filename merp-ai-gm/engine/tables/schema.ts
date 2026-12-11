import { EngineError } from '../errors';

/**
 * Helpers for validating untrusted JSON table data. Every failure throws
 * EngineError('INVALID_TABLE_DATA') with the JSON path of the problem.
 */

export type JsonObject = { readonly [key: string]: unknown };

export function invalid(path: string, message: string): never {
  throw new EngineError('INVALID_TABLE_DATA', `${path}: ${message}`);
}

export function asObject(value: unknown, path: string): JsonObject {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) invalid(path, 'expected an object');
  return value as JsonObject;
}

export function asArray(value: unknown, path: string): readonly unknown[] {
  if (!Array.isArray(value)) invalid(path, 'expected an array');
  return value;
}

export function asString(value: unknown, path: string): string {
  if (typeof value !== 'string' || value.trim() === '') invalid(path, 'expected a non-empty string');
  return value;
}

export function asNullableString(value: unknown, path: string): string | null {
  return value === null ? null : asString(value, path);
}

export function asBoolean(value: unknown, path: string): boolean {
  if (typeof value !== 'boolean') invalid(path, 'expected a boolean');
  return value;
}

export function asInteger(value: unknown, path: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value)) invalid(path, 'expected an integer');
  return value;
}

export function asNullableInteger(value: unknown, path: string): number | null {
  return value === null ? null : asInteger(value, path);
}

/** Reject keys outside `allowed` (catches transcription typos) and require every key in `required`. */
export function checkKeys(obj: JsonObject, allowed: readonly string[], required: readonly string[], path: string): void {
  for (const key of Object.keys(obj)) {
    if (!allowed.includes(key)) invalid(`${path}.${key}`, `unknown field (allowed: ${allowed.join(', ')})`);
  }
  for (const key of required) {
    if (!(key in obj)) invalid(`${path}.${key}`, 'missing required field');
  }
}

export function checkSchemaVersion(obj: JsonObject, expected: number, path: string): void {
  const version = asInteger(obj['schemaVersion'], `${path}.schemaVersion`);
  if (version !== expected) invalid(`${path}.schemaVersion`, `expected ${expected}, got ${version}`);
}

/** Where a table was transcribed from. `page` stays null until checked against the book. */
export interface TableSource {
  readonly book: string;
  readonly table: string;
  readonly page: number | null;
}

export function parseSource(value: unknown, path: string): TableSource {
  const obj = asObject(value, path);
  checkKeys(obj, ['book', 'table', 'page'], ['book', 'table', 'page'], path);
  return {
    book: asString(obj['book'], `${path}.book`),
    table: asString(obj['table'], `${path}.table`),
    page: asNullableInteger(obj['page'], `${path}.page`),
  };
}

/**
 * An inclusive roll range. `min: null` means "and below" (first row only);
 * `max: null` means "and above" (last row only).
 */
export interface RollRange {
  readonly min: number | null;
  readonly max: number | null;
}

export function parseRange(obj: JsonObject, path: string): RollRange {
  const min = asNullableInteger(obj['min'], `${path}.min`);
  const max = asNullableInteger(obj['max'], `${path}.max`);
  if (min !== null && max !== null && min > max) invalid(path, `min (${min}) is greater than max (${max})`);
  return { min, max };
}

export function rangeContains(range: RollRange, roll: number): boolean {
  return (range.min === null || roll >= range.min) && (range.max === null || roll <= range.max);
}

export function formatRange(range: RollRange): string {
  if (range.min === null && range.max === null) return 'any';
  if (range.min === null) return `≤${range.max}`;
  if (range.max === null) return `${range.min}+`;
  return range.min === range.max ? `${range.min}` : `${range.min}–${range.max}`;
}

/**
 * Rows must be in ascending order and must not overlap. Gaps are allowed while a
 * table is incomplete (rows still TODO); a `complete` table must cover every
 * integer, open-ended at both ends.
 */
export function checkRows(rows: readonly RollRange[], complete: boolean, path: string): void {
  rows.forEach((row, i) => {
    if (row.min === null && i !== 0) invalid(`${path}[${i}].min`, 'only the first row may be open below (null)');
    if (row.max === null && i !== rows.length - 1) invalid(`${path}[${i}].max`, 'only the last row may be open above (null)');
    const prev = i > 0 ? rows[i - 1] : undefined;
    if (prev?.max != null && row.min !== null) {
      if (row.min <= prev.max) invalid(`${path}[${i}]`, `range ${formatRange(row)} overlaps or precedes ${formatRange(prev)}`);
      if (complete && row.min !== prev.max + 1) invalid(`${path}[${i}]`, `gap between ${formatRange(prev)} and ${formatRange(row)}`);
    }
  });
  if (complete) {
    const first = rows[0];
    const last = rows[rows.length - 1];
    if (first === undefined || last === undefined) invalid(path, 'a complete table needs rows');
    if (first.min !== null) invalid(`${path}[0].min`, 'a complete table must start open below (min: null)');
    if (last.max !== null) invalid(`${path}[${rows.length - 1}].max`, 'a complete table must end open above (max: null)');
  }
}

export function findRow<T extends RollRange>(rows: readonly T[], roll: number): T | undefined {
  return rows.find((row) => rangeContains(row, roll));
}
