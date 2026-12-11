import type { IdSource } from './audit';
import { resolveAttackWithRolls } from './combat';
import { DEFAULT_GAME_DATA, type GameData } from './game-data';
import { lookupFumbleTable } from './lookup';
import { resolveManeuver, type ManeuverKind } from './maneuvers';
import type { EngineResult } from './results';
import type { ManeuverDifficulty } from './rules';
import { attemptSpellListLearning, castSpell, type CastRefusalReason, type CasterState } from './spells';

/**
 * Replay check for engine results that arrive from outside the engine (an /api/narrate body, an imported
 * campaign file). Pure: it re-runs the engine's own functions on the result's rolls and inputs.
 * (Moved here from api/_lib in Session 8b so the browser save loader can use it too; logic unchanged.)
 */

/** The client sent an engine result the engine would not have produced. */
export class UnverifiedResultError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UnverifiedResultError';
  }
}

type Obj = { readonly [key: string]: unknown };

function fail(message: string): never {
  throw new UnverifiedResultError(message);
}

function obj(value: unknown, path: string): Obj {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) fail(`${path}: expected an object`);
  return value as Obj;
}

function num(o: Obj, key: string, path: string): number {
  const v = o[key];
  if (typeof v !== 'number' || !Number.isInteger(v)) fail(`${path}.${key}: expected an integer`);
  return v;
}

const ID = /^[A-Za-z0-9_-]{1,64}$/;

function str(o: Obj, key: string, path: string, pattern: RegExp = ID): string {
  const v = o[key];
  if (typeof v !== 'string' || !pattern.test(v)) fail(`${path}.${key}: invalid value`);
  return v;
}

/** Replays the client's audit IDs so the recomputed result can be compared field for field. */
function replayIds(result: Obj, path: string): IdSource {
  const audit = result['audit'];
  if (!Array.isArray(audit)) fail(`${path}.audit: expected an array`);
  const ids = (audit as readonly unknown[]).map((a, i) => str(obj(a, `${path}.audit[${i}]`), 'id', `${path}.audit[${i}]`));
  let next = 0;
  return { nextId: () => ids[next++] ?? 'missing' };
}

/** Structural equality of plain JSON values; object key order is ignored. */
export function jsonEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => jsonEqual(x, b[i]));
  }
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => Object.hasOwn(b, k) && jsonEqual((a as Obj)[k], (b as Obj)[k]));
}

function engineCall<T>(path: string, run: () => T): T {
  try {
    return run();
  } catch (error: unknown) {
    return fail(`${path}: the engine rejects these inputs (${error instanceof Error ? error.message : String(error)})`);
  }
}

function mustMatch<T>(recomputed: T, claimed: unknown, path: string): T {
  if (!jsonEqual(JSON.parse(JSON.stringify(recomputed)), claimed)) fail(`${path}: does not match what the engine produces for these rolls`);
  return recomputed;
}

const REFUSALS: readonly CastRefusalReason[] = ['LIST_NOT_KNOWN', 'SPELL_LEVEL_TOO_HIGH', 'INSUFFICIENT_PP'];
const LABEL = /^[^\n\r]{1,60}$/;
const CONSEQUENCE = /^[^\n\r]{1,200}$/;

/**
 * Re-derive a client-supplied engine result from its own rolls and inputs, and accept it only if the
 * engine produces exactly the same result. The returned value is the server's recomputation, so every
 * string that reaches the prompt comes from the engine and /data (plus short, capped maneuver labels).
 */
export function verifyEngineResult(value: unknown, data: GameData = DEFAULT_GAME_DATA): EngineResult {
  const top = obj(value, 'engineResult');
  for (const key of Object.keys(top)) if (key !== 'kind' && key !== 'result') fail(`engineResult: unknown field "${key}"`);
  const path = 'engineResult.result';
  const r = obj(top['result'], path);
  switch (top['kind']) {
    case 'attack': {
      const critical = r['criticalRoll'] === null ? undefined : num(obj(r['criticalRoll'], `${path}.criticalRoll`), 'roll', `${path}.criticalRoll`);
      const fumble = r['fumble'] === null ? undefined : num(obj(r['fumble'], `${path}.fumble`), 'roll', `${path}.fumble`);
      const input = {
        weaponId: str(r, 'weaponId', path), armorType: str(r, 'armorType', path),
        ob: num(r, 'ob', path), db: num(r, 'db', path), attackRoll: num(r, 'roll', path),
        ...(critical === undefined ? {} : { criticalRoll: critical }),
        ...(fumble === undefined ? {} : { fumbleRoll: fumble }),
      };
      const ids = replayIds(r, path);
      return { kind: 'attack', result: mustMatch(engineCall(path, () => resolveAttackWithRolls(input, data, { ids })), r, path) };
    }
    case 'fumble': {
      const attackRoll = num(r, 'attackRoll', path);
      if (attackRoll < 1 || attackRoll > 100) fail(`${path}.attackRoll: must be 1–100`);
      const lookup = engineCall(path, () => lookupFumbleTable(str(r, 'tableId', path), num(r, 'roll', path), data));
      return { kind: 'fumble', result: mustMatch({ ...lookup, attackRoll }, r, path) };
    }
    case 'maneuver': {
      const kind: ManeuverKind = r['kind'] === 'static' || r['kind'] === 'moving' ? r['kind'] : fail(`${path}.kind: must be static or moving`);
      const modifiers = r['modifiers'];
      if (!Array.isArray(modifiers) || modifiers.length < 2 || modifiers.length > 8) fail(`${path}.modifiers: expected 2–8 entries`);
      const otherModifiers = (modifiers as readonly unknown[]).slice(2).map((m, i) => {
        const mo = obj(m, `${path}.modifiers[${i + 2}]`);
        return { label: str(mo, 'label', `${path}.modifiers[${i + 2}]`, LABEL), value: num(mo, 'value', `${path}.modifiers[${i + 2}]`) };
      });
      const consequence = r['consequence'];
      if (consequence !== null && (typeof consequence !== 'string' || !CONSEQUENCE.test(consequence))) fail(`${path}.consequence: invalid value`);
      const input = {
        kind, roll: num(r, 'roll', path), skillBonus: num(r, 'skillBonus', path),
        difficulty: str(r, 'difficulty', path) as ManeuverDifficulty, otherModifiers,
        ...(consequence === null ? {} : { failureConsequence: consequence }),
      };
      const ids = replayIds(r, path);
      return { kind: 'maneuver', result: mustMatch(engineCall(path, () => resolveManeuver(input, { ids })), r, path) };
    }
    case 'spell-cast': {
      const listId = str(r, 'listId', path);
      const spellLevel = num(r, 'spellLevel', path);
      const ppBefore = num(r, 'ppBefore', path);
      const refusal = r['refusal'];
      if (refusal !== null && !REFUSALS.includes(refusal as CastRefusalReason)) fail(`${path}.refusal: invalid value`);
      // The smallest caster state that produces this refusal (or a successful cast).
      const caster: CasterState = {
        level: refusal === 'SPELL_LEVEL_TOO_HIGH' ? Math.max(0, spellLevel - 1) : Math.max(0, spellLevel),
        currentPP: ppBefore,
        knownListIds: refusal === 'LIST_NOT_KNOWN' ? [] : [listId],
      };
      const { spellId, spellName, ...claimed } = r;
      if (spellId !== undefined) str(r, 'spellId', path);
      if (spellName !== undefined) str(r, 'spellName', path, LABEL);
      return { kind: 'spell-cast', result: mustMatch(engineCall(path, () => castSpell(caster, { listId, spellLevel })), claimed, path) };
    }
    case 'spell-learning': {
      const ids = replayIds(r, path);
      const input = { ranks: num(r, 'ranks', path), roll: num(r, 'roll', path) };
      return { kind: 'spell-learning', result: mustMatch(engineCall(path, () => attemptSpellListLearning(input, { ids })), r, path) };
    }
    default:
      return fail('engineResult.kind: unknown result kind');
  }
}
