/** Machine-readable reasons an engine call can be rejected. */
export type EngineErrorCode =
  | 'INVALID_INPUT'
  | 'UNKNOWN_TABLE'
  | 'UNKNOWN_ARMOR_TYPE'
  | 'UNKNOWN_WEAPON'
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
