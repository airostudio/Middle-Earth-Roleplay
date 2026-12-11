/// <reference lib="webworker" />
/**
 * The persistence Web Worker (PLAT-02). SQLite runs here so the page never blocks on storage.
 * Saves live in the Origin Private File System through the `opfs-sahpool` VFS, which needs no
 * COOP/COEP headers. If OPFS can't be opened (an old browser, a private window, or the game already
 * open in another tab), the worker falls back to an in-memory database and says so.
 */
import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import { handleRequest, type RequestMessage, type ResponseMessage, type WorkerContext } from './protocol';
import { openMemoryDatabase, wrapDatabase, type SqlDatabase } from './sql';
import { CampaignStore } from './store';

declare const self: DedicatedWorkerGlobalScope;

const DB_FILE = '/merp-campaigns.sqlite3';

async function start(): Promise<WorkerContext> {
  const sqlite3 = await sqlite3InitModule();
  let db: SqlDatabase;
  let warning: string | null = null;
  let kind: 'opfs' | 'memory' = 'opfs';
  try {
    const pool = await sqlite3.installOpfsSAHPoolVfs({ name: 'merp-ai-gm', preserveOnInitFailure: true });
    db = wrapDatabase(sqlite3, new pool.OpfsSAHPoolDb(DB_FILE));
  } catch (error: unknown) {
    kind = 'memory';
    warning = `Saves can't be stored in this browser right now, so this session will be lost on reload. `
      + `Is the game open in another tab? (${error instanceof Error ? error.message : String(error)})`;
    db = openMemoryDatabase(sqlite3);
  }
  return { sqlite3, store: new CampaignStore(db), storage: { kind, warning } };
}

const ready = start();

self.onmessage = (event: MessageEvent<RequestMessage>) => {
  const { requestId, request } = event.data;
  void ready
    .then((ctx) => {
      const value = handleRequest(ctx, request);
      const reply: ResponseMessage = { requestId, ok: true, value };
      self.postMessage(reply);
    })
    .catch((error: unknown) => {
      const reply: ResponseMessage = { requestId, ok: false, error: error instanceof Error ? error.message : String(error) };
      self.postMessage(reply);
    });
};
