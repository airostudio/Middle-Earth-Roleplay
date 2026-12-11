import type { BindableValue, Database, SqlValue, Sqlite3Static } from '@sqlite.org/sqlite-wasm';

/** One result row, by column name. */
export type SqlRow = Readonly<Record<string, SqlValue>>;
export type SqlParams = readonly BindableValue[];

/**
 * The small slice of SQLite the campaign store needs. The worker gives it an OPFS-backed database;
 * tests give it an in-memory one from the same WebAssembly build, running in Node.
 */
export interface SqlDatabase {
  exec(sql: string, params?: SqlParams): void;
  select(sql: string, params?: SqlParams): readonly SqlRow[];
  /** Run `fn` in a transaction: commit if it returns, roll back if it throws. */
  transaction<T>(fn: () => T): T;
  /** The whole database file as bytes (for .sqlite export). */
  exportBytes(): Uint8Array;
  close(): void;
}

export function wrapDatabase(sqlite3: Sqlite3Static, db: Database): SqlDatabase {
  // Imported files are untrusted: don't let schema objects call functions with side effects.
  db.exec('PRAGMA trusted_schema = OFF; PRAGMA foreign_keys = ON;');
  return {
    exec(sql, params) {
      if (params === undefined) db.exec(sql);
      else db.exec({ sql, bind: [...params] });
    },
    select(sql, params) {
      return db.selectObjects(sql, params === undefined ? undefined : [...params]);
    },
    transaction(fn) {
      db.exec('BEGIN IMMEDIATE');
      try {
        const result = fn();
        db.exec('COMMIT');
        return result;
      } catch (error: unknown) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
    exportBytes() {
      return sqlite3.capi.sqlite3_js_db_export(db);
    },
    close() {
      db.close();
    },
  };
}

export function openMemoryDatabase(sqlite3: Sqlite3Static): SqlDatabase {
  return wrapDatabase(sqlite3, new sqlite3.oo1.DB(':memory:'));
}

const SQLITE_HEADER = 'SQLite format 3\0';

/** True if the bytes start with the SQLite file header. */
export function looksLikeSqlite(bytes: Uint8Array): boolean {
  if (bytes.byteLength < 100) return false;
  for (let i = 0; i < SQLITE_HEADER.length; i++) if (bytes[i] !== SQLITE_HEADER.charCodeAt(i)) return false;
  return true;
}

/** Open a copy of a .sqlite file in memory (for import). The caller validates its contents. */
export function openDatabaseFromBytes(sqlite3: Sqlite3Static, bytes: Uint8Array): SqlDatabase {
  if (!looksLikeSqlite(bytes)) throw new Error('This file is not an SQLite database.');
  const db = new sqlite3.oo1.DB(':memory:');
  const pointer = sqlite3.wasm.allocFromTypedArray(bytes);
  const { capi } = sqlite3;
  const rc = capi.sqlite3_deserialize(
    db, 'main', pointer, bytes.byteLength, bytes.byteLength,
    capi.SQLITE_DESERIALIZE_FREEONCLOSE | capi.SQLITE_DESERIALIZE_RESIZEABLE,
  );
  if (rc !== capi.SQLITE_OK) {
    db.close();
    throw new Error(`Could not open the file as a database (SQLite error ${String(rc)}).`);
  }
  return wrapDatabase(sqlite3, db);
}
