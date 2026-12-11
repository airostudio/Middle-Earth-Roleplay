import { EngineError } from './errors';

export interface RollModifier {
  readonly label: string;
  readonly value: number;
}

export type AuditPurpose = 'attack' | 'critical' | 'fumble' | 'maneuver' | 'spell-learning';
export const AUDIT_PURPOSES: readonly AuditPurpose[] = ['attack', 'critical', 'fumble', 'maneuver', 'spell-learning'];

/** One line of the mechanical log: how a roll became a result. Frozen when created. */
export interface RollAuditEntry {
  readonly id: string;
  readonly purpose: AuditPurpose;
  /** The unmodified d100 roll. */
  readonly roll: number;
  readonly modifiers: readonly RollModifier[];
  /** roll + all modifiers. */
  readonly total: number;
  /** The table consulted, or null when no table was used (e.g. a maneuver success check). */
  readonly table: string | null;
  /** The matched row, or null when no table was used. */
  readonly row: string | null;
  /** The outcome as the table (or rule) states it. */
  readonly result: string;
}

/** Where audit IDs come from. Injected like RandomSource so results stay reproducible in tests. */
export interface IdSource {
  nextId(): string;
}

export const cryptoIdSource: IdSource = {
  nextId(): string {
    const webCrypto: Crypto | undefined = globalThis.crypto;
    if (webCrypto === undefined || typeof webCrypto.randomUUID !== 'function') {
      throw new EngineError('RANDOM_UNAVAILABLE', 'globalThis.crypto.randomUUID is not available');
    }
    return webCrypto.randomUUID();
  },
};

/** Deterministic IDs ("roll-1", "roll-2", …) for tests and replays. */
export function createSequentialIdSource(prefix = 'roll'): IdSource {
  let n = 0;
  return {
    nextId(): string {
      n += 1;
      return `${prefix}-${n}`;
    },
  };
}

/** Build a frozen audit entry; total is computed from roll + modifiers so it can't disagree with them. */
export function createAuditEntry(
  ids: IdSource,
  fields: Omit<RollAuditEntry, 'id' | 'total'>,
): RollAuditEntry {
  const modifiers = Object.freeze(fields.modifiers.map((m) => Object.freeze({ label: m.label, value: m.value })));
  const total = fields.roll + modifiers.reduce((sum, m) => sum + m.value, 0);
  return Object.freeze({ id: ids.nextId(), ...fields, modifiers, total });
}

function fail(path: string, message: string): never {
  throw new EngineError('INVALID_INPUT', `${path}: ${message}`);
}

/**
 * Rebuild an audit entry from untrusted JSON (a saved campaign, an API body).
 * Rejects anything malformed, including a total that doesn't match roll + modifiers.
 */
export function parseRollAuditEntry(value: unknown, path = 'auditEntry'): RollAuditEntry {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) fail(path, 'expected an object');
  const o = value as { readonly [key: string]: unknown };
  const keys = ['id', 'purpose', 'roll', 'modifiers', 'total', 'table', 'row', 'result'];
  for (const key of Object.keys(o)) if (!keys.includes(key)) fail(`${path}.${key}`, 'unknown field');
  const str = (k: string): string => {
    const v = o[k];
    if (typeof v !== 'string' || v === '') fail(`${path}.${k}`, 'expected a non-empty string');
    return v;
  };
  const nullableStr = (k: string): string | null => (o[k] === null ? null : str(k));
  const int = (v: unknown, p: string): number => {
    if (typeof v !== 'number' || !Number.isInteger(v)) fail(p, 'expected an integer');
    return v;
  };
  const purpose = str('purpose');
  if (!(AUDIT_PURPOSES as readonly string[]).includes(purpose)) fail(`${path}.purpose`, `unknown purpose "${purpose}"`);
  const mods = o['modifiers'];
  if (!Array.isArray(mods)) fail(`${path}.modifiers`, 'expected an array');
  const modifiers = mods.map((m: unknown, i): RollModifier => {
    const mp = `${path}.modifiers[${i}]`;
    if (typeof m !== 'object' || m === null) fail(mp, 'expected an object');
    const mo = m as { readonly [key: string]: unknown };
    if (typeof mo['label'] !== 'string') fail(`${mp}.label`, 'expected a string');
    return { label: mo['label'], value: int(mo['value'], `${mp}.value`) };
  });
  const roll = int(o['roll'], `${path}.roll`);
  if (roll < 1 || roll > 100) fail(`${path}.roll`, 'must be 1–100');
  const entry = createAuditEntry({ nextId: () => str('id') }, {
    purpose: purpose as AuditPurpose,
    roll,
    modifiers,
    table: nullableStr('table'),
    row: nullableStr('row'),
    result: str('result'),
  });
  if (int(o['total'], `${path}.total`) !== entry.total) fail(`${path}.total`, `does not equal roll + modifiers (${entry.total})`);
  return entry;
}
