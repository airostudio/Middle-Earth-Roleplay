import { assertInteger, assertNonNegativeInteger, EngineError } from './errors';
import { DEFAULT_GAME_DATA, type GameData } from './game-data';
import {
  EP_PER_HIT_TAKEN, isManeuverDifficulty, LEVEL_THRESHOLDS, MANEUVER_EP_REQUIRES_TOTAL_ABOVE, TRAVEL_EP_PER_MILE,
  type ManeuverDifficulty, type TravelTerritory,
} from './rules';
import { isCriticalLetter, type CriticalLetter } from './tables/attack-table';
import { findRow } from './tables/schema';

// ---------- Levels (ENG-13) ----------

/** EP needed to reach `level` (0 for level 0). Throws for levels beyond the known thresholds. */
export function experienceForLevel(level: number): number {
  assertNonNegativeInteger(level, 'level');
  if (level === 0) return 0;
  const threshold = LEVEL_THRESHOLDS.find((t) => t.level === level);
  if (threshold === undefined) {
    const max = LEVEL_THRESHOLDS[LEVEL_THRESHOLDS.length - 1]?.level ?? 0;
    throw new EngineError('TABLE_ROW_MISSING', `no EP threshold known for level ${level} (thresholds are known up to level ${max})`);
  }
  return threshold.ep;
}

export interface LevelStanding {
  readonly experience: number;
  readonly level: number;
  /** EP needed for the next level, or null when it is beyond the known thresholds. */
  readonly nextLevelAt: number | null;
  /** True when EP is at or past the highest known threshold: the real level may be higher. */
  readonly beyondKnownThresholds: boolean;
}

/** The level a character with `experience` EP has reached (level 0 below the 1st-level threshold). */
export function levelForExperience(experience: number): LevelStanding {
  assertNonNegativeInteger(experience, 'experience');
  let level = 0;
  for (const t of LEVEL_THRESHOLDS) {
    if (experience >= t.ep) level = t.level;
  }
  const next = LEVEL_THRESHOLDS.find((t) => t.level === level + 1);
  return { experience, level, nextLevelAt: next?.ep ?? null, beyondKnownThresholds: next === undefined };
}

// ---------- Experience points (ENG-12) ----------

export type ExperienceEvent =
  | { readonly type: 'hits-taken'; readonly hits: number }
  | { readonly type: 'critical'; readonly severity: CriticalLetter }
  | { readonly type: 'kill'; readonly victimLevel: number }
  | { readonly type: 'maneuver'; readonly difficulty: ManeuverDifficulty; readonly total: number; readonly uniqueOrInspired: boolean }
  | { readonly type: 'spell'; readonly spellLevel: number }
  | { readonly type: 'idea'; readonly points: number }
  | { readonly type: 'travel'; readonly miles: number; readonly territory: TravelTerritory }
  | { readonly type: 'misc'; readonly points: number; readonly reason?: string };

export type ExperienceCategory = 'hits' | 'critical' | 'kill' | 'maneuver' | 'spell' | 'idea' | 'travel' | 'misc';

export interface ExperienceBreakdown {
  readonly total: number;
  readonly byCategory: Readonly<Record<ExperienceCategory, number>>;
  readonly lines: readonly { readonly event: ExperienceEvent; readonly category: ExperienceCategory; readonly points: number }[];
}

function awardMissing(table: string, todo: string | null): EngineError {
  return new EngineError('TABLE_ROW_MISSING', `experience.json ${table} not transcribed yet${todo === null ? '' : ` (${todo})`}`);
}

function pointsFor(event: ExperienceEvent, data: GameData): { category: ExperienceCategory; points: number } {
  const awards = data.experienceAwards;
  switch (event.type) {
    case 'hits-taken':
      assertNonNegativeInteger(event.hits, 'hits');
      return { category: 'hits', points: event.hits * EP_PER_HIT_TAKEN };
    case 'critical': {
      if (!isCriticalLetter(event.severity)) throw new EngineError('INVALID_INPUT', `unknown critical severity "${String(event.severity)}"`);
      if (awards.criticalPoints === null) throw awardMissing('criticalPoints', awards.todo);
      return { category: 'critical', points: awards.criticalPoints[event.severity] };
    }
    case 'kill': {
      assertNonNegativeInteger(event.victimLevel, 'victimLevel');
      if (awards.killPoints === null) throw awardMissing('killPoints', awards.todo);
      const row = findRow(awards.killPoints, event.victimLevel);
      if (row === undefined) throw awardMissing(`killPoints row for victim level ${event.victimLevel}`, awards.todo);
      return { category: 'kill', points: row.points };
    }
    case 'maneuver': {
      if (!isManeuverDifficulty(event.difficulty)) throw new EngineError('UNKNOWN_DIFFICULTY', `unknown difficulty "${String(event.difficulty)}"`);
      assertInteger(event.total, 'total');
      if (!event.uniqueOrInspired || event.total <= MANEUVER_EP_REQUIRES_TOTAL_ABOVE) return { category: 'maneuver', points: 0 };
      if (awards.maneuverPoints === null) throw awardMissing('maneuverPoints', awards.todo);
      return { category: 'maneuver', points: awards.maneuverPoints[event.difficulty] };
    }
    case 'spell': {
      assertInteger(event.spellLevel, 'spellLevel');
      if (event.spellLevel < 1) throw new EngineError('INVALID_INPUT', `spellLevel must be ≥ 1, got ${event.spellLevel}`);
      if (awards.spellPoints === null) throw awardMissing('spellPoints', awards.todo);
      const row = findRow(awards.spellPoints, event.spellLevel);
      if (row === undefined) throw awardMissing(`spellPoints row for spell level ${event.spellLevel}`, awards.todo);
      return { category: 'spell', points: row.points };
    }
    case 'idea':
      assertNonNegativeInteger(event.points, 'points');
      return { category: 'idea', points: event.points };
    case 'travel': {
      assertNonNegativeInteger(event.miles, 'miles');
      if (!Object.prototype.hasOwnProperty.call(TRAVEL_EP_PER_MILE, event.territory)) {
        throw new EngineError('INVALID_INPUT', `unknown territory "${String(event.territory)}" (known: ${Object.keys(TRAVEL_EP_PER_MILE).join(', ')})`);
      }
      return { category: 'travel', points: event.miles * TRAVEL_EP_PER_MILE[event.territory] };
    }
    case 'misc':
      assertNonNegativeInteger(event.points, 'points');
      return { category: 'misc', points: event.points };
    default: {
      const unknownEvent: never = event;
      throw new EngineError('INVALID_INPUT', `unknown experience event ${JSON.stringify(unknownEvent)}`);
    }
  }
}

/** EP for a list of events, itemised by category. */
export function calculateExperienceBreakdown(events: readonly ExperienceEvent[], data: GameData = DEFAULT_GAME_DATA): ExperienceBreakdown {
  const byCategory: Record<ExperienceCategory, number> = { hits: 0, critical: 0, kill: 0, maneuver: 0, spell: 0, idea: 0, travel: 0, misc: 0 };
  const lines = events.map((event) => {
    const { category, points } = pointsFor(event, data);
    byCategory[category] += points;
    return { event, category, points };
  });
  return { total: lines.reduce((sum, l) => sum + l.points, 0), byCategory, lines };
}

/** Total EP for a list of events. */
export function calculateExperience(events: readonly ExperienceEvent[], data: GameData = DEFAULT_GAME_DATA): number {
  return calculateExperienceBreakdown(events, data).total;
}
