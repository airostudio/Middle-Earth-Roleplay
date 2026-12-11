/**
 * MERP rule constants (not table data). Each one comes from a session brief and is
 * marked for checking against the MERP 2nd Edition rulebook. If the book differs,
 * fix the value here: tests import these constants rather than repeating the numbers.
 */

/** Spell list learning: each rank gives this % chance (brief 2026-12-11, citation 3). Rank 5 = 100%. */
export const SPELL_LEARNING_PERCENT_PER_RANK = 20;

/** Power points per spell level: a spell costs PP equal to its level (brief 2026-12-11, citation 3). */
export const PP_COST_PER_SPELL_LEVEL = 1;

/** Hours of rest that fully restore power points (brief 2026-12-11, citation 3). */
export const FULL_PP_RECOVERY_REST_HOURS = 8;

/** Maneuver difficulty modifiers (brief 2026-12-11). */
export const MANEUVER_DIFFICULTIES = {
  routine: { name: 'Routine', modifier: 30 },
  easy: { name: 'Easy', modifier: 20 },
  light: { name: 'Light', modifier: 10 },
  medium: { name: 'Medium', modifier: 0 },
  hard: { name: 'Hard', modifier: -10 },
  'very-hard': { name: 'Very Hard', modifier: -20 },
  'extremely-hard': { name: 'Extremely Hard', modifier: -30 },
} as const;

export type ManeuverDifficulty = keyof typeof MANEUVER_DIFFICULTIES;

export function isManeuverDifficulty(value: string): value is ManeuverDifficulty {
  return Object.prototype.hasOwnProperty.call(MANEUVER_DIFFICULTIES, value);
}

/**
 * A maneuver succeeds when its total is greater than this. The brief gives no threshold for
 * maneuvers; 100 matches its maneuver-EP rule ("roll > 100"). VERIFY against the rulebook.
 */
export const MANEUVER_SUCCESS_ABOVE = 100;

/** EP needed for each level, 1st–10th (brief 2026-12-11, citation 5). Higher levels are not yet known. */
export const LEVEL_THRESHOLDS: readonly { readonly level: number; readonly ep: number }[] = [
  { level: 1, ep: 10_000 },
  { level: 2, ep: 20_000 },
  { level: 3, ep: 30_000 },
  { level: 4, ep: 40_000 },
  { level: 5, ep: 50_000 },
  { level: 6, ep: 70_000 },
  { level: 7, ep: 90_000 },
  { level: 8, ep: 110_000 },
  { level: 9, ep: 130_000 },
  { level: 10, ep: 150_000 },
];

/** EP per hit point of damage taken (brief 2026-12-11, citations 17/21). */
export const EP_PER_HIT_TAKEN = 1;

/** Travel EP per mile by territory (brief 2026-12-11, citations 17/21). */
export const TRAVEL_EP_PER_MILE = { unfamiliar: 1, dangerous: 2, extreme: 3 } as const;
export type TravelTerritory = keyof typeof TRAVEL_EP_PER_MILE;

/** Maneuver EP is awarded only when the total exceeds this and the maneuver was unique or inspired (brief). */
export const MANEUVER_EP_REQUIRES_TOTAL_ABOVE = 100;

/**
 * Open-ended d100 thresholds (ENG-02). UNVERIFIED: no rulebook page yet, and the secondary sources
 * gathered on 2026-12-11 disagree (high from 96 or from 95; low up to 05 or up to 04). 96 / 05 is the
 * most common reading. Check against MERP 2nd Ed. and fix here; ENG-02 stays failing until then.
 */
export const OPEN_ENDED_THRESHOLDS = { highFrom: 96, lowUpTo: 5 } as const;
