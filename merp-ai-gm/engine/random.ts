import { EngineError } from './errors';

/**
 * The only way randomness enters the engine. Implementations return uniformly
 * distributed unsigned 32-bit integers (0 … 2^32 - 1).
 */
export interface RandomSource {
  nextUint32(): number;
}

const UINT32_RANGE = 0x1_0000_0000;

/** Production source: Web Crypto `getRandomValues` (available in browsers and Node 19+). */
export const cryptoRandomSource: RandomSource = {
  nextUint32(): number {
    const webCrypto: Crypto | undefined = globalThis.crypto;
    if (webCrypto === undefined || typeof webCrypto.getRandomValues !== 'function') {
      throw new EngineError('RANDOM_UNAVAILABLE', 'globalThis.crypto.getRandomValues is not available');
    }
    const buffer = new Uint32Array(1);
    webCrypto.getRandomValues(buffer);
    const value = buffer[0];
    if (value === undefined) {
      throw new EngineError('RANDOM_UNAVAILABLE', 'getRandomValues returned no value');
    }
    return value;
  },
};

/**
 * Deterministic, NON-cryptographic source (mulberry32) for tests and replays.
 * The same seed always yields the same sequence.
 */
export function createSeededRandomSource(seed: number): RandomSource {
  let state = seed >>> 0;
  return {
    nextUint32(): number {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return (t ^ (t >>> 14)) >>> 0;
    },
  };
}

/**
 * Source that replays a fixed list of raw uint32 values, then throws.
 * Use it to test exact rolls and rejection-sampling edge cases.
 */
export function createScriptedRandomSource(values: readonly number[]): RandomSource {
  let index = 0;
  return {
    nextUint32(): number {
      const value = values[index];
      if (value === undefined) {
        throw new EngineError('RANDOM_UNAVAILABLE', `scripted random source exhausted after ${values.length} values`);
      }
      if (!Number.isInteger(value) || value < 0 || value >= UINT32_RANGE) {
        throw new EngineError('INVALID_INPUT', `scripted value must be a uint32, got ${String(value)}`);
      }
      index += 1;
      return value;
    },
  };
}

/** Scripted source whose `rollD100` results are exactly the given d100 values (1–100). */
export function createD100Script(rolls: readonly number[]): RandomSource {
  for (const roll of rolls) {
    if (!Number.isInteger(roll) || roll < 1 || roll > 100) {
      throw new EngineError('INVALID_INPUT', `d100 script values must be integers 1–100, got ${String(roll)}`);
    }
  }
  return createScriptedRandomSource(rolls.map((roll) => roll - 1));
}
