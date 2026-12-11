import type { EngineResult } from '../../engine';
import type { NarrationDirective, PersonalityVector } from '../../gm-controller';

export interface CombatLogEntry {
  readonly id: string;
  /** Wall-clock time the action was taken (UI only; never enters the engine). */
  readonly at: Date;
  readonly actor: string;
  /** The player character who acted, if any. */
  readonly characterId: string | null;
  readonly action: string;
  /** Scene location and GM personality the controller used: saved so the directive can be recomputed on load. */
  readonly location: string;
  readonly personality: PersonalityVector;
  readonly engineResult: EngineResult;
  readonly directive: NarrationDirective;
}

const signed = (v: number): string => (v < 0 ? `−${Math.abs(v)}` : `+${v}`);

/** HH:MM:SS in 24-hour time. */
export function formatTime(at: Date): string {
  const two = (n: number): string => String(n).padStart(2, '0');
  return `${two(at.getHours())}:${two(at.getMinutes())}:${two(at.getSeconds())}`;
}

/**
 * The "→ result" part of a log line, read straight from the engine result.
 * `withNumbers` false gives the narrative summary shown when this GM hides rolls: outcome words only.
 * Under the lethality override the hidden summary follows the presented outcome.
 */
export function resultSummary(r: EngineResult, directive: NarrationDirective, withNumbers: boolean): string {
  switch (r.kind) {
    case 'attack': {
      const a = r.result;
      if (a.fumble !== null) return withNumbers ? `fumble (${a.fumble.tableId} ${a.fumble.row}: ${a.fumble.description})` : 'fumble';
      if (!withNumbers) {
        if (directive.outcomeAdjustment !== null) return `hit; critical: ${directive.outcomeAdjustment.to.description}`;
        if (a.critical !== null) return `hit; critical: ${a.critical.description}`;
        return a.hits > 0 ? 'hit' : 'miss';
      }
      const crit = a.critical === null ? '' : `, ${a.criticalLetter ?? ''} critical: ${a.critical.description}`;
      return `${a.rawTableResult ?? '—'}: ${a.hits} hits${crit} (total ${a.totalHits} hits)`;
    }
    case 'fumble':
      return withNumbers ? `fumble (${r.result.tableId} ${r.result.row}: ${r.result.description})` : 'fumble';
    case 'maneuver': {
      const m = r.result;
      const outcome = m.success ? 'success' : 'failure';
      const consequence = m.consequence === null ? '' : `; ${m.consequence}`;
      return withNumbers ? `${outcome} (total ${m.total}, margin ${signed(m.margin)})${consequence}` : `${outcome}${consequence}`;
    }
    case 'spell-cast': {
      const c = r.result;
      if (!withNumbers) return c.cast ? 'cast' : 'refused';
      return c.cast ? `cast (${c.ppCost} PP; PP ${c.ppBefore} → ${c.ppAfter})` : `refused (${c.refusal ?? 'unknown'})`;
    }
    case 'spell-learning': {
      const l = r.result;
      const outcome = l.learned ? 'learned' : 'not learned';
      return withNumbers ? `${outcome} (d100 ${l.roll} vs ${l.chance}%)` : outcome;
    }
  }
}
