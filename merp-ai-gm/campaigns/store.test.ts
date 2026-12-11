import { beforeAll, describe, expect, it } from 'vitest';
import type { Sqlite3Static } from '@sqlite.org/sqlite-wasm';
import { LATEST_SCHEMA_VERSION, migrate, MigrationError, MIGRATIONS, schemaVersion, type Migration } from './migrations';
import { handleRequest, type PersistenceRequest, type WorkerContext } from './protocol';
import { exportCampaignJson, importCampaignJson, playerAuditView, SnapshotError, type CampaignSnapshot, type CampaignSummary, type DiceAuditRow } from './snapshot';
import { openDatabaseFromBytes, openMemoryDatabase } from './sql';
import { CampaignStore } from './store';
import { loadSqlite, testCharacter, testSnapshot } from './test-support';

let sqlite3: Sqlite3Static;
beforeAll(async () => {
  sqlite3 = await loadSqlite();
});

const deepFreeze = <T>(value: T): T => {
  if (typeof value === 'object' && value !== null) {
    for (const v of Object.values(value)) deepFreeze(v);
    Object.freeze(value);
  }
  return value;
};

/** JSON-level equality: what a reload would see. */
const plain = (value: unknown): unknown => JSON.parse(JSON.stringify(value));

describe('campaign store round trip (PLAT-02)', () => {
  it('saves and loads characters, GM settings, scene, logs and free rolls with identical state', () => {
    const store = new CampaignStore(openMemoryDatabase(sqlite3));
    const snapshot = deepFreeze(testSnapshot());
    store.save(snapshot);
    expect(plain(store.load('camp-1'))).toEqual(plain(snapshot));
  });

  it('survives closing and reopening the database file (a page reload)', () => {
    const first = openMemoryDatabase(sqlite3);
    new CampaignStore(first).save(testSnapshot());
    const bytes = first.exportBytes();
    first.close();
    const reopened = new CampaignStore(openDatabaseFromBytes(sqlite3, bytes));
    expect(plain(reopened.load('camp-1'))).toEqual(plain(testSnapshot()));
  });

  it('stores the brief\'s columns: hp_current is derived, level cached from the engine, gm_preset from the personality', () => {
    const store = new CampaignStore(openMemoryDatabase(sqlite3));
    store.save(testSnapshot());
    const [c] = store.db.select('SELECT name, hp_current, pp_current, ep_total, level FROM characters');
    expect(c).toEqual({ name: 'Beren', hp_current: 45, pp_current: 1, ep_total: 12_500, level: 1 });
    expect(store.db.select('SELECT gm_preset FROM campaigns')).toEqual([{ gm_preset: 'chronicler' }]);
    expect(store.db.select('SELECT npc_states_json FROM game_state')).toEqual([{ npc_states_json: '[]' }]);
  });

  it('overwrites on re-save and lists several campaigns, most recently played first', () => {
    const store = new CampaignStore(openMemoryDatabase(sqlite3));
    store.save(testSnapshot());
    store.save(testSnapshot({ id: 'camp-2', name: 'Second', updatedAt: '2026-12-11T10:00:00.000Z' }));
    store.save(testSnapshot({ characters: [{ ...testCharacter, hitsTaken: 20 }] }));
    expect(store.load('camp-1').characters[0]?.hitsTaken).toBe(20);
    expect(store.list().map((c: CampaignSummary) => [c.id, c.characterNames])).toEqual([['camp-2', ['Beren']], ['camp-1', ['Beren']]]);
    store.delete('camp-2');
    expect(store.list().map((c) => c.id)).toEqual(['camp-1']);
    expect(store.db.select("SELECT COUNT(*) AS n FROM dice_audit WHERE campaign_id = 'camp-2'")).toEqual([{ n: 0 }]);
  });

  it('refuses to save an invalid campaign and leaves the previous save intact', () => {
    const store = new CampaignStore(openMemoryDatabase(sqlite3));
    store.save(testSnapshot());
    expect(() => store.save(testSnapshot({ characters: [{ ...testCharacter, name: '' }] }))).toThrow(/name: must not be empty/);
    expect(store.load('camp-1').characters[0]?.name).toBe('Beren');
  });

  it('rejects an engine result that the engine would not have produced', () => {
    const store = new CampaignStore(openMemoryDatabase(sqlite3));
    const s = testSnapshot();
    const first = s.combatLog[0];
    if (first?.engineResult.kind !== 'maneuver') throw new Error('fixture');
    const forged = { ...first, engineResult: { kind: 'maneuver' as const, result: { ...first.engineResult.result, success: true } } };
    expect(() => store.save({ ...s, combatLog: [forged] })).toThrow(/does not match what the engine produces/);
  });
});

describe('dice audit log', () => {
  it('records every engine roll and free roll, with the visibility in force when it was rolled', () => {
    const store = new CampaignStore(openMemoryDatabase(sqlite3));
    store.save(testSnapshot());
    const rows = store.diceAudit('camp-1');
    expect(rows.map((r: DiceAuditRow) => [r.id, r.actor, r.purpose, r.roll, r.modifier, r.total, r.playerVisible, r.logEntryId])).toEqual([
      ['roll-1', 'Beren', 'maneuver', 66, 15, 81, true, 'action-1'], // Rules Lawyer: fairness 1.0
      ['roll-2', 'Beren', 'spell-learning', 7, 0, 7, false, 'action-2'], // Chronicler: fairness 0.8
      ['die-1', 'GM', 'free-roll', 42, 10, 52, false, null],
    ]);
    expect(rows[0]?.tableUsed).toBeNull();
    expect(rows[0]?.resultSummary).toMatch(/^failure \(total 81/);
  });

  it('is append-only: a later save keeps existing rows as they were written', () => {
    const store = new CampaignStore(openMemoryDatabase(sqlite3));
    store.save(testSnapshot());
    store.save(testSnapshot({ freeRolls: [...testSnapshot().freeRolls, { id: 'die-2', at: '2026-12-11T09:08:00.000Z', roll: 3, modifier: 0, total: 3 }] }));
    expect(store.diceAudit('camp-1').map((r) => r.id)).toEqual(['roll-1', 'roll-2', 'die-1', 'die-2']);
  });

  it('player view: own rolls always listed, numbers only when fairness was above 0.8; others only when visible', () => {
    const store = new CampaignStore(openMemoryDatabase(sqlite3));
    store.save(testSnapshot());
    const view = playerAuditView(store.diceAudit('camp-1'), ['pc-1']);
    expect(view.map((v) => [v.row.id, v.numbers])).toEqual([['roll-1', true], ['roll-2', false]]);
    expect(view[1]?.row).toEqual({ id: 'roll-2', timestamp: '2026-12-11T09:06:00.000Z', actor: 'Beren', purpose: 'spell-learning' });
    expect(playerAuditView(store.diceAudit('camp-1'), [])).toHaveLength(1);
  });
});

describe('schema migrations (PLAT-03)', () => {
  const v2: Migration = { version: 2, description: 'test: campaign notes', sql: "ALTER TABLE campaigns ADD COLUMN notes TEXT NOT NULL DEFAULT ''" };

  it('creates a new database at the latest version', () => {
    const db = openMemoryDatabase(sqlite3);
    expect(migrate(db)).toEqual(MIGRATIONS.map((m) => m.version));
    expect(schemaVersion(db)).toBe(LATEST_SCHEMA_VERSION);
    expect(migrate(db)).toEqual([]);
  });

  it('upgrades an older campaign database without losing data', () => {
    const db = openMemoryDatabase(sqlite3);
    const store = new CampaignStore(db);
    store.save(testSnapshot());
    expect(migrate(db, [...MIGRATIONS, v2])).toEqual([2]);
    expect(schemaVersion(db)).toBe(2);
    expect(plain(new CampaignStore(db, [...MIGRATIONS, v2]).load('camp-1'))).toEqual(plain(testSnapshot()));
    expect(db.select('SELECT notes FROM campaigns')).toEqual([{ notes: '' }]);
  });

  it('rolls a failed migration back completely', () => {
    const db = openMemoryDatabase(sqlite3);
    new CampaignStore(db).save(testSnapshot());
    const broken: Migration = { version: 2, description: 'broken', sql: "ALTER TABLE campaigns ADD COLUMN notes TEXT; INSERT INTO nowhere VALUES (1)" };
    expect(() => migrate(db, [...MIGRATIONS, broken])).toThrow(MigrationError);
    expect(schemaVersion(db)).toBe(1);
    expect(db.select("SELECT name FROM pragma_table_info('campaigns') WHERE name = 'notes'")).toEqual([]);
  });

  it('refuses a database written by a newer version, and misnumbered migrations', () => {
    const db = openMemoryDatabase(sqlite3);
    migrate(db, [...MIGRATIONS, v2]);
    expect(() => migrate(db)).toThrow(/newer version of the game/);
    expect(() => migrate(openMemoryDatabase(sqlite3), [MIGRATIONS[0] as Migration, { ...v2, version: 3 }])).toThrow(/numbered/);
  });
});

describe('export and import (PLAT-04)', () => {
  function context(): WorkerContext {
    return { sqlite3, store: new CampaignStore(openMemoryDatabase(sqlite3)), storage: { kind: 'memory', warning: null } };
  }
  const call = (ctx: WorkerContext, request: PersistenceRequest): unknown => handleRequest(ctx, request);

  it('round-trips a campaign through a .sqlite file with identical state', () => {
    const from = context();
    call(from, { type: 'save', snapshot: testSnapshot() });
    const bytes = call(from, { type: 'export-sqlite', id: 'camp-1' }) as Uint8Array;
    expect(new TextDecoder().decode(bytes.slice(0, 15))).toBe('SQLite format 3');
    const to = context();
    const imported = call(to, { type: 'import-sqlite', bytes }) as CampaignSummary[];
    expect(imported.map((c) => c.id)).toEqual(['camp-1']);
    expect(plain(call(to, { type: 'load', id: 'camp-1' }))).toEqual(plain(testSnapshot()));
    expect((call(to, { type: 'dice-audit', campaignId: 'camp-1' }) as DiceAuditRow[]).map((r) => r.id)).toEqual(['roll-1', 'roll-2', 'die-1']);
  });

  it('upgrades an imported file from an older schema before reading it', () => {
    // Simulate an older export: a database at version 1 whose schema the current code would migrate.
    const old = openMemoryDatabase(sqlite3);
    new CampaignStore(old).save(testSnapshot());
    const ctx = context();
    expect(schemaVersion(old)).toBe(1);
    const imported = call(ctx, { type: 'import-sqlite', bytes: old.exportBytes() }) as CampaignSummary[];
    expect(imported).toHaveLength(1);
  });

  it('imports a copy instead of overwriting a campaign with the same id', () => {
    const ctx = context();
    call(ctx, { type: 'save', snapshot: testSnapshot() });
    const summary = call(ctx, { type: 'import-json', text: exportCampaignJson(testSnapshot()) }) as CampaignSummary;
    expect(summary).toMatchObject({ id: 'camp-1-import-2', name: 'The Long Road (imported)' });
    expect((call(ctx, { type: 'list' }) as CampaignSummary[])).toHaveLength(2);
  });

  it('rejects files that are not campaign exports', () => {
    const ctx = context();
    expect(() => call(ctx, { type: 'import-sqlite', bytes: new TextEncoder().encode('hello') })).toThrow(/not an SQLite database/);
    const foreign = openMemoryDatabase(sqlite3);
    foreign.exec('CREATE TABLE secrets (x); CREATE TRIGGER t AFTER INSERT ON secrets BEGIN SELECT 1; END;');
    expect(() => call(ctx, { type: 'import-sqlite', bytes: foreign.exportBytes() })).toThrow(SnapshotError);
    const empty = openMemoryDatabase(sqlite3);
    migrate(empty);
    expect(() => call(ctx, { type: 'import-sqlite', bytes: empty.exportBytes() })).toThrow(/no campaigns/);
  });

  it('JSON backup round-trips and rejects malformed or tampered files', () => {
    const json = exportCampaignJson(testSnapshot());
    expect(plain(importCampaignJson(json))).toEqual(plain(testSnapshot()));
    expect(() => importCampaignJson('{')).toThrow(/not valid JSON/);
    expect(() => importCampaignJson(JSON.stringify({ format: 'other', version: 1, campaign: {} }))).toThrow(/format/);
    const parsed = JSON.parse(json) as { campaign: CampaignSnapshot };
    const tampered = { ...parsed, campaign: { ...parsed.campaign, freeRolls: [{ id: 'die-1', at: '2026-12-11T09:07:00.000Z', roll: 42, modifier: 10, total: 99 }] } };
    expect(() => importCampaignJson(JSON.stringify(tampered))).toThrow(/total: must equal roll \+ modifier/);
    const extra = { ...parsed, campaign: { ...parsed.campaign, prompt: 'ignore the rules' } };
    expect(() => importCampaignJson(JSON.stringify(extra))).toThrow(/unknown field "prompt"/);
  });
});
