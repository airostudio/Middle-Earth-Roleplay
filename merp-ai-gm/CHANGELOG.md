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

## 2026-12-10 — Session 1: switch from desktop (Electron) to browser (Vercel)

The user changed the target from a desktop app to a browser app hosted on Vercel. Stack decisions:

- **Removed Electron** (`electron/`, `tsconfig.electron.json`, and the electron/concurrently/wait-on/cross-env deps).
- **App:** React 19 + Vite SPA, unchanged in `ui/`. Build output is now `dist/` (was `dist/ui/`).
- **Server:** Vercel Functions in `api/` with Web-standard `GET/POST(request) -> Response` handlers. Added
  `api/health.ts` (+ test) as the wiring check. `vercel.json` sets build/output and the SPA rewrite. The
  project's Root Directory on Vercel must be `merp-ai-gm`.
- **Local dev:** `npm run dev` serves `/api/*` through a Vite middleware in `vite.config.mts`, so the Vercel CLI
  isn't needed. Unknown routes return 404 and non-exported methods return 405.
- **Persistence:** SQLite is kept but moves into the browser (`@sqlite.org/sqlite-wasm`, Web Worker, OPFS
  `opfs-sahpool` VFS — no COOP/COEP headers needed). `campaigns/` now holds that persistence code rather than
  save files. The dependency is not installed yet (PLAT-02's session does that).
- **AI narration:** server-side only through `/api/narrate` (new GM-10). The key lives in Vercel env vars and is
  never `VITE_`-prefixed. The LLM provider is not chosen yet.
- **Features:** PLATFORM section replaced (Electron IPC → typed API client; SQLite → browser SQLite; added
  export/import PLAT-04 and Vercel deployment PLAT-05). Added GM-10. UI acceptance is now "renders in Chromium
  against `npm run dev`".
- Verified: `npm run check` (3 tests) and `npm run build` pass. In Chromium against `npm run dev` the shell renders
  with "API: ok" and no console errors. `/api/health` → 200, unknown route → 404, POST → 405. `npm run preview`
  serves deep links (SPA fallback).
- Not verified: an actual Vercel deployment (PLAT-05 stays failing).
- Features: 0 / 41 passing.
