import { describe, expect, it } from 'vitest';
import { resolveManeuver, resolveMovingManeuver, resolveStaticManeuver } from './maneuvers';
import { createD100Script } from './random';
import { MANEUVER_DIFFICULTIES, type ManeuverDifficulty } from './rules';
import { errorCode } from './test-helpers';

describe('resolveManeuver', () => {
  it('uses the brief difficulty modifiers', () => {
    expect(Object.fromEntries(Object.entries(MANEUVER_DIFFICULTIES).map(([k, v]) => [k, v.modifier]))).toEqual({
      routine: 30, easy: 20, light: 10, medium: 0, hard: -10, 'very-hard': -20, 'extremely-hard': -30,
    });
  });

  it('returns roll, total, success and margin', () => {
    expect(resolveManeuver({ kind: 'static', roll: 60, skillBonus: 35, difficulty: 'hard' })).toMatchObject({
      roll: 60, difficultyModifier: -10, total: 85, success: false, margin: -15, consequence: null,
    });
    expect(resolveManeuver({ kind: 'static', roll: 60, skillBonus: 35, difficulty: 'easy' })).toMatchObject({
      total: 115, success: true, margin: 15,
    });
  });

  it('treats a total of exactly 100 as failure and 101 as success', () => {
    expect(resolveManeuver({ kind: 'static', roll: 70, skillBonus: 30, difficulty: 'medium' })).toMatchObject({ total: 100, success: false, margin: 0 });
    expect(resolveManeuver({ kind: 'static', roll: 71, skillBonus: 30, difficulty: 'medium' })).toMatchObject({ total: 101, success: true, margin: 1 });
  });

  it('handles roll 1 and roll 100', () => {
    expect(resolveManeuver({ kind: 'static', roll: 1, skillBonus: 0, difficulty: 'extremely-hard' })).toMatchObject({ total: -29, success: false });
    expect(resolveManeuver({ kind: 'static', roll: 100, skillBonus: 0, difficulty: 'routine' })).toMatchObject({ total: 130, success: true, margin: 30 });
  });

  it('adds labelled situational modifiers', () => {
    const result = resolveManeuver({ kind: 'static', roll: 50, skillBonus: 20, difficulty: 'light', otherModifiers: [{ label: 'darkness', value: -15 }] });
    expect(result.total).toBe(65);
    expect(result.modifiers).toEqual([{ label: 'skill bonus', value: 20 }, { label: 'Light', value: 10 }, { label: 'darkness', value: -15 }]);
  });

  it('reports the failure consequence only for failed moving maneuvers', () => {
    const failed = resolveManeuver({ kind: 'moving', roll: 10, skillBonus: 0, difficulty: 'hard', failureConsequence: 'falls 10 feet' });
    expect(failed).toMatchObject({ kind: 'moving', success: false, consequence: 'falls 10 feet' });
    const passed = resolveManeuver({ kind: 'moving', roll: 95, skillBonus: 20, difficulty: 'hard', failureConsequence: 'falls 10 feet' });
    expect(passed).toMatchObject({ success: true, consequence: null });
    expect(errorCode(() => resolveManeuver({ kind: 'static', roll: 50, skillBonus: 0, difficulty: 'hard', failureConsequence: 'x' }))).toBe('INVALID_INPUT');
  });

  it('rejects invalid input', () => {
    expect(errorCode(() => resolveManeuver({ kind: 'static', roll: 0, skillBonus: 0, difficulty: 'medium' }))).toBe('INVALID_INPUT');
    expect(errorCode(() => resolveManeuver({ kind: 'static', roll: 50, skillBonus: 0.5, difficulty: 'medium' }))).toBe('INVALID_INPUT');
    expect(errorCode(() => resolveManeuver({ kind: 'static', roll: 50, skillBonus: 0, difficulty: 'sheer-folly' as ManeuverDifficulty }))).toBe('UNKNOWN_DIFFICULTY');
    expect(errorCode(() => resolveManeuver({ kind: 'static', roll: 50, skillBonus: 0, difficulty: 'medium', otherModifiers: [{ label: 'x', value: 1.5 }] }))).toBe('INVALID_INPUT');
  });
});

describe('rolled maneuvers', () => {
  it('rolls a static maneuver with the injected dice', () => {
    expect(resolveStaticManeuver(25, 'medium', { random: createD100Script([80]) })).toMatchObject({ kind: 'static', roll: 80, total: 105, success: true });
  });

  it('rolls a moving maneuver with the injected dice', () => {
    expect(resolveMovingManeuver(10, 'very-hard', { random: createD100Script([30]), failureConsequence: 'noise' })).toMatchObject({
      kind: 'moving', roll: 30, total: 20, success: false, margin: -80, consequence: 'noise',
    });
  });

  it('uses crypto dice by default', () => {
    for (let i = 0; i < 200; i += 1) {
      const r = resolveStaticManeuver(0, 'medium');
      expect(r.total).toBe(r.roll);
      expect(r.success).toBe(r.total > 100);
    }
  });
});
