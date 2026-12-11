import { assertInteger } from './errors';
import { cryptoRandomSource, type RandomSource } from './random';

const UINT32_RANGE = 0x1_0000_0000;
/** Largest multiple of 100 that fits in the uint32 range; values at or above it are rejected to avoid modulo bias. */
const D100_REJECTION_LIMIT = UINT32_RANGE - (UINT32_RANGE % 100);

/**
 * Roll a d100: an integer 1–100, uniformly distributed.
 * Uses the crypto-backed source unless another RandomSource is injected (tests, replays).
 */
export function rollD100(source: RandomSource = cryptoRandomSource): number {
  for (;;) {
    const value = source.nextUint32();
    if (value < D100_REJECTION_LIMIT) {
      return (value % 100) + 1;
    }
  }
}

export interface ModifiedRoll {
  /** The unmodified d100 result (1–100). */
  readonly roll: number;
  /** roll + modifier. Not clamped: tables decide what out-of-range totals mean. */
  readonly modified: number;
}

/** Roll a d100 and add an integer modifier (which may be negative). */
export function rollD100WithModifier(modifier: number, source: RandomSource = cryptoRandomSource): ModifiedRoll {
  assertInteger(modifier, 'modifier');
  const roll = rollD100(source);
  return { roll, modified: roll + modifier };
}
