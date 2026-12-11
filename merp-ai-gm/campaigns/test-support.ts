import sqlite3InitModule, { type Sqlite3Static } from '@sqlite.org/sqlite-wasm';
import { attemptSpellListLearning, createSequentialIdSource, parseCharacter, resolveManeuver, type Character } from '../engine';
import { CHRONICLER, RULES_LAWYER } from '../gm-controller';
import type { CampaignPersistence } from './client';
import { handleRequest, type PersistenceRequest, type WorkerContext } from './protocol';
import type { CampaignSnapshot } from './snapshot';
import { openMemoryDatabase } from './sql';
import { CampaignStore } from './store';

let sqlite: Promise<Sqlite3Static> | undefined;

/** The same SQLite WebAssembly build the browser uses, loaded once per test file (Node build). */
export function loadSqlite(): Promise<Sqlite3Static> {
  sqlite ??= sqlite3InitModule();
  return sqlite;
}

export const testCharacter: Character = parseCharacter({
  schemaVersion: 1, id: 'pc-1', name: 'Beren', race: 'Dúnadan', profession: 'Ranger',
  stats: [{ id: 'ST', value: 90 }, { id: 'AG', value: 77 }],
  skills: [{ id: 'climb', name: 'Climb', ranks: 3 }],
  spellListsKnown: ['path-mastery'],
  experiencePoints: 12_500, hitsTaken: 7, maxHits: 52, currentPP: 1, maxPP: 2,
  equipment: [{ name: 'Rope (50 ft)', notes: 'Elven make' }],
});

/** A campaign with two actions (one under each GM), their narrations and a GM free roll. */
export function testSnapshot(overrides: Partial<CampaignSnapshot> = {}): CampaignSnapshot {
  const ids = createSequentialIdSource('roll');
  return {
    id: 'camp-1', name: 'The Long Road', createdAt: '2026-12-11T09:00:00.000Z', updatedAt: '2026-12-11T09:10:00.000Z',
    personality: { ...CHRONICLER.personality },
    characters: [testCharacter],
    scene: { location: 'The Misty Mountains', npcs: 'Gandalf, a goblin' },
    combatLog: [
      {
        id: 'action-1', at: '2026-12-11T09:05:07.000Z', actor: 'Beren', characterId: 'pc-1', action: 'Moving maneuver (hard)',
        location: 'A ledge', personality: { ...RULES_LAWYER.personality },
        engineResult: { kind: 'maneuver', result: resolveManeuver({ kind: 'moving', roll: 66, skillBonus: 25, difficulty: 'hard', failureConsequence: 'falls' }, { ids }) },
      },
      {
        id: 'action-2', at: '2026-12-11T09:06:00.000Z', actor: 'Beren', characterId: 'pc-1', action: 'Spell list learning',
        location: 'A ledge', personality: { ...CHRONICLER.personality },
        engineResult: { kind: 'spell-learning', result: attemptSpellListLearning({ ranks: 2, roll: 7 }, { ids }) },
      },
    ],
    narrations: [
      { id: 'action-1', state: 'done', narration: { narrativeText: 'Beren slips on the ice.', npcDialogue: 'Hold fast!', source: 'llm' } },
      { id: 'action-2', state: 'failed', error: 'Narration request failed: HTTP 503' },
    ],
    freeRolls: [{ id: 'die-1', at: '2026-12-11T09:07:00.000Z', roll: 42, modifier: 10, total: 52 }],
    ...overrides,
  };
}

/**
 * A CampaignPersistence that calls the worker's request handler directly on an in-memory database.
 * Replies are structured-cloned, as postMessage would. One `ctx` = one browser's storage; mount the app
 * again on the same ctx to simulate a page reload.
 */
export async function createTestPersistence(ctx?: WorkerContext): Promise<{ ctx: WorkerContext; persistence: CampaignPersistence }> {
  const sqlite3 = await loadSqlite();
  const context = ctx ?? { sqlite3, store: new CampaignStore(openMemoryDatabase(sqlite3)), storage: { kind: 'opfs' as const, warning: null } };
  const send = <T>(request: PersistenceRequest): Promise<T> => {
    try {
      return Promise.resolve(structuredClone(handleRequest(context, structuredClone(request))) as T);
    } catch (error: unknown) {
      return Promise.reject(error instanceof Error ? error : new Error(String(error)));
    }
  };
  const persistence: CampaignPersistence = {
    info: () => send({ type: 'info' }),
    list: () => send({ type: 'list' }),
    load: (id) => send({ type: 'load', id }),
    save: (snapshot) => send({ type: 'save', snapshot }),
    diceAudit: (campaignId) => send({ type: 'dice-audit', campaignId }),
    importJson: (text) => send({ type: 'import-json', text }),
    exportSqlite: (id) => send({ type: 'export-sqlite', id }),
    importSqlite: (bytes) => send({ type: 'import-sqlite', bytes }),
  };
  return { ctx: context, persistence };
}
