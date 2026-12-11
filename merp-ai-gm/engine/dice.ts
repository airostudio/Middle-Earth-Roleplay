import { assertD100, assertInteger, EngineError } from './errors';
import { cryptoRandomSource, type RandomSource } from './random';
import { OPEN_ENDED_THRESHOLDS } from './rules';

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

export interface OpenEndedThresholds {
  /** A d100 at or above this rerolls and adds (and keeps going while the reroll is this high). */
  readonly highFrom: number;
  /** A first d100 at or below this rerolls and subtracts (and keeps going while the reroll is at least highFrom). */
  readonly lowUpTo: number;
}

export interface OpenEndedRoll {
  /** Every d100 consumed, in order: the first roll, then each reroll. */
  readonly rolls: readonly number[];
  readonly direction: 'high' | 'low' | null;
  /** First roll, plus (high) or minus (low) every reroll. Not clamped. */
  readonly total: number;
}

/**
 * Resolve an open-ended d100 from rolls already made (ENG-02, not yet wired into any resolution).
 * High: first roll >= highFrom, roll again and add; repeat while the new roll >= highFrom.
 * Low: first roll <= lowUpTo, roll again and subtract; repeat while the new roll >= highFrom.
 * `rolls` must be exactly the chain the rule consumes: too few or too many is an error.
 */
export function resolveOpenEnded(rolls: readonly number[], thresholds: OpenEndedThresholds = OPEN_ENDED_THRESHOLDS): OpenEndedRoll {
  rolls.forEach((r, i) => assertD100(r, `rolls[${String(i)}]`));
  const [first] = rolls;
  if (first === undefined) throw new EngineError('INVALID_INPUT', 'rolls: at least one d100 is required');
  const direction = first >= thresholds.highFrom ? 'high' : first <= thresholds.lowUpTo ? 'low' : null;
  let total = first;
  let used = 1;
  if (direction !== null) {
    for (;;) {
      const next = rolls[used];
      if (next === undefined) throw new EngineError('INVALID_INPUT', `rolls: the open-ended chain needs roll ${String(used + 1)}`);
      used += 1;
      total += direction === 'high' ? next : -next;
      if (next < thresholds.highFrom) break;
    }
  }
  if (used !== rolls.length) throw new EngineError('INVALID_INPUT', `rolls: the chain ends after ${String(used)} roll(s), got ${String(rolls.length)}`);
  return { rolls: [...rolls], direction, total };
}

/** Roll an open-ended d100 with the injected source. */
export function rollOpenEnded(source: RandomSource = cryptoRandomSource, thresholds: OpenEndedThresholds = OPEN_ENDED_THRESHOLDS): OpenEndedRoll {
  const rolls = [rollD100(source)];
  const first = rolls[0] ?? 0;
  if (first >= thresholds.highFrom || first <= thresholds.lowUpTo) {
    for (;;) {
      const next = rollD100(source);
      rolls.push(next);
      if (next < thresholds.highFrom) break;
    }
  }
  return resolveOpenEnded(rolls, thresholds);
}
