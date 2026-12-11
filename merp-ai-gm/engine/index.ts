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
export const ENGINE_MODULE = 'merp-engine' as const;

export { EngineError, type EngineErrorCode } from './errors';
export {
  cryptoRandomSource, createSeededRandomSource, createScriptedRandomSource, createD100Script, type RandomSource,
} from './random';
export { rollD100, rollD100WithModifier, type ModifiedRoll } from './dice';
export { buildGameData, DEFAULT_GAME_DATA, type GameData, type RawGameData } from './game-data';
export { lookupAttackTable, lookupCriticalTable, type AttackTableLookup, type CriticalResult } from './lookup';
export {
  resolveAttack, resolveAttackWithRolls,
  type AttackInput, type AttackResult, type CriticalRoll, type RollAuditEntry, type RollModifier,
} from './combat';
export { CRITICAL_LETTERS, type CriticalLetter, type AttackTable } from './tables/attack-table';
export type { CriticalTable, CriticalEffects, CriticalTableSet } from './tables/critical-table';
export type { WeaponDefinition } from './tables/weapons';
