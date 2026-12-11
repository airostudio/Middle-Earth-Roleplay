/** Machine-readable reasons an engine call can be rejected. */
export type EngineErrorCode =
  | 'INVALID_INPUT'
  | 'UNKNOWN_TABLE'
  | 'UNKNOWN_ARMOR_TYPE'
  | 'UNKNOWN_WEAPON'
  | 'UNKNOWN_SPELL_LIST'
  | 'UNKNOWN_SPELL'
  | 'UNKNOWN_DIFFICULTY'
  | 'TABLE_ROW_MISSING'
  | 'INVALID_TABLE_DATA'
  | 'RANDOM_UNAVAILABLE';

/**
 * Thrown for invalid input or missing data. Engine functions are pure: they either
 * return a result object or throw an EngineError. They never return a guessed value.
 */
export class EngineError extends Error {
  readonly code: EngineErrorCode;

  constructor(code: EngineErrorCode, message: string) {
    super(`[${code}] ${message}`);
    this.name = 'EngineError';
    this.code = code;
  }
}

export function assertInteger(value: number, label: string): void {
  if (!Number.isInteger(value)) {
    throw new EngineError('INVALID_INPUT', `${label} must be an integer, got ${String(value)}`);
  }
}

export function assertNonNegativeInteger(value: number, label: string): void {
  assertInteger(value, label);
  if (value < 0) throw new EngineError('INVALID_INPUT', `${label} must be ≥ 0, got ${value}`);
}

export function assertD100(value: number, label: string): void {
  assertInteger(value, label);
  if (value < 1 || value > 100) throw new EngineError('INVALID_INPUT', `${label} must be 1–100, got ${value}`);
}
