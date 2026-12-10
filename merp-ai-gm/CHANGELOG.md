# Changelog

Append-only. Newest entries at the bottom. One entry per coding session.

## 2026-12-10 — Session 0 (initializer)

Initial project scaffold created. No features passing.

- Directory layout: `engine/`, `gm-controller/`, `ui/`, `electron/`, `data/` (attack-tables, critical-tables,
  fumble-tables, spell-lists, creatures), `campaigns/`.
- Toolchain: Electron 45 (Node 24), React 19, Vite 8, TypeScript 6 (strict + `noUncheckedIndexedAccess`),
  Vitest 5, ESLint 10 + typescript-eslint (strict, `no-explicit-any` as an error, purity rules on `engine/`).
- SQLite decision: Node's built-in `node:sqlite` (confirmed working inside Electron 45). This avoids native-module
  ABI rebuilds such as better-sqlite3's.
- Placeholder modules only (`ENGINE_MODULE`, `GM_CONTROLLER_MODULE`, a minimal React shell, Electron main/preload).
  No rules logic and no table data.
- Verified: `npm run typecheck`, `npm run lint`, `npm test` (2 smoke tests) and `npm run build` all succeed. The
  built app launches under Electron and renders the shell with the preload bridge working.
- Features: 0 / 38 passing.
