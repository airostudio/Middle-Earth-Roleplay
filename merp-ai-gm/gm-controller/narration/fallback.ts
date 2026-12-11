import type { EngineResult } from '../../engine';
import type { NarrationDirective, Tone } from '../controller';
import type { NarrationOutput } from './types';

/** Opening line per tone for template narration. */
export const FALLBACK_OPENERS: Record<Tone, string> = {
  clinical: 'The ruling is recorded.',
  dramatic: 'Everything hangs on this moment.',
  comedic: 'Well. That happened.',
  ominous: 'A cold stillness falls.',
  'matter-of-fact': 'So it goes.',
};

/** A number-free sentence for the outcome, for GMs who keep rolls hidden. */
function outcomeSentence(result: EngineResult, directive: NarrationDirective, actor: string): string {
  switch (result.kind) {
    case 'attack': {
      const r = result.result;
      if (r.fumble !== null) return `${actor} fumbles the attack: ${r.fumble.description}`;
      if (directive.outcomeAdjustment !== null) return `${actor}'s attack strikes home: ${directive.outcomeAdjustment.to.description} The victim survives.`;
      if (r.critical !== null) return `${actor}'s attack strikes home: ${r.critical.description}`;
      return r.hits > 0 ? `${actor}'s attack lands.` : `${actor}'s attack fails to find its mark.`;
    }
    case 'fumble': return `${actor} fumbles: ${result.result.description}`;
    case 'maneuver': {
      const r = result.result;
      if (r.success) return `${actor} succeeds.`;
      return r.consequence === null ? `${actor} fails.` : `${actor} fails: ${r.consequence}.`;
    }
    case 'spell-cast': return result.result.cast ? `${actor} casts the spell.` : `${actor} reaches for the spell, but it does not come.`;
    case 'spell-learning': return result.result.learned ? `${actor} masters the spell list.` : `The spell list stays beyond ${actor}'s grasp for now.`;
  }
}

/**
 * Template narration used when the LLM is unavailable, fails, times out or is rejected.
 * Uses the directive's tone. When rolls are visible it repeats the mechanical text verbatim;
 * when they are hidden it states the outcome without numbers. Never changes the outcome.
 */
export function fallbackNarration(directive: NarrationDirective, engineResult: EngineResult, actor: string): NarrationOutput {
  const opener = FALLBACK_OPENERS[directive.tone];
  const body = directive.playerVisibleAudit && directive.outcomeAdjustment === null
    ? directive.mechanicalText.split('\n').join(' ')
    : outcomeSentence(engineResult, directive, actor);
  return { narrativeText: `${opener} ${body}`, npcDialogue: null };
}
