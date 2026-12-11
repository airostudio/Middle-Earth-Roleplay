import { describe, expect, it } from 'vitest';
import { processEngineResult } from './controller';
import { PHYSICS_BENDER, PRESETS } from './personality';
import { ALL_RESULTS, context, deepFreeze, fatalCritical } from './test-fixtures';

describe('engine-result immutability guard (GM-08)', () => {
  it('never mutates (or tries to mutate) a deep-frozen engine result, personality or context', () => {
    const variants = [...PRESETS.map((p) => p.personality), { ...PHYSICS_BENDER.personality, fairness: 0.9 }];
    for (const result of ALL_RESULTS) {
      const before = JSON.stringify(result);
      const frozen = deepFreeze(structuredClone(result));
      for (const personality of variants) {
        // Frozen objects throw on write in strict mode (ES modules), so a write attempt fails the test.
        expect(() => processEngineResult(frozen, deepFreeze({ ...personality }), { ...context })).not.toThrow();
      }
      expect(JSON.stringify(frozen)).toBe(before);
    }
  });

  it('leaves the original critical untouched when the lethality override applies', () => {
    const frozen = deepFreeze(structuredClone(fatalCritical));
    const d = processEngineResult(frozen, PHYSICS_BENDER.personality, context);
    expect(d.outcomeAdjustment).not.toBeNull();
    expect(frozen.kind === 'attack' ? frozen.result.critical?.description : null).toBe('Slain outright.');
    expect(frozen.kind === 'attack' ? frozen.result.critical?.deathInRounds : null).toBe(0);
    expect(frozen.kind === 'attack' ? frozen.result.totalHits : null).toBe(35);
  });
});
