/**
 * GM controller: maps (engine result + GM personality vector) -> narration directive.
 *
 * It READS engine results and PRODUCES directives/text only. It must never mutate,
 * re-roll, or replace an engine result. See CLAUDE.md "Critical rule".
 */
export const GM_CONTROLLER_MODULE = 'merp-gm-controller' as const;

export { GmControllerError, type GmControllerErrorCode } from './errors';
export {
  parsePersonality, PERSONALITY_TRAITS, PRESETS, RULES_LAWYER, PHYSICS_BENDER, CHRONICLER,
  type PersonalityVector, type PersonalityTrait, type PersonalityPreset,
} from './personality';
export { formatMechanicalText, mechanicalLines, describeEffects } from './mechanical-text';
export { findMercifulCritical, LETHALITY_OVERRIDE_BELOW, type OutcomeAdjustment, type PresentedCritical } from './lethality';
export {
  processEngineResult, THRESHOLDS, FUMBLE_COMEDIC_INSTRUCTION, FUMBLE_PLAIN_INSTRUCTION,
  type GameContext, type NarrationDirective, type Tone, type Verbosity, type Intervention,
} from './controller';
