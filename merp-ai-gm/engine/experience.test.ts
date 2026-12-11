import { describe, expect, it } from 'vitest';
import {
  calculateExperience, calculateExperienceBreakdown, experienceForLevel, levelForExperience, type ExperienceEvent,
} from './experience';
import { LEVEL_THRESHOLDS } from './rules';
import { errorCode } from './test-helpers';
import { fixtureGameData } from './test-fixtures';

const data = fixtureGameData();

describe('levels (ENG-13)', () => {
  it('uses the brief thresholds for levels 1–10', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(experienceForLevel)).toEqual([
      10_000, 20_000, 30_000, 40_000, 50_000, 70_000, 90_000, 110_000, 130_000, 150_000,
    ]);
    expect(experienceForLevel(0)).toBe(0);
  });

  it('round-trips level → EP → level, and one EP short is the previous level', () => {
    for (const { level } of LEVEL_THRESHOLDS) {
      const ep = experienceForLevel(level);
      expect(levelForExperience(ep).level).toBe(level);
      expect(levelForExperience(ep - 1).level).toBe(level - 1);
    }
  });

  it('reports the next threshold', () => {
    expect(levelForExperience(0)).toEqual({ experience: 0, level: 0, nextLevelAt: 10_000, beyondKnownThresholds: false });
    expect(levelForExperience(55_000)).toEqual({ experience: 55_000, level: 5, nextLevelAt: 70_000, beyondKnownThresholds: false });
  });

  it('flags EP at or past the highest known threshold instead of inventing level 11+', () => {
    expect(levelForExperience(150_000)).toEqual({ experience: 150_000, level: 10, nextLevelAt: null, beyondKnownThresholds: true });
    expect(levelForExperience(1_000_000).level).toBe(10);
    expect(errorCode(() => experienceForLevel(11))).toBe('TABLE_ROW_MISSING');
  });

  it('rejects invalid input', () => {
    expect(errorCode(() => levelForExperience(-1))).toBe('INVALID_INPUT');
    expect(errorCode(() => levelForExperience(10.5))).toBe('INVALID_INPUT');
    expect(errorCode(() => experienceForLevel(-1))).toBe('INVALID_INPUT');
  });
});

describe('calculateExperience (ENG-12)', () => {
  it('awards 1 EP per hit taken', () => {
    expect(calculateExperience([{ type: 'hits-taken', hits: 37 }], data)).toBe(37);
  });

  it('awards travel EP: 1/2/3 per mile for unfamiliar/dangerous/extreme', () => {
    expect(calculateExperience([{ type: 'travel', miles: 10, territory: 'unfamiliar' }], data)).toBe(10);
    expect(calculateExperience([{ type: 'travel', miles: 10, territory: 'dangerous' }], data)).toBe(20);
    expect(calculateExperience([{ type: 'travel', miles: 10, territory: 'extreme' }], data)).toBe(30);
  });

  it('awards maneuver EP only above 100 and only for unique or inspired maneuvers', () => {
    const m = (total: number, uniqueOrInspired: boolean): ExperienceEvent => ({ type: 'maneuver', difficulty: 'hard', total, uniqueOrInspired });
    expect(calculateExperience([m(100, true)], data)).toBe(0);
    expect(calculateExperience([m(101, false)], data)).toBe(0);
    expect(calculateExperience([m(101, true)], data)).toBe(5); // fixture maneuverPoints.hard
  });

  it('looks up critical, kill and spell points from the award tables', () => {
    expect(calculateExperience([{ type: 'critical', severity: 'C' }], data)).toBe(3);
    expect(calculateExperience([{ type: 'kill', victimLevel: 0 }, { type: 'kill', victimLevel: 7 }], data)).toBe(200);
    expect(calculateExperience([{ type: 'spell', spellLevel: 5 }, { type: 'spell', spellLevel: 6 }], data)).toBe(35);
  });

  it('itemises every category and totals them', () => {
    const events: ExperienceEvent[] = [
      { type: 'hits-taken', hits: 12 },
      { type: 'critical', severity: 'E' },
      { type: 'kill', victimLevel: 4 },
      { type: 'maneuver', difficulty: 'routine', total: 130, uniqueOrInspired: true },
      { type: 'spell', spellLevel: 2 },
      { type: 'idea', points: 100 },
      { type: 'travel', miles: 4, territory: 'dangerous' },
      { type: 'misc', points: 25, reason: 'saved the village' },
    ];
    const breakdown = calculateExperienceBreakdown(events, data);
    expect(breakdown.byCategory).toEqual({ hits: 12, critical: 5, kill: 150, maneuver: 1, spell: 10, idea: 100, travel: 8, misc: 25 });
    expect(breakdown.total).toBe(311);
    expect(Object.values(breakdown.byCategory).reduce((a, b) => a + b, 0)).toBe(breakdown.total);
    expect(breakdown.lines).toHaveLength(events.length);
    expect(calculateExperience(events, data)).toBe(311);
  });

  it('returns 0 for no events', () => {
    expect(calculateExperience([], data)).toBe(0);
  });

  it('rejects invalid events', () => {
    expect(errorCode(() => calculateExperience([{ type: 'hits-taken', hits: -1 }], data))).toBe('INVALID_INPUT');
    expect(errorCode(() => calculateExperience([{ type: 'travel', miles: 1.5, territory: 'extreme' }], data))).toBe('INVALID_INPUT');
    expect(errorCode(() => calculateExperience([{ type: 'idea', points: -5 }], data))).toBe('INVALID_INPUT');
    expect(errorCode(() => calculateExperience([{ type: 'spell', spellLevel: 0 }], data))).toBe('INVALID_INPUT');
  });

  it('with the shipped data, computes the brief-defined categories and refuses untranscribed award tables', () => {
    expect(calculateExperience([{ type: 'hits-taken', hits: 5 }, { type: 'travel', miles: 2, territory: 'extreme' }, { type: 'idea', points: 50 }])).toBe(61);
    expect(calculateExperience([{ type: 'maneuver', difficulty: 'hard', total: 90, uniqueOrInspired: true }])).toBe(0);
    expect(errorCode(() => calculateExperience([{ type: 'critical', severity: 'A' }]))).toBe('TABLE_ROW_MISSING');
    expect(errorCode(() => calculateExperience([{ type: 'kill', victimLevel: 3 }]))).toBe('TABLE_ROW_MISSING');
    expect(errorCode(() => calculateExperience([{ type: 'spell', spellLevel: 3 }]))).toBe('TABLE_ROW_MISSING');
    expect(errorCode(() => calculateExperience([{ type: 'maneuver', difficulty: 'hard', total: 120, uniqueOrInspired: true }]))).toBe('TABLE_ROW_MISSING');
  });
});
