import { describe, expect, it } from 'vitest';
import { resolveOpenEnded, rollOpenEnded } from './dice';
import { EngineError } from './errors';
import { createD100Script } from './random';
import { OPEN_ENDED_THRESHOLDS } from './rules';

// ENG-02 stays failing: these test the mechanism with the provisional 96 / 05 thresholds, not the rulebook.
const { highFrom, lowUpTo } = OPEN_ENDED_THRESHOLDS;

describe('open-ended d100 (mechanism; thresholds unverified)', () => {
  it('a roll between the thresholds is not open-ended', () => {
    expect(resolveOpenEnded([50])).toEqual({ rolls: [50], direction: null, total: 50 });
    expect(resolveOpenEnded([lowUpTo + 1]).direction).toBeNull();
    expect(resolveOpenEnded([highFrom - 1]).direction).toBeNull();
  });

  it('high: adds rerolls while they stay high', () => {
    expect(resolveOpenEnded([highFrom, 40])).toEqual({ rolls: [highFrom, 40], direction: 'high', total: highFrom + 40 });
    expect(resolveOpenEnded([100, 98, 7]).total).toBe(205);
  });

  it('low: subtracts rerolls while they come up high', () => {
    expect(resolveOpenEnded([lowUpTo, 30])).toEqual({ rolls: [lowUpTo, 30], direction: 'low', total: lowUpTo - 30 });
    expect(resolveOpenEnded([2, 97, 10]).total).toBe(2 - 97 - 10);
    expect(resolveOpenEnded([1, 3]).total).toBe(-2); // a low reroll ends the chain
  });

  it('rejects a chain with missing or extra rolls, and non-d100 values', () => {
    expect(() => resolveOpenEnded([])).toThrow(EngineError);
    expect(() => resolveOpenEnded([99])).toThrow(/needs roll 2/);
    expect(() => resolveOpenEnded([50, 12])).toThrow(/ends after 1/);
    expect(() => resolveOpenEnded([0])).toThrow(EngineError);
  });

  it("thresholds are parameters, so the book's values drop in without code changes", () => {
    expect(resolveOpenEnded([95, 10], { highFrom: 95, lowUpTo: 4 }).total).toBe(105);
    expect(resolveOpenEnded([5], { highFrom: 95, lowUpTo: 4 }).direction).toBeNull();
  });

  it('rollOpenEnded consumes exactly the chain from the injected source', () => {
    expect(rollOpenEnded(createD100Script([99, 97, 12, 55]))).toEqual({ rolls: [99, 97, 12], direction: 'high', total: 208 });
    expect(rollOpenEnded(createD100Script([3, 40]))).toEqual({ rolls: [3, 40], direction: 'low', total: -37 });
  });
});
