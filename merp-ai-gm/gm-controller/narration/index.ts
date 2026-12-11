/** Narration layer (pure): prompt template, LLM reply validation and template fallback. No I/O. */
export {
  parseNarrativeContext, isNarrationResponse, readText, NARRATION_LIMITS,
  type NarrativeContext, type CharacterSummary, type NarrationOutput, type NarrationSource, type NarrationResponse, type NarrationRequest,
} from './types';
export { buildNarrationPrompt, formatRecentContext, PROMPT_SECTIONS, OUTPUT_RULES, NARRATION_SYSTEM_PROMPT, type NarrationPrompt } from './prompt';
export {
  validateNarration, parseNarrationOutput, checkNarrationNumbers, numbersIn, type NarrationCheck, type NarrationRejectionReason,
} from './response-check';
export { fallbackNarration, FALLBACK_OPENERS } from './fallback';
