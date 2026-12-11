# MERP AI Gamemaster — Agent Guide

## Purpose

A browser game for **Middle-earth Role Playing (MERP) 2nd Edition**, hosted on Vercel, in which an AI
Gamemaster narrates and adjudicates play. All game mechanics come from a **deterministic rules engine**:
dice, attack/critical/fumble tables, maneuvers, spells, experience and levels. The AI GM has an
adjustable personality (Strictness, Patience, Humor, Lethality, Improvisation, Fairness) that
shapes *how* results are described. It **cannot** change *what* the engine decided. The player
must always be able to check that the dice and tables were applied correctly.

## Tech stack (fixed — do not change)

| Layer | Choice |
|---|---|
| App | Browser single-page app: TypeScript + React 19, bundled by Vite |
| Hosting | Vercel: static site from `dist/` + Vercel Functions in `api/` (Node runtime, Web-standard `Request -> Response` handlers) |
| Rules engine | Pure TypeScript module (`/engine`); runs in the browser (and in Functions if needed) |
| Persistence | SQLite in the browser: `@sqlite.org/sqlite-wasm` in a Web Worker, stored in OPFS via the `opfs-sahpool` VFS. Export/import of `.sqlite` files for backup. |
| AI narration | OpenAI, called server-side only from a Vercel Function (`/api/narrate`). `OPENAI_API_KEY` lives in Vercel env vars and never reaches the browser. Model chosen in the GM-10 session. |
| Tests | Vitest |
| Lint | ESLint + typescript-eslint (strict) |

## Directory layout

```
merp-ai-gm/
  engine/          Deterministic MERP rules: dice, tables, combat, maneuvers, spells, EP/levels. PURE.
  gm-controller/   Personality vector + engine result -> narration directive. Reads results, never alters them.
    narration/     Pure narration layer: prompt template, LLM reply validator, template fallback, request types.
  ui/              React app (index.html, src/). Calls the server only via fetch('/api/...').
  api/             Vercel Functions. One file per route: api/<name>.ts -> /api/<name>. Server-side secrets live here.
    _lib/          Server helpers, not routes (Vercel skips `_` paths): LLM interface + OpenAI adapter,
                   request parsing, rate limiting, narration service. (Engine-result replay lives in
                   engine/verify-result.ts, shared with save loading.)
  campaigns/       Save-game persistence code: SQLite-WASM worker, schema, migrations, export/import.
  data/            JSON rules data, one file per table family (see data/README.md)
  docs/            Screenshots referenced from CHANGELOG.md.
  vercel.json      Vercel build settings + SPA rewrite.
  CLAUDE.md        This file.
  FEATURES.md      Feature checklist — the source of truth for what is done.
  CHANGELOG.md     Append-only session log.
```

The build output `dist/` is git-ignored.

## Commands

Run from `merp-ai-gm/`:

```bash
npm install          # first time
npm run dev          # Vite dev server on http://127.0.0.1:5173, also serves /api/* (see below)
npm run build        # typecheck + vite build -> dist/
npm run preview      # serve the built dist/ on http://127.0.0.1:4173 (static only: no /api)
npm test             # vitest run
npm run lint         # eslint
npm run check        # typecheck + lint + test — run before marking anything passing
```

- **Local API:** `npm run dev` serves `api/<name>.ts` at `/api/<name>` through a small Vite middleware
  (`vite.config.mts`) that calls the exported `GET`/`POST`/… handler, the same signature Vercel uses.
  You do not need the Vercel CLI. Server secrets for local dev go in `.env.local` (git-ignored;
  see `.env.example`).
- **Browser checks:** Chromium and Playwright are pre-installed in cloud sessions
  (`require('playwright')`, `chromium.launch()`). Use them to verify UI features against `npm run dev`
  or `npm run preview`.

## Vercel deployment

- The Vercel project's **Root Directory must be `merp-ai-gm`**, because the repo root only holds a
  pointer `CLAUDE.md`.
- `vercel.json` sets the build command (`npm run build`), output directory (`dist`) and a rewrite that
  sends every non-`/api` path to `index.html`.
- Functions: `export function GET(request: Request): Response` (or `POST`, etc.). They may import from
  `engine/` and `gm-controller/` with extensionless relative imports. Keep `package.json` **without**
  `"type": "module"`: Vercel bundles the functions, and switching to ESM makes extensionless imports
  fail at runtime.
- Secrets (`OPENAI_API_KEY`; optional `OPENAI_MODEL`, `OPENAI_REASONING_EFFORT`) are set in the Vercel project's Environment Variables. **Never** prefix
  a secret with `VITE_`, because Vite inlines `VITE_*` variables into the browser bundle.

## Coding standards

- **TypeScript strict mode** everywhere (`tsconfig.base.json`). `noUncheckedIndexedAccess` is on:
  table lookups return `T | undefined` and you must handle the miss explicitly.
- **No `any`.** Not in types, casts or generics. Use `unknown` plus narrowing or a type guard.
  ESLint enforces `no-explicit-any` and `no-non-null-assertion` as errors.
- **Engine functions must be pure and testable.**
  - No I/O, no `fs`, no React, no `Date.now()`, no `Math.random()` (ESLint blocks these in `engine/`).
  - Randomness comes only from an injected `RandomSource`. Production uses
    `globalThis.crypto.getRandomValues`, which exists in browsers and Node. Tests use a seeded or
    scripted source so every result can be reproduced.
  - Resolution functions take rolls as **inputs** (e.g. `resolveAttackWithRolls({ weaponId, ob, db, armorType, attackRoll })`).
    Rolling and resolving are separate steps; thin wrappers (e.g. `resolveAttack`) roll via the injected source and delegate.
  - Results are plain, serializable, `readonly` data. Every roll a resolution consumes produces a frozen
    `RollAuditEntry` (id, purpose, raw roll, modifiers, total, table + row used, result) in the result's `audit`.
    Audit IDs come from an injected `IdSource` (crypto UUIDs by default, sequential in tests).
  - Table data comes from `/data` JSON (imported through Vite) and is **validated at load time** with a
    type guard. The engine never trusts raw JSON shapes.
- Import boundaries (enforced by ESLint):
  - `engine/` imports nothing from the other folders except the `/data` JSON it validates.
  - `gm-controller/` may import engine types and results; not `ui/`, `api/` or `campaigns/`.
  - `ui/` never imports `api/` or `node:*`. It talks to the server only over `fetch('/api/...')`.
  - `api/` never imports `ui/` or `campaigns/`.
  - `campaigns/` may import `engine/` and `gm-controller/`; not `ui/` or `api/`. `ui/` imports `campaigns/`
    (types, pure helpers and the worker client); SQLite itself runs only in `campaigns/worker.ts`.
- Persistence wraps app state and never computes rules: directives are not stored but recomputed on load with
  `processEngineResult`, and every saved or imported engine result is replayed through the engine
  (`verifyEngineResult`) before it is accepted. Schema changes go in a **new** migration in `campaigns/migrations.ts`.
- `api/` handlers validate request bodies with type guards and return JSON with explicit status codes.
- Tests live next to the code as `*.test.ts(x)`.

## CRITICAL RULE: the GM never modifies engine outputs

The GM controller and the LLM narration layer **MUST NOT modify engine outputs**. They take engine
results as input and produce **text and directives only**.

- Never re-roll, re-total, change a table row, alter hits, or swap a critical/fumble result in
  `gm-controller/`, `api/narrate` or anywhere else on the narration/LLM path.
- Treat engine results as immutable. Tests should `Object.freeze` (deep) the result passed to the
  controller and assert that it is unchanged afterwards.
- An LLM response is **never** parsed back into game state. `/api/narrate` returns narration text only.
  If the narration contradicts the engine (e.g. it says "you miss" when the engine reported hits), the
  engine is right and the UI shows the engine's numbers in the mechanical log.
- `/api/narrate` accepts **structured** input (engine result + directive) and builds the prompt on the
  server. It must not accept free-form prompt text from the client, so it cannot be used as an open
  LLM proxy.
- The mechanical log (engine) and the narration panel (GM) are separate UI surfaces on purpose.

**The one sanctioned exception: the Lethality override** (FEATURES.md, GM-06). When Lethality < 0.4
and the engine reports death, the controller substitutes the nearest "incapacitated" outcome. It
must be:
1. a **deterministic, pure** function of (engine result, personality vector), with no LLM involved;
2. **non-mutating**: the original engine result stays intact, and the controller emits a separate
   `outcomeAdjustment { from, to, reason: 'lethality-override' }`;
3. **always recorded** in the audit trail as "GM intervention: lethality override. Original result: … Presented
   result: …". Like every audit entry, it goes to the player's log when fairness > 0.8, otherwise to the
   GM-only log. `mechanicalText` always shows the engine's original (fatal) result.

No other adjustment of outcomes is allowed. Add a new one only if the user explicitly asks.

## Decisions log

Settled with the user; don't reopen without asking.

- **Platform:** browser app on Vercel (Electron dropped, Session 1).
- **Saves:** local per browser (SQLite-WASM + OPFS) with file export/import. No accounts or cloud saves (Session 5).
- **Narration LLM:** OpenAI, server-side only (Session 5). Behind a provider-neutral `NarrationModel` interface
  (`api/_lib/llm.ts`), so another provider or a local model is one adapter file (Session 6).
- **Narration requests:** the client sends the engine result, personality and story context; the server re-derives
  the engine result from its rolls and computes the directive itself. Clients never send directive or prompt text (Session 6).
- **Fairness threshold:** strictly `> 0.8`. The Matter-of-Fact Chronicler (exactly 0.8) keeps rolls GM-only (Session 5).
- **Lethality-override log:** follows the fairness rule like every other audit entry (Session 5).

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
   under `npm run check`. UI features must also render and work in Chromium against `npm run dev`,
   with no console errors.
5. In `FEATURES.md`, change `status: failing` to `status: passing` and tick the box. Never delete or
   reword a feature to make it pass. If a feature is wrong or ambiguous, add a note under it and
   leave it failing.
6. Append a dated entry to `CHANGELOG.md`: what changed, which features flipped, known gaps.
7. Commit with a message naming the feature IDs.
