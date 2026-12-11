import { describe, expect, it, vi } from 'vitest';
import { rollD100, rollD100WithModifier } from './dice';
import { EngineError } from './errors';
import {
  createD100Script,
  createScriptedRandomSource,
  createSeededRandomSource,
  cryptoRandomSource,
} from './random';

const REJECTION_LIMIT = 4_294_967_200; // 2^32 - (2^32 % 100)

describe('rollD100', () => {
  it('returns an integer 1–100 with the default crypto source', () => {
    for (let i = 0; i < 1000; i += 1) {
      const roll = rollD100();
      expect(Number.isInteger(roll)).toBe(true);
      expect(roll).toBeGreaterThanOrEqual(1);
      expect(roll).toBeLessThanOrEqual(100);
    }
  });

  it('draws from globalThis.crypto.getRandomValues', () => {
    const spy = vi.spyOn(globalThis.crypto, 'getRandomValues');
    rollD100(cryptoRandomSource);
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });

  it('maps the lowest raw value to 1 and value 99 to 100 (edge rolls)', () => {
    expect(rollD100(createScriptedRandomSource([0]))).toBe(1);
    expect(rollD100(createScriptedRandomSource([99]))).toBe(100);
    expect(rollD100(createScriptedRandomSource([REJECTION_LIMIT - 1]))).toBe(100);
  });

  it('rejects values at or above the bias limit and draws again', () => {
    const source = createScriptedRandomSource([REJECTION_LIMIT, 0xffffffff, 41]);
    expect(rollD100(source)).toBe(42);
  });

  it('is roughly uniform across all 100 faces with the crypto source', () => {
    const counts = new Array<number>(101).fill(0);
    const n = 100_000;
    for (let i = 0; i < n; i += 1) {
      const roll = rollD100();
      counts[roll] = (counts[roll] ?? 0) + 1;
    }
    for (let face = 1; face <= 100; face += 1) {
      // Expected 1000 per face, standard deviation ≈ 31; ±300 is far outside chance.
      expect(counts[face]).toBeGreaterThan(700);
      expect(counts[face]).toBeLessThan(1300);
    }
  });

  it('reproduces the same sequence from the same seed', () => {
    const a = createSeededRandomSource(1234);
    const b = createSeededRandomSource(1234);
    const c = createSeededRandomSource(4321);
    const seqA = Array.from({ length: 20 }, () => rollD100(a));
    const seqB = Array.from({ length: 20 }, () => rollD100(b));
    const seqC = Array.from({ length: 20 }, () => rollD100(c));
    expect(seqA).toEqual(seqB);
    expect(seqA).not.toEqual(seqC);
  });

  it('replays exact d100 values from a d100 script', () => {
    const source = createD100Script([1, 100, 57]);
    expect([rollD100(source), rollD100(source), rollD100(source)]).toEqual([1, 100, 57]);
    expect(() => rollD100(source)).toThrow(EngineError);
  });

  it('rejects invalid d100 script values', () => {
    expect(() => createD100Script([0])).toThrow(/INVALID_INPUT/);
    expect(() => createD100Script([101])).toThrow(/INVALID_INPUT/);
  });
});

describe('rollD100WithModifier', () => {
  it('returns the raw roll and roll + modifier', () => {
    expect(rollD100WithModifier(25, createD100Script([40]))).toEqual({ roll: 40, modified: 65 });
  });

  it('handles roll 1 with a negative modifier and roll 100 with a positive modifier (no clamping)', () => {
    expect(rollD100WithModifier(-20, createD100Script([1]))).toEqual({ roll: 1, modified: -19 });
    expect(rollD100WithModifier(20, createD100Script([100]))).toEqual({ roll: 100, modified: 120 });
  });

  it('rejects a non-integer modifier', () => {
    expect(() => rollD100WithModifier(1.5, createD100Script([50]))).toThrow(/INVALID_INPUT/);
    expect(() => rollD100WithModifier(Number.NaN, createD100Script([50]))).toThrow(/INVALID_INPUT/);
  });
});
