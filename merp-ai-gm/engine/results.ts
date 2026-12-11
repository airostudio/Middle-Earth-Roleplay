import type { AttackResult } from './combat';
import type { ManeuverResult } from './maneuvers';
import type { SpellCastResult, SpellListLearningResult } from './spells';
import type { CriticalEffects } from './tables/critical-table';

/**
 * The result of a fumble table lookup. TYPE ONLY: fumble lookup (ENG-06) is not implemented
 * yet. This is the contract it will fulfil, so downstream code (GM controller, logs) can be
 * built and tested against it. Effects reuse the critical effect fields; `extraHits` are hits
 * the fumbler takes.
 */
export interface FumbleResult extends CriticalEffects {
  readonly tableId: string;
  readonly tableName: string;
  /** The unmodified attack roll that fumbled. */
  readonly attackRoll: number;
  /** The fumble table roll that was looked up. */
  readonly roll: number;
  readonly row: string;
  readonly description: string;
}

/** Any engine output, tagged by kind. This is what the GM controller and the logs consume. */
export type EngineResult =
  | { readonly kind: 'attack'; readonly result: AttackResult }
  | { readonly kind: 'fumble'; readonly result: FumbleResult }
  | { readonly kind: 'maneuver'; readonly result: ManeuverResult }
  | { readonly kind: 'spell-cast'; readonly result: SpellCastResult }
  | { readonly kind: 'spell-learning'; readonly result: SpellListLearningResult };

export type EngineResultKind = EngineResult['kind'];
