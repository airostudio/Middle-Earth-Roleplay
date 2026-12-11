import type { PersistenceReplies, PersistenceRequest, RequestMessage, ResponseMessage, StorageInfo } from './protocol';
import type { CampaignSnapshot, CampaignSummary, DiceAuditRow } from './snapshot';

/** What the app needs from save storage. The worker client implements it; tests use an in-memory fake. */
export interface CampaignPersistence {
  info(): Promise<StorageInfo>;
  list(): Promise<readonly CampaignSummary[]>;
  load(id: string): Promise<CampaignSnapshot>;
  save(snapshot: CampaignSnapshot): Promise<void>;
  diceAudit(campaignId: string): Promise<readonly DiceAuditRow[]>;
  importJson(text: string): Promise<CampaignSummary>;
  exportSqlite(id: string): Promise<Uint8Array>;
  importSqlite(bytes: Uint8Array): Promise<readonly CampaignSummary[]>;
}

type Pending = { resolve: (value: unknown) => void; reject: (error: Error) => void };

/** Typed request/reply over postMessage to campaigns/worker.ts. */
export function createWorkerPersistence(worker: Worker): CampaignPersistence {
  const pending = new Map<number, Pending>();
  let nextId = 0;
  worker.onmessage = (event: MessageEvent<ResponseMessage>) => {
    const reply = event.data;
    const p = pending.get(reply.requestId);
    if (p === undefined) return;
    pending.delete(reply.requestId);
    if (reply.ok) p.resolve(reply.value);
    else p.reject(new Error(reply.error));
  };
  worker.onerror = (event: ErrorEvent) => {
    const error = new Error(`The save worker failed: ${event.message}`);
    for (const p of pending.values()) p.reject(error);
    pending.clear();
  };

  function send<T extends PersistenceRequest['type']>(request: Extract<PersistenceRequest, { type: T }>): Promise<PersistenceReplies[T]> {
    const requestId = ++nextId;
    return new Promise<PersistenceReplies[T]>((resolve, reject) => {
      // The worker answers each request type with that type's reply (protocol.ts handleRequest).
      pending.set(requestId, { resolve: resolve as (value: unknown) => void, reject });
      const message: RequestMessage = { requestId, request };
      worker.postMessage(message);
    });
  }

  return {
    info: () => send({ type: 'info' }),
    list: () => send({ type: 'list' }),
    load: (id) => send({ type: 'load', id }),
    save: async (snapshot) => {
      await send({ type: 'save', snapshot });
    },
    diceAudit: (campaignId) => send({ type: 'dice-audit', campaignId }),
    importJson: (text) => send({ type: 'import-json', text }),
    exportSqlite: (id) => send({ type: 'export-sqlite', id }),
    importSqlite: (bytes) => send({ type: 'import-sqlite', bytes }),
  };
}

/** Start the save worker (browser only). */
export function startPersistenceWorker(): CampaignPersistence {
  return createWorkerPersistence(new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: 'merp-saves' }));
}
