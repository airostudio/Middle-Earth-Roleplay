import { DEFAULT_GAME_DATA, type EngineResult, type EngineResultKind, type FumbleResult, type GameData } from '../engine';
import { GmControllerError } from './errors';
import { findMercifulCritical, isFatal, LETHALITY_OVERRIDE_BELOW, type OutcomeAdjustment, type PresentedCritical } from './lethality';
import { describeEffects, mechanicalLines } from './mechanical-text';
import { parsePersonality, type PersonalityVector } from './personality';

export type Tone = 'clinical' | 'dramatic' | 'comedic' | 'ominous' | 'matter-of-fact';
export type Verbosity = 'terse' | 'normal' | 'flourished';
export type Intervention = 'none' | 'soften' | 'exaggerate' | 'redirect';

/** Where the story is when the engine result happens. Used only to word the instruction. */
export interface GameContext {
  readonly scene: string;
  readonly actor: string;
  readonly target?: string;
  readonly recentEvents?: readonly string[];
  /** Rules data used to find the lethality override row. Defaults to the shipped /data. */
  readonly gameData?: GameData;
}

export interface NarrationDirective {
  readonly resultKind: EngineResultKind;
  readonly tone: Tone;
  readonly verbosity: Verbosity;
  readonly intervention: Intervention;
  /** Natural-language instruction for the narration LLM. */
  readonly instruction: string;
  /** The exact engine output as text. Never altered, even when the outcome is softened. */
  readonly mechanicalText: string;
  /** fairness > 0.8: rolls, modifiers and table lookups are shown to the player. */
  readonly playerVisibleAudit: boolean;
  /** Set only by the lethality override; the engine result itself is untouched. */
  readonly outcomeAdjustment: OutcomeAdjustment | null;
  /** Audit entries routed by visibility: the player's combat log, or the GM-only log. */
  readonly log: { readonly player: readonly string[]; readonly gmOnly: readonly string[] };
}

/** Trait thresholds. "> x" and "< x" are strict, as in the brief. */
export const THRESHOLDS = {
  fairnessVisibleAbove: 0.8,
  humorComedicAbove: 0.6,
  strictnessClinicalAtLeast: 0.8,
  patienceTerseBelow: 0.4,
  patienceFlourishedAtLeast: 0.7,
  improvisationFlourishedAtLeast: 0.7,
  improvisationRedirectAtLeast: 0.7,
  improvisationScriptedBelow: 0.3,
  strictnessRulesTalkAtMost: 0.3,
} as const;

export const FUMBLE_COMEDIC_INSTRUCTION = 'Describe this fumble as embarrassing or absurd. The character is not seriously hurt unless the table says so.';
export const FUMBLE_PLAIN_INSTRUCTION = 'Describe this fumble matter-of-factly.';

const TONE_TEXT: Record<Tone, string> = {
  clinical: 'Tone: clinical. Precise and unembellished, like a referee reading the result.',
  dramatic: 'Tone: dramatic. Give the moment weight and tension.',
  comedic: 'Tone: comedic. Light and playful; absurdity is welcome in the description.',
  ominous: 'Tone: ominous. Grave and foreboding.',
  'matter-of-fact': 'Tone: matter-of-fact. Plain, even and factual.',
};

const VERBOSITY_TEXT: Record<Verbosity, string> = {
  terse: 'Length: one or two short sentences.',
  normal: 'Length: a short paragraph.',
  flourished: 'Length: a vivid paragraph with sensory detail.',
};

function validateContext(context: GameContext): void {
  if (typeof context.scene !== 'string' || context.scene.trim() === '') {
    throw new GmControllerError('INVALID_CONTEXT', 'context.scene must be a non-empty string');
  }
  if (typeof context.actor !== 'string' || context.actor.trim() === '') {
    throw new GmControllerError('INVALID_CONTEXT', 'context.actor must be a non-empty string');
  }
}

/** A fumble, whether reported on its own or inside an attack result. */
function fumbleOf(r: EngineResult): FumbleResult | null {
  if (r.kind === 'fumble') return r.result;
  if (r.kind === 'attack') return r.result.fumble;
  return null;
}

function isFailure(r: EngineResult): boolean {
  switch (r.kind) {
    case 'attack': return r.result.fumble !== null || (r.result.hits === 0 && r.result.critical === null);
    case 'fumble': return true;
    case 'maneuver': return !r.result.success;
    case 'spell-cast': return !r.result.cast;
    case 'spell-learning': return !r.result.learned;
  }
}

function hasCritical(r: EngineResult): boolean {
  return r.kind === 'attack' && r.result.critical !== null;
}

function critText(c: PresentedCritical): string {
  const effects = describeEffects(c);
  return `${c.tableId} ${c.tableName} ${c.row}: "${c.description}"${effects.length > 0 ? ` [${effects.join('; ')}]` : ''}`;
}

/**
 * Decide HOW to present an engine result for a GM personality. Pure and deterministic.
 * Never mutates or re-derives engine numbers: mechanicalText is the engine output verbatim,
 * and the only outcome change (the lethality override) is returned separately.
 */
export function processEngineResult(
  engineResult: EngineResult,
  personalityInput: PersonalityVector,
  context: GameContext,
): NarrationDirective {
  const p = parsePersonality(personalityInput);
  validateContext(context);
  const data = context.gameData ?? DEFAULT_GAME_DATA;
  const lines = mechanicalLines(engineResult);
  const mechanicalText = lines.join('\n');

  // Lethality override (the one sanctioned outcome adjustment; see CLAUDE.md).
  let outcomeAdjustment: OutcomeAdjustment | null = null;
  if (engineResult.kind === 'attack' && engineResult.result.critical !== null && isFatal(engineResult.result.critical) && p.lethality < LETHALITY_OVERRIDE_BELOW) {
    const to = findMercifulCritical(engineResult.result.critical, data);
    if (to !== null) outcomeAdjustment = { reason: 'lethality-override', from: engineResult.result.critical, to };
  }

  const fumble = fumbleOf(engineResult);
  const presentedFatal =
    (engineResult.kind === 'attack' && engineResult.result.critical !== null && isFatal(engineResult.result.critical) && outcomeAdjustment === null) ||
    (fumble !== null && isFatal(fumble));

  const tone: Tone = presentedFatal ? 'ominous'
    : p.humor > THRESHOLDS.humorComedicAbove ? 'comedic'
    : p.strictness >= THRESHOLDS.strictnessClinicalAtLeast ? 'clinical'
    : hasCritical(engineResult) ? 'dramatic'
    : 'matter-of-fact';

  const verbosity: Verbosity = p.patience < THRESHOLDS.patienceTerseBelow ? 'terse'
    : p.patience >= THRESHOLDS.patienceFlourishedAtLeast || p.improvisation >= THRESHOLDS.improvisationFlourishedAtLeast ? 'flourished'
    : 'normal';

  const intervention: Intervention = outcomeAdjustment !== null ? 'soften'
    : p.humor > THRESHOLDS.humorComedicAbove && (fumble !== null || hasCritical(engineResult)) ? 'exaggerate'
    : p.improvisation >= THRESHOLDS.improvisationRedirectAtLeast && p.strictness < THRESHOLDS.strictnessClinicalAtLeast && isFailure(engineResult) ? 'redirect'
    : 'none';

  const playerVisibleAudit = p.fairness > THRESHOLDS.fairnessVisibleAbove;

  // Instruction for the narration LLM.
  const parts: string[] = [];
  parts.push(`Narrate what happens to ${context.actor}${context.target === undefined ? '' : ` and ${context.target}`}. Scene: ${context.scene}`);
  if (context.recentEvents !== undefined && context.recentEvents.length > 0) parts.push(`Recent events: ${context.recentEvents.join('; ')}.`);
  parts.push(TONE_TEXT[tone], VERBOSITY_TEXT[verbosity]);
  if (fumble !== null) {
    parts.push(p.humor > THRESHOLDS.humorComedicAbove ? FUMBLE_COMEDIC_INSTRUCTION : FUMBLE_PLAIN_INSTRUCTION);
  }
  if (intervention === 'exaggerate') parts.push('Exaggerate the moment for effect in the description only; the mechanical outcome stays exactly as given.');
  if (intervention === 'redirect') parts.push('After the failure, steer the story toward another opportunity, without undoing or excusing the failure.');
  if (p.strictness >= THRESHOLDS.strictnessClinicalAtLeast) parts.push('Name the modifiers that applied.');
  else if (p.strictness <= THRESHOLDS.strictnessRulesTalkAtMost) parts.push('Keep rules talk out of the narration.');
  if (p.patience < THRESHOLDS.patienceTerseBelow) parts.push('Keep the pace brisk and ask for the next action straight away.');
  else if (p.patience >= THRESHOLDS.patienceFlourishedAtLeast) parts.push('Leave the players room to think, and end by inviting them to plan.');
  if (p.improvisation >= THRESHOLDS.improvisationFlourishedAtLeast) parts.push('You may invent sensory detail and minor bystander reactions, but no new mechanical effects.');
  else if (p.improvisation < THRESHOLDS.improvisationScriptedBelow) parts.push('Do not invent characters, places or events beyond the scene description.');
  parts.push(playerVisibleAudit ? 'The players can see the dice; you may refer to the roll.' : 'Do not mention dice, rolls or numbers.');
  if (outcomeAdjustment !== null) {
    parts.push(`Narrate this outcome instead of the fatal one in the mechanical result: ${critText(outcomeAdjustment.to)}. The character survives.`);
  }
  parts.push('Never change, add or remove hits, effects or outcomes. Outcome to narrate:');
  parts.push(outcomeAdjustment === null ? mechanicalText : `${engineResult.kind === 'attack' ? `${engineResult.result.hits} hits from the attack; critical presented as ` : ''}${critText(outcomeAdjustment.to)}`);

  // Audit routing.
  const auditEntries = [...lines];
  if (outcomeAdjustment !== null) {
    auditEntries.push(`GM intervention: lethality override. Original result: ${critText(outcomeAdjustment.from)}. Presented result: ${critText(outcomeAdjustment.to)}.`);
  }

  return {
    resultKind: engineResult.kind,
    tone,
    verbosity,
    intervention,
    instruction: parts.join('\n'),
    mechanicalText,
    playerVisibleAudit,
    outcomeAdjustment,
    log: playerVisibleAudit ? { player: auditEntries, gmOnly: [] } : { player: [], gmOnly: auditEntries },
  };
}
