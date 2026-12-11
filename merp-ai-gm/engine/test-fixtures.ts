/**
 * SYNTHETIC test data. These numbers are made up to exercise the engine's logic;
 * they are NOT MERP table values and must never be copied into /data.
 */
import { buildGameData, type GameData, type RawGameData } from './game-data';

const source = { book: 'Synthetic test fixture', table: 'FX', page: null };

export function fixtureRaw(): {
  attackTables: { schemaVersion: number; tables: Record<string, unknown>[] };
  criticalTables: { schemaVersion: number; severityModifiers: Record<string, number>; tables: Record<string, unknown>[] };
  weapons: { schemaVersion: number; weapons: Record<string, unknown>[] };
  spellLists: { schemaVersion: number; categories: Record<string, unknown>[]; lists: Record<string, unknown>[] };
  creatures: { schemaVersion: number; creatures: Record<string, unknown>[] };
  experience: Record<string, unknown>;
  fumbleTables: { schemaVersion: number; tables: Record<string, unknown>[] };
  bonusTables: { schemaVersion: number; tables: Record<string, unknown>[] };
} {
  return {
    attackTables: {
      schemaVersion: 1,
      tables: [
        {
          id: 'FX-AT', name: 'Fixture Attack', armorTypes: ['plate', 'none'], verified: true, complete: true, source, todo: null,
          rows: [
            { min: null, max: 20, results: { plate: '0', none: '0' } },
            { min: 21, max: 60, results: { plate: '2', none: '5' } },
            { min: 61, max: 100, results: { plate: '4', none: '9A' } },
            { min: 101, max: 149, results: { plate: '7B', none: '12C' } },
            { min: 150, max: null, results: { plate: '10E', none: '20E' } },
          ],
        },
        {
          id: 'FX-GAP', name: 'Fixture Partial', armorTypes: ['plate'], verified: false, complete: false, source, todo: 'rows 41–80 missing',
          rows: [
            { min: 1, max: 40, results: { plate: '1' } },
            { min: 81, max: 100, results: { plate: '3' } },
          ],
        },
      ],
    },
    criticalTables: {
      schemaVersion: 1,
      severityModifiers: { A: -20, B: -10, C: 0, D: 10, E: 20 },
      tables: [
        {
          id: 'FX-CT', name: 'Fixture Critical', verified: true, complete: true, source, todo: null,
          rows: [
            { min: null, max: 0, description: 'Glancing blow.', effects: {} },
            { min: 1, max: 50, description: 'Solid hit.', effects: { extraHits: 3 } },
            {
              min: 51, max: 100, description: 'Deep wound.',
              effects: { extraHits: 6, bleedingPerRound: 2, stunRounds: 1, stunNoParryRounds: 1, mustParryRounds: 2, activityPenalty: -10, attackerBonus: 10 },
            },
            { min: 101, max: 110, description: 'Knocked out.', effects: { extraHits: 9, unconscious: true, incapacitated: true } },
            { min: 111, max: null, description: 'Slain outright.', effects: { extraHits: 15, deathInRounds: 0 } },
          ],
        },
      ],
    },
    weapons: {
      schemaVersion: 1,
      weapons: [
        { id: 'fx-sword', name: 'Fixture Sword', attackTableId: 'FX-AT', criticalTableId: 'FX-CT', fumbleMax: null, fumbleTableId: null, verified: true, source },
        { id: 'fx-axe', name: 'Fixture Axe', attackTableId: 'FX-AT', criticalTableId: 'FX-CT', fumbleMax: 3, fumbleTableId: 'FX-FT', verified: true, source },
      ],
    },
    spellLists: {
      schemaVersion: 1,
      categories: [{ id: 'fx-open', name: 'Fixture Open', realm: 'Essence', todo: null }],
      lists: [
        {
          id: 'fx-list', name: 'Fixture List', categoryId: 'fx-open', verified: true, source, todo: null,
          spells: [
            { id: 'fx-spark', name: 'Spark', level: 1 },
            { id: 'fx-glow', name: 'Glow', level: 3 },
            { id: 'fx-blaze', name: 'Blaze', level: 10 },
          ],
        },
        { id: 'fx-empty', name: 'Fixture Empty List', categoryId: 'fx-open', verified: false, source, todo: 'spells not transcribed', spells: [] },
      ],
    },
    creatures: {
      schemaVersion: 1,
      creatures: [
        {
          id: 'fx-beast', name: 'Fixture Beast', level: 3, hits: 45, armorType: 'none', db: 20,
          attacks: [{ name: 'claw', ob: 40, attackTableId: 'FX-AT', notes: null }, { name: 'howl', ob: 0, attackTableId: null, notes: 'frightens' }],
          notes: null, verified: true, source,
        },
      ],
    },
    experience: {
      schemaVersion: 1,
      verified: true,
      source,
      todo: null,
      criticalPoints: { A: 1, B: 2, C: 3, D: 4, E: 5 },
      killPoints: [{ min: null, max: 2, points: 50 }, { min: 3, max: null, points: 150 }],
      maneuverPoints: { routine: 1, easy: 2, light: 3, medium: 4, hard: 5, 'very-hard': 6, 'extremely-hard': 7 },
      spellPoints: [{ min: null, max: 5, points: 10 }, { min: 6, max: null, points: 25 }],
    },
    fumbleTables: {
      schemaVersion: 1,
      tables: [
        {
          id: 'FX-FT', name: 'Fixture Fumble', verified: true, complete: true, source, todo: null,
          rows: [
            { min: null, max: 40, description: 'Stumbles.', effects: {} },
            { min: 41, max: 90, description: 'Drops weapon.', effects: { mustParryRounds: 1 } },
            { min: 91, max: null, description: 'Strikes own foot.', effects: { extraHits: 4, stunRounds: 1 } },
          ],
        },
      ],
    },
    bonusTables: {
      schemaVersion: 1,
      tables: [
        {
          id: 'BT-1', name: 'Fixture Stat Bonuses', verified: true, complete: true, source, todo: null,
          rows: [
            { min: null, max: 10, bonus: -10 },
            { min: 11, max: 89, bonus: 0 },
            { min: 90, max: 99, bonus: 5 },
            { min: 100, max: null, bonus: 15 },
          ],
        },
      ],
    },
  };
}

export function fixtureGameData(): GameData {
  return buildGameData(fixtureRaw() satisfies RawGameData);
}
