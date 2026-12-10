# /campaigns — save-game persistence (browser)

Code for saving and loading campaigns: characters, GM settings, and the roll audit log.

- Storage: SQLite compiled to WebAssembly (`@sqlite.org/sqlite-wasm`), running in a **Web Worker** and
  persisted in the browser's Origin Private File System via the `opfs-sahpool` VFS. That VFS does not need
  COOP/COEP headers.
- Saves live in the player's browser, per site origin. Clearing site data deletes them, so export/import of
  a campaign `.sqlite` file (PLAT-04) is the backup path.
- Schema and versioned migrations live here (PLAT-02, PLAT-03).

Not implemented yet. The dependency is installed by the session that implements PLAT-02.
