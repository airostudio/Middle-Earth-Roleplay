import type { EngineResult } from '../../engine';
import type { NarrationDirective } from '../controller';
import { formatRecentContext } from './prompt';
import { NARRATION_LIMITS, type NarrationOutput, type NarrativeContext } from './types';

export type NarrationRejectionReason =
  | 'not-json' | 'bad-shape' | 'empty' | 'too-long'
  /** A number the engine never produced (e.g. "7 hits" when the engine said 4). */
  | 'contradicting-number'
  /** An engine number in the narration while this GM keeps rolls hidden (fairness ≤ 0.8). */
  | 'reveals-hidden-number';

export type NarrationCheck =
  | { readonly ok: true; readonly output: NarrationOutput }
  | { readonly ok: false; readonly reason: NarrationRejectionReason; readonly detail: string };

const NUMBER = /\d+(?:\.\d+)?/g;

/** Every numeral in a text, normalized ("07" → "7"). Number words are not checked. */
export function numbersIn(text: string): Set<string> {
  return new Set((text.match(NUMBER) ?? []).map((n) => String(Number(n))));
}

function reject(reason: NarrationRejectionReason, detail: string): NarrationCheck {
  return { ok: false, reason, detail };
}

/** Parse the model's raw reply into {narrativeText, npcDialogue}. */
export function parseNarrationOutput(raw: string): NarrationCheck {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return reject('not-json', 'the reply is not JSON');
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return reject('bad-shape', 'the reply is not a JSON object');
  const obj = value as { readonly [key: string]: unknown };
  const text = obj['narrativeText'];
  const dialogue = obj['npcDialogue'] ?? null;
  if (typeof text !== 'string') return reject('bad-shape', 'narrativeText is not a string');
  if (dialogue !== null && typeof dialogue !== 'string') return reject('bad-shape', 'npcDialogue is neither a string nor null');
  const narrativeText = text.trim();
  const npcDialogue = dialogue === null || dialogue.trim() === '' ? null : dialogue.trim();
  if (narrativeText === '') return reject('empty', 'narrativeText is empty');
  if (narrativeText.length > NARRATION_LIMITS.narrativeTextChars) return reject('too-long', `narrativeText exceeds ${NARRATION_LIMITS.narrativeTextChars} characters`);
  if (npcDialogue !== null && npcDialogue.length > NARRATION_LIMITS.npcDialogueChars) return reject('too-long', `npcDialogue exceeds ${NARRATION_LIMITS.npcDialogueChars} characters`);
  return { ok: true, output: { narrativeText, npcDialogue } };
}

/** Story text in the result (table descriptions, the presented outcome, a maneuver consequence): its numbers are not rolls. */
function descriptiveText(result: EngineResult, directive: NarrationDirective): string {
  const parts: string[] = [];
  if (result.kind === 'attack') {
    if (result.result.critical !== null) parts.push(result.result.critical.description);
    if (result.result.fumble !== null) parts.push(result.result.fumble.description);
  }
  if (result.kind === 'fumble') parts.push(result.result.description);
  if (result.kind === 'maneuver' && result.result.consequence !== null) parts.push(result.result.consequence);
  if (directive.outcomeAdjustment !== null) parts.push(directive.outcomeAdjustment.to.description);
  return parts.join('\n');
}

/**
 * Check that the narration's numbers don't contradict the engine.
 * - Engine numbers: every numeral in the mechanical text and the directive's instruction (which carries
 *   the presented outcome when the lethality override applies).
 * - Story numbers: numerals in the story context (stats, scene text) and in the result's descriptions
 *   (e.g. "weapon flies 10 feet"), which the narrator is meant to describe.
 * A numeral in neither set contradicts the engine. When rolls are hidden from the player
 * (directive.playerVisibleAudit false), an engine numeral that isn't also in the context reveals a hidden roll.
 */
export function checkNarrationNumbers(
  output: NarrationOutput, directive: NarrationDirective, narrative: NarrativeContext, engineResult: EngineResult,
): NarrationCheck {
  const engine = numbersIn(`${directive.mechanicalText}\n${directive.instruction}`);
  const context = numbersIn(`${formatRecentContext(narrative)}\n${descriptiveText(engineResult, directive)}`);
  const said = numbersIn(`${output.narrativeText}\n${output.npcDialogue ?? ''}`);
  for (const n of said) {
    if (context.has(n)) continue;
    if (!engine.has(n)) return reject('contradicting-number', `the narration says ${n}, which is not in the engine result`);
    if (!directive.playerVisibleAudit) return reject('reveals-hidden-number', `the narration says ${n}, but this GM keeps rolls hidden`);
  }
  return { ok: true, output };
}

/**
 * Full check of a raw model reply: JSON shape, length, then numbers. npcDialogue is dropped when no NPC is active.
 * On failure the caller discards the reply and uses the fallback narration.
 */
export function validateNarration(raw: string, directive: NarrationDirective, narrative: NarrativeContext, engineResult: EngineResult): NarrationCheck {
  const parsed = parseNarrationOutput(raw);
  if (!parsed.ok) return parsed;
  const output: NarrationOutput = narrative.activeNpcs.length === 0 ? { ...parsed.output, npcDialogue: null } : parsed.output;
  return checkNarrationNumbers(output, directive, narrative, engineResult);
}
