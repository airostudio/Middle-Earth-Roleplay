/** Engine results for controller tests, produced by the real engine from SYNTHETIC fixture tables. */
import { attemptSpellListLearning, castSpell, resolveAttackWithRolls, resolveManeuver, type EngineResult, type FumbleResult } from '../engine';
import { fixtureGameData } from '../engine/test-fixtures';
import type { GameContext } from './controller';

export const data = fixtureGameData();

export const context: GameContext = {
  scene: 'A rain-soaked ford at dusk.',
  actor: 'Beren',
  target: 'an orc scout',
  recentEvents: ['the orc ambushed the party'],
  gameData: data,
};

/** 50 + 30 − 10 = 70 vs plate → "4": 4 hits, no critical. */
export const successfulAttack: EngineResult = {
  kind: 'attack',
  result: resolveAttackWithRolls({ weaponId: 'fx-sword', ob: 30, db: 10, armorType: 'plate', attackRoll: 50 }, data),
};

/** 70 vs no armor → "9A"; critical 50 − 20 = 30 → "Solid hit." (+3). */
export const criticalHit: EngineResult = {
  kind: 'attack',
  result: resolveAttackWithRolls({ weaponId: 'fx-sword', ob: 30, db: 10, armorType: 'none', attackRoll: 50, criticalRoll: 50 }, data),
};

/** 160 → "20E"; critical 100 + 20 = 120 → "Slain outright." (dies instantly). */
export const fatalCritical: EngineResult = {
  kind: 'attack',
  result: resolveAttackWithRolls({ weaponId: 'fx-sword', ob: 60, db: 0, armorType: 'none', attackRoll: 100, criticalRoll: 100 }, data),
};

/** 5 + 0 − 80 → "0": a miss. */
export const miss: EngineResult = {
  kind: 'attack',
  result: resolveAttackWithRolls({ weaponId: 'fx-sword', ob: 0, db: 80, armorType: 'none', attackRoll: 5 }, data),
};

/** Synthetic fumble (fumble lookup, ENG-06, is not implemented yet). */
export const fumbleResult: FumbleResult = {
  tableId: 'FX-FT', tableName: 'Fixture Fumble', attackRoll: 2, roll: 47, row: '41–60', description: 'Loses grip; weapon flies 10 feet.',
  extraHits: 0, bleedingPerRound: 0, stunRounds: 0, stunNoParryRounds: 0, mustParryRounds: 0, activityPenalty: 0, attackerBonus: 0,
  incapacitated: false, unconscious: false, deathInRounds: null,
};
export const fumble: EngineResult = { kind: 'fumble', result: fumbleResult };

export const failedManeuver: EngineResult = {
  kind: 'maneuver',
  result: resolveManeuver({ kind: 'moving', roll: 20, skillBonus: 15, difficulty: 'hard', failureConsequence: 'slips into the river' }),
};

export const spellCast: EngineResult = {
  kind: 'spell-cast',
  result: castSpell({ level: 5, currentPP: 6, knownListIds: ['fx-list'] }, { listId: 'fx-list', spellLevel: 3 }),
};

export const spellLearning: EngineResult = { kind: 'spell-learning', result: attemptSpellListLearning({ ranks: 2, roll: 40 }) };

export const ALL_RESULTS: readonly EngineResult[] = [successfulAttack, criticalHit, fatalCritical, miss, fumble, failedManeuver, spellCast, spellLearning];

export function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) deepFreeze((value as Record<string, unknown>)[key]);
  }
  return value;
}
