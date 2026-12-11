import { GmControllerError } from './errors';

/** The GM's personality. Every trait is 0–1. */
export interface PersonalityVector {
  /** 0 bends rules ↔ 1 enforces every modifier. */
  readonly strictness: number;
  /** 0 rushes players ↔ 1 waits and rewards planning. */
  readonly patience: number;
  /** 0 dry ↔ 1 jokes and absurd outcomes. */
  readonly humor: number;
  /** 0 pulls punches ↔ 1 runs MERP as written. */
  readonly lethality: number;
  /** 0 scripted only ↔ 1 invents NPCs and locations. */
  readonly improvisation: number;
  /** 0 fudges secretly ↔ 1 transparent and auditable. */
  readonly fairness: number;
}

export const PERSONALITY_TRAITS = ['strictness', 'patience', 'humor', 'lethality', 'improvisation', 'fairness'] as const;
export type PersonalityTrait = (typeof PERSONALITY_TRAITS)[number];

/** Validate untrusted input (UI, saved campaign, API) into a PersonalityVector. */
export function parsePersonality(value: unknown): PersonalityVector {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new GmControllerError('INVALID_PERSONALITY', 'personality must be an object');
  }
  const obj = value as { readonly [key: string]: unknown };
  for (const key of Object.keys(obj)) {
    if (!(PERSONALITY_TRAITS as readonly string[]).includes(key)) {
      throw new GmControllerError('INVALID_PERSONALITY', `unknown trait "${key}" (traits: ${PERSONALITY_TRAITS.join(', ')})`);
    }
  }
  const read = (trait: PersonalityTrait): number => {
    const v = obj[trait];
    if (v === undefined) throw new GmControllerError('INVALID_PERSONALITY', `missing trait "${trait}"`);
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 1) {
      throw new GmControllerError('INVALID_PERSONALITY', `trait "${trait}" must be a number from 0 to 1, got ${String(v)}`);
    }
    return v;
  };
  return {
    strictness: read('strictness'),
    patience: read('patience'),
    humor: read('humor'),
    lethality: read('lethality'),
    improvisation: read('improvisation'),
    fairness: read('fairness'),
  };
}

export interface PersonalityPreset {
  readonly id: string;
  readonly name: string;
  readonly personality: PersonalityVector;
}

export const RULES_LAWYER: PersonalityPreset = Object.freeze({
  id: 'rules-lawyer',
  name: 'Hardnosed Rules-Lawyer',
  personality: Object.freeze({ strictness: 0.95, patience: 0.3, humor: 0.1, lethality: 0.9, improvisation: 0.2, fairness: 0.95 }),
});

export const PHYSICS_BENDER: PersonalityPreset = Object.freeze({
  id: 'physics-bender',
  name: 'Jovial Physics-Bender',
  personality: Object.freeze({ strictness: 0.2, patience: 0.8, humor: 0.9, lethality: 0.3, improvisation: 0.9, fairness: 0.5 }),
});

export const CHRONICLER: PersonalityPreset = Object.freeze({
  id: 'chronicler',
  name: 'Matter-of-Fact Chronicler',
  personality: Object.freeze({ strictness: 0.7, patience: 0.6, humor: 0.2, lethality: 0.6, improvisation: 0.4, fairness: 0.8 }),
});

export const PRESETS: readonly PersonalityPreset[] = Object.freeze([RULES_LAWYER, PHYSICS_BENDER, CHRONICLER]);
