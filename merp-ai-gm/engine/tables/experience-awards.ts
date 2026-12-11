import { CRITICAL_LETTERS, type CriticalLetter } from './attack-table';
import { MANEUVER_DIFFICULTIES, type ManeuverDifficulty } from '../rules';
import {
  asArray, asBoolean, asInteger, asNullableString, asObject, checkKeys, checkRows, checkSchemaVersion, invalid,
  parseRange, parseSource, type RollRange, type TableSource,
} from './schema';

/** A points row keyed by a level range (victim level for kills, spell level for spells). */
export interface LevelPointsRow extends RollRange {
  readonly points: number;
}

/**
 * EP award tables that the brief names but gives no values for. Each is null until
 * transcribed; using a null table makes calculateExperience throw TABLE_ROW_MISSING.
 */
export interface ExperienceAwards {
  readonly verified: boolean;
  readonly source: TableSource;
  readonly todo: string | null;
  readonly criticalPoints: Readonly<Record<CriticalLetter, number>> | null;
  readonly killPoints: readonly LevelPointsRow[] | null;
  readonly maneuverPoints: Readonly<Record<ManeuverDifficulty, number>> | null;
  readonly spellPoints: readonly LevelPointsRow[] | null;
}

function nonNegative(value: unknown, path: string): number {
  const n = asInteger(value, path);
  if (n < 0) invalid(path, 'must be ≥ 0');
  return n;
}

function parseKeyed<K extends string>(value: unknown, keys: readonly K[], path: string): Readonly<Record<K, number>> | null {
  if (value === null) return null;
  const obj = asObject(value, path);
  checkKeys(obj, keys, keys, path);
  const out: Partial<Record<K, number>> = {};
  for (const key of keys) out[key] = nonNegative(obj[key], `${path}.${key}`);
  return out as Record<K, number>;
}

function parseLevelRows(value: unknown, path: string): readonly LevelPointsRow[] | null {
  if (value === null) return null;
  const rows = asArray(value, path).map((r, i): LevelPointsRow => {
    const p = `${path}[${i}]`;
    const obj = asObject(r, p);
    checkKeys(obj, ['min', 'max', 'points'], ['min', 'max', 'points'], p);
    return { ...parseRange(obj, p), points: nonNegative(obj['points'], `${p}.points`) };
  });
  checkRows(rows, true, path);
  return rows;
}

const KEYS = ['schemaVersion', 'notes', 'verified', 'source', 'todo', 'criticalPoints', 'killPoints', 'maneuverPoints', 'spellPoints'] as const;

/** Validate the contents of data/experience.json. */
export function parseExperienceAwards(json: unknown, path = 'experience.json'): ExperienceAwards {
  const root = asObject(json, path);
  checkKeys(root, KEYS, KEYS.filter((k) => k !== 'notes'), path);
  checkSchemaVersion(root, 1, path);
  return {
    verified: asBoolean(root['verified'], `${path}.verified`),
    source: parseSource(root['source'], `${path}.source`),
    todo: asNullableString(root['todo'], `${path}.todo`),
    criticalPoints: parseKeyed(root['criticalPoints'], CRITICAL_LETTERS, `${path}.criticalPoints`),
    killPoints: parseLevelRows(root['killPoints'], `${path}.killPoints`),
    maneuverPoints: parseKeyed(root['maneuverPoints'], Object.keys(MANEUVER_DIFFICULTIES) as ManeuverDifficulty[], `${path}.maneuverPoints`),
    spellPoints: parseLevelRows(root['spellPoints'], `${path}.spellPoints`),
  };
}
