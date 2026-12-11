import { createAuditEntry, cryptoIdSource, type IdSource, type RollAuditEntry } from './audit';
import { assertD100, assertInteger, assertNonNegativeInteger, EngineError } from './errors';
import { DEFAULT_GAME_DATA, type GameData } from './game-data';
import { FULL_PP_RECOVERY_REST_HOURS, PP_COST_PER_SPELL_LEVEL, SPELL_LEARNING_PERCENT_PER_RANK } from './rules';

// ---------- Spell list learning (ENG-08) ----------

export interface SpellListLearningInput {
  /** Ranks currently developed toward this spell list (≥ 0). */
  readonly ranks: number;
  /** Unmodified d100 roll, 1–100. */
  readonly roll: number;
}

export interface SpellListLearningResult {
  readonly ranks: number;
  /** % chance: ranks × 20, capped at 100 (rank 5+ always learns). */
  readonly chance: number;
  readonly roll: number;
  readonly learned: boolean;
  /** Ranks after the attempt: 0 once the list is learned, otherwise unchanged. */
  readonly ranksAfter: number;
  readonly audit: readonly RollAuditEntry[];
}

export function spellListLearningChance(ranks: number): number {
  assertNonNegativeInteger(ranks, 'ranks');
  return Math.min(100, ranks * SPELL_LEARNING_PERCENT_PER_RANK);
}

/** Roll ≤ ranks × 20 learns the list; learning resets the ranks to 0. */
export function attemptSpellListLearning(input: SpellListLearningInput, options: { readonly ids?: IdSource } = {}): SpellListLearningResult {
  const chance = spellListLearningChance(input.ranks);
  assertD100(input.roll, 'roll');
  const learned = input.roll <= chance;
  const audit = Object.freeze([createAuditEntry(options.ids ?? cryptoIdSource, {
    purpose: 'spell-learning', roll: input.roll, modifiers: [], table: null, row: null,
    result: `${learned ? 'learned' : 'not learned'} (roll ≤ ${chance}% needed; ${input.ranks} ranks)`,
  })]);
  return { ranks: input.ranks, chance, roll: input.roll, learned, ranksAfter: learned ? 0 : input.ranks, audit };
}

// ---------- Power points and casting (ENG-09, partial) ----------

export function spellPowerPointCost(spellLevel: number): number {
  assertInteger(spellLevel, 'spellLevel');
  if (spellLevel < 1) throw new EngineError('INVALID_INPUT', `spellLevel must be ≥ 1, got ${spellLevel}`);
  return spellLevel * PP_COST_PER_SPELL_LEVEL;
}

export interface CasterState {
  readonly level: number;
  readonly currentPP: number;
  readonly knownListIds: readonly string[];
}

export interface SpellCastRequest {
  readonly listId: string;
  readonly spellLevel: number;
}

export type CastRefusalReason = 'LIST_NOT_KNOWN' | 'SPELL_LEVEL_TOO_HIGH' | 'INSUFFICIENT_PP';

export interface SpellCastResult {
  readonly listId: string;
  readonly spellLevel: number;
  readonly ppCost: number;
  readonly ppBefore: number;
  /** ppBefore − ppCost when cast; ppBefore when refused. */
  readonly ppAfter: number;
  readonly cast: boolean;
  /** Why the cast was refused; null when it was cast. */
  readonly refusal: CastRefusalReason | null;
}

/**
 * Check and pay for a cast: the list must be known, the spell level must not exceed the
 * caster's level, and the caster must have enough PP. A refusal is a normal result, not an error.
 * Spell failure and resistance rolls are not applied yet (ENG-09).
 */
export function castSpell(caster: CasterState, request: SpellCastRequest): SpellCastResult {
  assertNonNegativeInteger(caster.level, 'caster.level');
  assertNonNegativeInteger(caster.currentPP, 'caster.currentPP');
  const ppCost = spellPowerPointCost(request.spellLevel);
  const refused = (refusal: CastRefusalReason): SpellCastResult => ({
    listId: request.listId, spellLevel: request.spellLevel, ppCost, ppBefore: caster.currentPP, ppAfter: caster.currentPP, cast: false, refusal,
  });
  if (!caster.knownListIds.includes(request.listId)) return refused('LIST_NOT_KNOWN');
  if (request.spellLevel > caster.level) return refused('SPELL_LEVEL_TOO_HIGH');
  if (ppCost > caster.currentPP) return refused('INSUFFICIENT_PP');
  return {
    listId: request.listId, spellLevel: request.spellLevel, ppCost, ppBefore: caster.currentPP, ppAfter: caster.currentPP - ppCost, cast: true, refusal: null,
  };
}

/** Cast a spell by list and spell ID, taking its level from /data/spell-lists.json. */
export function castSpellFromList(
  caster: CasterState,
  listId: string,
  spellId: string,
  data: GameData = DEFAULT_GAME_DATA,
): SpellCastResult & { readonly spellId: string; readonly spellName: string } {
  const list = data.spellLists.lists.get(listId);
  if (list === undefined) {
    throw new EngineError('UNKNOWN_SPELL_LIST', `unknown spell list "${listId}" (known: ${[...data.spellLists.lists.keys()].join(', ') || 'none'})`);
  }
  const spell = list.spells.find((s) => s.id === spellId);
  if (spell === undefined) {
    const detail = list.todo === null ? '' : ` (list incomplete: ${list.todo})`;
    throw new EngineError('UNKNOWN_SPELL', `spell list "${listId}" has no spell "${spellId}"${detail}`);
  }
  return { ...castSpell(caster, { listId, spellLevel: spell.level }), spellId: spell.id, spellName: spell.name };
}

export interface RestResult {
  readonly hoursRested: number;
  readonly ppBefore: number;
  readonly ppAfter: number;
  readonly restored: boolean;
}

/** 8+ hours of rest restores PP to maximum; shorter rest restores nothing. */
export function restorePowerPoints(currentPP: number, maxPP: number, hoursRested: number): RestResult {
  assertNonNegativeInteger(currentPP, 'currentPP');
  assertNonNegativeInteger(maxPP, 'maxPP');
  if (!Number.isFinite(hoursRested) || hoursRested < 0) {
    throw new EngineError('INVALID_INPUT', `hoursRested must be a finite number ≥ 0, got ${String(hoursRested)}`);
  }
  if (currentPP > maxPP) throw new EngineError('INVALID_INPUT', `currentPP (${currentPP}) exceeds maxPP (${maxPP})`);
  const restored = hoursRested >= FULL_PP_RECOVERY_REST_HOURS;
  return { hoursRested, ppBefore: currentPP, ppAfter: restored ? maxPP : currentPP, restored };
}
