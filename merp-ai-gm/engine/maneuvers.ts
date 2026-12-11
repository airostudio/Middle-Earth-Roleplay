import { createAuditEntry, cryptoIdSource, type IdSource, type RollAuditEntry } from './audit';
import { rollD100 } from './dice';
import { assertD100, assertInteger, EngineError } from './errors';
import { cryptoRandomSource, type RandomSource } from './random';
import { isManeuverDifficulty, MANEUVER_DIFFICULTIES, MANEUVER_SUCCESS_ABOVE, type ManeuverDifficulty } from './rules';

export type ManeuverKind = 'static' | 'moving';

export interface ManeuverInput {
  readonly kind: ManeuverKind;
  /** Unmodified d100 roll, 1–100. */
  readonly roll: number;
  readonly skillBonus: number;
  readonly difficulty: ManeuverDifficulty;
  /** Any other situational modifiers (integers), each labelled for the audit trail. */
  readonly otherModifiers?: readonly { readonly label: string; readonly value: number }[];
  /** Moving maneuvers only: what happens on failure (e.g. "falls", "makes noise"), set by the scenario. */
  readonly failureConsequence?: string;
}

export interface ManeuverResult {
  readonly kind: ManeuverKind;
  readonly roll: number;
  readonly skillBonus: number;
  readonly difficulty: ManeuverDifficulty;
  readonly difficultyModifier: number;
  readonly modifiers: readonly { readonly label: string; readonly value: number }[];
  /** roll + skill bonus + difficulty modifier + other modifiers. */
  readonly total: number;
  /** total > 100. */
  readonly success: boolean;
  /** total − 100: positive by how much it succeeded, zero or negative by how much it failed. */
  readonly margin: number;
  /** The failure consequence for a failed moving maneuver; otherwise null. */
  readonly consequence: string | null;
  readonly audit: readonly RollAuditEntry[];
}

/** Pure maneuver resolution: d100 + skill bonus + difficulty (+ other modifiers) vs. the success threshold. */
export function resolveManeuver(input: ManeuverInput, options: { readonly ids?: IdSource } = {}): ManeuverResult {
  assertD100(input.roll, 'roll');
  assertInteger(input.skillBonus, 'skillBonus');
  if (!isManeuverDifficulty(input.difficulty)) {
    throw new EngineError('UNKNOWN_DIFFICULTY', `unknown difficulty "${String(input.difficulty)}" (known: ${Object.keys(MANEUVER_DIFFICULTIES).join(', ')})`);
  }
  if (input.kind === 'static' && input.failureConsequence !== undefined) {
    throw new EngineError('INVALID_INPUT', 'failureConsequence applies to moving maneuvers only');
  }
  const difficultyModifier = MANEUVER_DIFFICULTIES[input.difficulty].modifier;
  const extra = input.otherModifiers ?? [];
  extra.forEach((m, i) => assertInteger(m.value, `otherModifiers[${i}].value`));
  const modifiers = [
    { label: 'skill bonus', value: input.skillBonus },
    { label: MANEUVER_DIFFICULTIES[input.difficulty].name, value: difficultyModifier },
    ...extra,
  ];
  const total = input.roll + modifiers.reduce((sum, m) => sum + m.value, 0);
  const success = total > MANEUVER_SUCCESS_ABOVE;
  const consequence = !success && input.kind === 'moving' ? input.failureConsequence ?? null : null;
  const audit = Object.freeze([createAuditEntry(options.ids ?? cryptoIdSource, {
    purpose: 'maneuver', roll: input.roll, modifiers, table: null, row: null,
    result: `${success ? 'success' : 'failure'} (total ${total} vs > ${MANEUVER_SUCCESS_ABOVE})${consequence === null ? '' : `; ${consequence}`}`,
  })]);
  return {
    kind: input.kind,
    roll: input.roll,
    skillBonus: input.skillBonus,
    difficulty: input.difficulty,
    difficultyModifier,
    modifiers,
    total,
    success,
    margin: total - MANEUVER_SUCCESS_ABOVE,
    consequence,
    audit,
  };
}

type ManeuverOptions = Omit<ManeuverInput, 'kind' | 'roll' | 'skillBonus' | 'difficulty'> & { readonly random?: RandomSource; readonly ids?: IdSource };

/** Roll and resolve a static maneuver. */
export function resolveStaticManeuver(skillBonus: number, difficulty: ManeuverDifficulty, options: Omit<ManeuverOptions, 'failureConsequence'> = {}): ManeuverResult {
  const { random = cryptoRandomSource, ids, ...rest } = options;
  return resolveManeuver({ kind: 'static', roll: rollD100(random), skillBonus, difficulty, ...rest }, ids === undefined ? {} : { ids });
}

/** Roll and resolve a moving maneuver. */
export function resolveMovingManeuver(skillBonus: number, difficulty: ManeuverDifficulty, options: ManeuverOptions = {}): ManeuverResult {
  const { random = cryptoRandomSource, ids, ...rest } = options;
  return resolveManeuver({ kind: 'moving', roll: rollD100(random), skillBonus, difficulty, ...rest }, ids === undefined ? {} : { ids });
}
