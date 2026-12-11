/**
 * MERP 2nd Edition deterministic rules engine.
 *
 * Every exported function in this module must be PURE: same inputs -> same outputs,
 * no I/O, no clock, no Math.random. Randomness enters only through an injected
 * RandomSource (crypto-backed in production, seeded/scripted in tests).
 * The engine runs unchanged in the browser and in Vercel Functions.
 *
 * See ../FEATURES.md for what is implemented.
 */
export { EngineError, type EngineErrorCode } from './errors';
export {
  cryptoRandomSource, createSeededRandomSource, createScriptedRandomSource, createD100Script, type RandomSource,
} from './random';
export {
  resolveOpenEnded, rollD100, rollD100WithModifier, rollOpenEnded, type ModifiedRoll, type OpenEndedRoll, type OpenEndedThresholds,
} from './dice';
export { buildGameData, DEFAULT_GAME_DATA, type GameData, type RawGameData } from './game-data';
export {
  lookupAttackTable, lookupCriticalTable, lookupFumbleTable, lookupStatBonus,
  type AttackTableLookup, type CriticalResult, type FumbleTableLookup, type StatBonusLookup,
} from './lookup';
export {
  resolveAttack, resolveAttackWithRolls, isFumbleRoll, type AttackInput, type AttackResult, type CriticalRoll, type ResolveOptions,
} from './combat';
export {
  createAuditEntry, parseRollAuditEntry, cryptoIdSource, createSequentialIdSource, AUDIT_PURPOSES,
  type RollAuditEntry, type RollModifier, type AuditPurpose, type IdSource,
} from './audit';
export { CRITICAL_LETTERS, type CriticalLetter, type AttackTable } from './tables/attack-table';
export type { CriticalTable, CriticalEffects, CriticalTableSet, FumbleTable } from './tables/critical-table';
export type { BonusTable, BonusTableRow } from './tables/bonus-table';
export type { WeaponDefinition } from './tables/weapons';
export {
  attemptSpellListLearning, spellListLearningChance, spellPowerPointCost, castSpell, castSpellFromList, restorePowerPoints,
  type SpellListLearningInput, type SpellListLearningResult, type CasterState, type SpellCastRequest, type SpellCastResult,
  type CastRefusalReason, type RestResult,
} from './spells';
export {
  resolveManeuver, resolveStaticManeuver, resolveMovingManeuver, type ManeuverInput, type ManeuverResult, type ManeuverKind,
} from './maneuvers';
export {
  experienceForLevel, levelForExperience, calculateExperience, calculateExperienceBreakdown,
  type LevelStanding, type ExperienceEvent, type ExperienceCategory, type ExperienceBreakdown,
} from './experience';
export {
  MANEUVER_DIFFICULTIES, LEVEL_THRESHOLDS, TRAVEL_EP_PER_MILE, type ManeuverDifficulty, type TravelTerritory,
} from './rules';
export type { Spell, SpellList, SpellListCategory, SpellListSet, Realm } from './tables/spell-lists';
export type { Creature, CreatureAttack } from './tables/creatures';
export type { ExperienceAwards } from './tables/experience-awards';
export type { EngineResult, EngineResultKind, FumbleResult } from './results';
export { formatRange, type RollRange } from './tables/schema';
export type { CriticalTableRow } from './tables/critical-table';
export { parseCharacter, type Character, type CharacterSkill, type EquipmentItem } from './character';
export { jsonEqual, UnverifiedResultError, verifyEngineResult } from './verify-result';
