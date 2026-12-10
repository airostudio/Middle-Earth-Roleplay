# MERP AI Gamemaster — Agent Guide

## Purpose

A desktop game for **Middle-earth Role Playing (MERP) 2nd Edition** in which an AI Gamemaster
narrates and adjudicates play. All game mechanics come from a **deterministic rules engine**:
dice, attack/critical/fumble tables, maneuvers, spells, experience and levels. The AI GM has an
adjustable personality (Strictness, Patience, Humor, Lethality, Improvisation, Fairness) that
shapes *how* results are described. It **cannot** change *what* the engine decided. The player
must always be able to check that the dice and tables were applied correctly.

## Tech stack (fixed — do not change)

| Layer | Choice |
|---|---|
| Desktop shell | Electron 45 (Node 24 / Chromium) |
| UI | TypeScript + React 19, bundled by Vite |
| Rules engine | Node.js/TypeScript module (`/engine`); no Python sidecar |
| Persistence | SQLite via Node's built-in `node:sqlite` (`DatabaseSync`), main process only. No native module to rebuild. |
| Tests | Vitest |
| Lint | ESLint + typescript-eslint (strict) |

## Directory layout

```
merp-ai-gm/
  engine/          Deterministic MERP rules: dice, tables, combat, maneuvers, spells, EP/levels. PURE.
  gm-controller/   Personality vector + engine result -> narration directive. Reads results, never alters them.
  ui/              React renderer (index.html, src/). Talks to main only via window.merp (preload).
  electron/        Electron main process (main.ts) and preload bridge (preload.ts). Owns SQLite + IPC.
  data/            JSON tables: attack-tables/, critical-tables/, fumble-tables/, spell-lists/, creatures/
  campaigns/       Saved game state (SQLite files). Git-ignored except README/.gitkeep.
  CLAUDE.md        This file.
  FEATURES.md      Feature checklist — the source of truth for what is done.
  CHANGELOG.md     Append-only session log.
```

Build outputs (git-ignored): `dist/ui/` (Vite) and `dist-electron/` (tsc, CommonJS, for electron/engine/gm-controller).

## Commands

Run from `merp-ai-gm/`:

```bash
npm install          # first time
npm run dev          # Vite dev server + Electron, with UI hot reload
npm run build        # typecheck + vite build + tsc (electron/engine/gm-controller)
npm start            # run the built app (after npm run build)
npm test             # vitest run
npm run lint         # eslint
npm run check        # typecheck + lint + test — run before marking anything passing
```

`npm run dev:ui` serves the UI alone in a browser; `window.merp` is then `undefined`, so code must handle that.

Headless/CI containers running as root: Electron refuses to start without `--no-sandbox`. Launch it under
`xvfb-run` and pass `--no-sandbox` only in that environment (e.g. Playwright `_electron.launch({ args: ['--no-sandbox', '.'] })`).
Never add `--no-sandbox` to the npm scripts.

## Coding standards

- **TypeScript strict mode** everywhere (`tsconfig.base.json`). `noUncheckedIndexedAccess` is on:
  table lookups return `T | undefined` and you must handle the miss explicitly.
- **No `any`.** Not in types, casts or generics. Use `unknown` plus narrowing or a type guard.
  ESLint enforces `no-explicit-any` and `no-non-null-assertion` as errors.
- **Engine functions must be pure and testable.**
  - No I/O, no `fs`, no Electron, no `Date.now()`, no `Math.random()` (ESLint blocks these in `engine/`).
  - Randomness comes only from an injected `RandomSource`. Production uses
    `globalThis.crypto.getRandomValues`, which exists in Node, Electron and the browser.
    Tests use a seeded or scripted source so every result can be reproduced.
  - Resolution functions take rolls as **inputs** (e.g. `resolveAttack({ roll, ob, db, table })`).
    Rolling and resolving are separate steps.
  - Results are plain, serializable, `readonly` data. Every roll produces an audit record
    (purpose, raw roll, modifiers, total, table + row used).
  - Table data is loaded from `/data` JSON and **validated at load time** with a type guard. The engine
    never trusts raw JSON shapes.
- `gm-controller/` may import engine *types* and results; it must not import `electron/` or `ui/`.
- `ui/` never imports `node:*` or `electron`. It goes through `window.merp` (see `electron/preload.ts`).
- Keep the preload bridge narrow: one typed function per action. Never expose `ipcRenderer` itself.
- Tests live next to the code as `*.test.ts(x)`.

## CRITICAL RULE: the GM never modifies engine outputs

The GM controller and the LLM narration layer **MUST NOT modify engine outputs**. They take engine
results as input and produce **text and directives only**.

- Never re-roll, re-total, change a table row, alter hits, or swap a critical/fumble result in
  `gm-controller/` or anywhere in the narration/LLM path.
- Treat engine results as immutable. Tests should `Object.freeze` (deep) the result passed to the
  controller and assert that it is unchanged afterwards.
- An LLM response is **never** parsed back into game state. If the narration contradicts the engine
  (e.g. it says "you miss" when the engine reported hits), the engine is right and the UI shows the
  engine's numbers in the mechanical log.
- The mechanical log (engine) and the narration panel (GM) are separate UI surfaces on purpose.

**The one sanctioned exception: the Lethality override** (FEATURES.md, GM-06). When Lethality < 0.4
and the engine reports death, the controller substitutes the nearest "incapacitated" outcome. It
must be:
1. a **deterministic, pure** function of (engine result, personality vector), with no LLM involved;
2. **non-mutating**: the original engine result stays intact, and the controller emits a separate
   `outcomeAdjustment { from, to, reason: 'lethality-override' }`;
3. **always recorded** in the audit trail, so the player can see the engine said "death" and the GM
   showed mercy.

No other adjustment of outcomes is allowed. Add a new one only if the user explicitly asks.

## Data provenance

The `/data` tables must be transcribed from the MERP 2nd Edition rulebook and *Creatures of
Middle-earth*. **Never invent or "fill in from memory" any table value, spell or creature stat.**
Record the source (book and table/page) in each JSON file. If you cannot verify a value, leave that
feature `failing` and say so in CHANGELOG.md rather than guess.

## Session protocol (for every coding session)

1. Read this file, then `FEATURES.md`, then the latest entries of `CHANGELOG.md`.
2. Run `npm run check` to confirm the tree is green before you change anything.
3. Pick **one** `failing` feature, or a small coherent group of them. Prefer dependencies first
   (data -> engine -> gm-controller -> ui).
4. Implement it with tests. A feature becomes `passing` **only** when a test exercising it passes
   under `npm run check`. UI features also need the app to launch and render the feature
   (`npm run build && npm start`).
5. In `FEATURES.md`, change `status: failing` to `status: passing` and tick the box. Never delete or
   reword a feature to make it pass. If a feature is wrong or ambiguous, add a note under it and
   leave it failing.
6. Append a dated entry to `CHANGELOG.md`: what changed, which features flipped, known gaps.
7. Commit with a message naming the feature IDs.
