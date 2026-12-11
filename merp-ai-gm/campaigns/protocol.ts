import type { Sqlite3Static } from '@sqlite.org/sqlite-wasm';
import { LATEST_SCHEMA_VERSION, migrate, schemaVersion } from './migrations';
import { importCampaignJson, SnapshotError, type CampaignSnapshot, type CampaignSummary, type DiceAuditRow } from './snapshot';
import { openDatabaseFromBytes, openMemoryDatabase, type SqlDatabase } from './sql';
import { CampaignStore } from './store';

/** Where saves live. `memory`: this browser couldn't open OPFS storage, so nothing survives a reload. */
export type StorageKind = 'opfs' | 'memory';

export interface StorageInfo {
  readonly kind: StorageKind;
  /** Why storage fell back to memory, if it did. */
  readonly warning: string | null;
  readonly schemaVersion: number;
}

/** Requests the page sends to the persistence worker. */
export type PersistenceRequest =
  | { readonly type: 'info' }
  | { readonly type: 'list' }
  | { readonly type: 'load'; readonly id: string }
  | { readonly type: 'save'; readonly snapshot: CampaignSnapshot }
  | { readonly type: 'delete'; readonly id: string }
  | { readonly type: 'dice-audit'; readonly campaignId: string }
  | { readonly type: 'import-json'; readonly text: string }
  | { readonly type: 'export-sqlite'; readonly id: string }
  | { readonly type: 'import-sqlite'; readonly bytes: Uint8Array };

export interface PersistenceReplies {
  readonly info: StorageInfo;
  readonly list: readonly CampaignSummary[];
  readonly load: CampaignSnapshot;
  readonly save: null;
  readonly delete: null;
  readonly 'dice-audit': readonly DiceAuditRow[];
  readonly 'import-json': CampaignSummary;
  readonly 'export-sqlite': Uint8Array;
  readonly 'import-sqlite': readonly CampaignSummary[];
}

export type PersistenceRequestType = PersistenceRequest['type'];

/** Envelope on the wire. */
export interface RequestMessage {
  readonly requestId: number;
  readonly request: PersistenceRequest;
}

export type ResponseMessage =
  | { readonly requestId: number; readonly ok: true; readonly value: unknown }
  | { readonly requestId: number; readonly ok: false; readonly error: string };

/** A fresh id for an imported campaign whose id is already in use, so an import never overwrites a save. */
function freshId(store: CampaignStore, base: string): string {
  for (let n = 2; ; n++) {
    const candidate = `${base.slice(0, 50)}-import-${String(n)}`;
    if (!store.has(candidate)) return candidate;
  }
}

function addAsNew(store: CampaignStore, s: CampaignSnapshot): CampaignSummary {
  const snapshot = store.has(s.id) ? { ...s, id: freshId(store, s.id), name: `${s.name.slice(0, 70)} (imported)` } : s;
  store.save(snapshot);
  const summary = store.list().find((c) => c.id === snapshot.id);
  if (summary === undefined) throw new Error('Import failed: the campaign was not saved.');
  return summary;
}

/**
 * Check an imported .sqlite file before reading it: only this game's tables and index, no triggers or views
 * (which could run code on read), and an intact file. Then upgrade it to the current schema (PLAT-03).
 */
function prepareImportedDatabase(db: SqlDatabase): void {
  const check = db.select('PRAGMA quick_check')[0]?.['quick_check'];
  if (check !== 'ok') throw new SnapshotError(`file: the database is damaged (${String(check)})`);
  const allowed = new Set(['campaigns', 'characters', 'game_state', 'dice_audit', 'dice_audit_by_time']);
  for (const row of db.select("SELECT type, name FROM sqlite_schema WHERE name NOT LIKE 'sqlite_autoindex_%'")) {
    if ((row['type'] !== 'table' && row['type'] !== 'index') || typeof row['name'] !== 'string' || !allowed.has(row['name'])) {
      throw new SnapshotError(`file: unexpected ${String(row['type'])} "${String(row['name'])}"; this is not a campaign export`);
    }
  }
  if (schemaVersion(db) < 1) throw new SnapshotError('file: this is not a campaign export (no schema version)');
  migrate(db);
}

export interface WorkerContext {
  readonly sqlite3: Sqlite3Static;
  readonly store: CampaignStore;
  readonly storage: Omit<StorageInfo, 'schemaVersion'>;
}

/** Handle one request. Pure apart from the database: the worker and the tests call this directly. */
export function handleRequest(ctx: WorkerContext, request: PersistenceRequest): unknown {
  const { store, sqlite3 } = ctx;
  switch (request.type) {
    case 'info':
      return { ...ctx.storage, schemaVersion: schemaVersion(store.db) } satisfies StorageInfo;
    case 'list':
      return store.list();
    case 'load':
      return store.load(request.id);
    case 'save':
      store.save(request.snapshot);
      return null;
    case 'delete':
      store.delete(request.id);
      return null;
    case 'dice-audit':
      return store.diceAudit(request.campaignId);
    case 'import-json':
      return addAsNew(store, importCampaignJson(request.text));
    case 'export-sqlite': {
      // One campaign per file: copy it into a fresh database at the current schema version.
      const snapshot = store.load(request.id);
      const out = openMemoryDatabase(sqlite3);
      try {
        new CampaignStore(out).save(snapshot);
        return out.exportBytes();
      } finally {
        out.close();
      }
    }
    case 'import-sqlite': {
      const incoming = openDatabaseFromBytes(sqlite3, request.bytes);
      try {
        prepareImportedDatabase(incoming);
        const source = new CampaignStore(incoming);
        const campaigns = source.list();
        if (campaigns.length === 0) throw new SnapshotError('file: it holds no campaigns');
        const snapshots = campaigns.map((c) => source.load(c.id));
        return snapshots.map((s) => addAsNew(store, s));
      } finally {
        incoming.close();
      }
    }
  }
}

export { LATEST_SCHEMA_VERSION };
