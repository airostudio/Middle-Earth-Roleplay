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

## 2026-12-11 — Session 2: dice and combat resolution engine

Implemented (`engine/`):
- `random.ts`: `RandomSource` interface; `cryptoRandomSource` (Web Crypto `getRandomValues`, works in browser and
  Node), `createSeededRandomSource` (mulberry32, tests/replays only), `createScriptedRandomSource`, `createD100Script`.
  `node:crypto.randomInt` from the brief wasn't used: the engine also runs in the browser, and ESLint blocks `node:*`
  there. Rejection sampling gives the same unbiased 1–100.
- `dice.ts`: `rollD100(source?)`, `rollD100WithModifier(modifier, source?) → { roll, modified }`. Results aren't clamped.
- `tables/`: validators for `attack-tables.json`, `critical-tables.json` and `weapons.json`. They reject unknown
  fields, malformed cells, overlapping or unordered rows, gaps in tables marked `complete`, duplicate IDs and dangling
  weapon references, and every error names its JSON path.
- `game-data.ts`: `DEFAULT_GAME_DATA` (validated at import) and `buildGameData()` for injecting other data.
- `lookup.ts`: `lookupAttackTable(tableId, roll, armorType, data?)` → hits, critical letter, the printed cell
  (`rawTableResult`) and the matched row. `lookupCriticalTable(tableId, modifiedRoll, data?)` → description plus
  structured effects (extra hits, bleeding, stun, stun/no-parry, must-parry, activity penalty, attacker bonus,
  incapacitated, unconscious, deathInRounds).
- `combat.ts`: `resolveAttackWithRolls({ weaponId, ob, db, armorType, attackRoll, criticalRoll? })` is pure.
  `resolveAttack(ob, db, weaponType, armorType, { random?, data? })` rolls the attack, rolls a critical die only if
  needed, and delegates. The result includes `roll`, `total`, `hits`, `critical`, `rawTableResult`, plus
  `criticalRoll` (letter, roll, severity modifier, modified roll), `totalHits` and an `audit` trail.
- Errors are `EngineError` with a code: `INVALID_INPUT`, `UNKNOWN_TABLE`, `UNKNOWN_ARMOR_TYPE`, `UNKNOWN_WEAPON`,
  `TABLE_ROW_MISSING`, `INVALID_TABLE_DATA`, `RANDOM_UNAVAILABLE`.
- `weaponType` in `resolveAttack` is a weapon ID from the new `data/weapons.json`. A weapon decides both the attack
  table and the critical type (Crush/Slash/Puncture), so the engine needs that mapping. Added as DATA-07.

Tests: 50 passing (dice, validation, lookups, combat), including roll 1, roll 100, modified rolls −19 and 120,
unknown table/armor/weapon IDs, non-integer input, missing rows, seeded reproducibility, a 100k-roll uniformity check,
and JSON round-trips. Logic tests use **synthetic** fixtures (`engine/test-fixtures.ts`), not MERP values.

Data (`data/`): the per-family folders were replaced by single files: `attack-tables.json` (AT-1 "1-Handed Slashing",
AT-3 "2-Handed", AT-5 "Missile"), `critical-tables.json` (severity modifiers A −20 … E +20; CT-1 Crush, CT-2 Slash,
CT-3 Puncture) and `weapons.json`.

**Data still TODO: all rows.** The brief asked for ≥20 attack rows and ≥15 critical rows per table "using the MERP 2nd
Edition reference sheets". No rulebook was available in this session, and CLAUDE.md forbids filling tables from memory,
so every table ships with its schema, `rows: []`, `verified: false` and a `todo` note. Specifically:
- AT-1, AT-3, AT-5: every row (ranges + 5 armor cells each), plus `source.page`. AT-2, AT-4, AT-6 … AT-9 not started.
- CT-1, CT-2, CT-3: every row (ranges, descriptions, effects), plus `source.page`. CT-4 … CT-11 not started.
- weapons.json: every weapon. Fumble ranges come with ENG-06.
- To verify against the book: table names/numbering, the five armor columns (plate, chain, rigid-leather,
  soft-leather, no-armor), and the severity modifiers. All three come from the brief or general MERP knowledge.
- Not entered: the brief's sample AT-3 cells (66–70: Plate 4, "Rigid Chain" 3; 86–90: Soft Leather 15B). They came from
  a web search result rather than the book, "Rigid Chain" isn't one of the armor columns, and the surrounding row
  ranges are unknown. They're recorded in AT-3's `todo` note for checking.

Known gaps: no fumble check (ENG-06), no open-ended rolls (ENG-02), and audit entries have no IDs (ENG-03).

Features flipped: **ENG-01 → passing.** ENG-04, ENG-05, ENG-07 and ENG-15 have logic done but stay failing on data and
the gaps above (notes added under each). Added DATA-07 (weapon definitions). Features: 1 / 42 passing.
