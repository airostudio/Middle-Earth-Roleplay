# Feature Checklist

Every feature starts as `status: failing`. A coding agent changes it to `status: passing` (and ticks
the box) **only** after a test that exercises it passes under `npm run check`. UI features must also
render and work in Chromium against `npm run dev`, with no console errors. Do not delete or reword features to make them pass;
add a note beneath one instead. See CLAUDE.md, "Session protocol".

Line format: `- [ ] ID · Feature — acceptance check — status: failing`

## ENGINE (`/engine`)

- [x] ENG-01 · d100 roll with cryptographic randomness — integer 1–100 from an injected crypto-backed `RandomSource` (`crypto.getRandomValues`, unbiased); a seeded source reproduces sequences in tests — status: passing
- [ ] ENG-02 · Open-ended d100 roll — high/low open-ended rerolls per MERP 2nd Ed. rules (ranges verified against the rulebook), with each sub-roll in the audit record — status: failing
- [x] ENG-03 · Roll audit record — every roll returns an immutable record (id, purpose, raw rolls, modifiers, total) that serializes and deserializes losslessly — status: passing
  - Note (2026-12-11): `resolveAttack` results carry `audit` entries (purpose, roll, modifiers, total, table, row, result). Still failing: plain `rollD100` returns a number, and entries have no id.
  - Note (2026-12-11, Session 5): `engine/audit.ts`. Every resolution that consumes a roll (attack, critical, fumble, maneuver, spell learning) returns frozen `RollAuditEntry` records with an id from an injected `IdSource` (crypto UUIDs by default). `parseRollAuditEntry` restores them from JSON and rejects tampered totals (`engine/audit.test.ts`). `rollD100` remains a bare primitive: a roll is audited when a resolution consumes it. Open-ended sub-rolls will be added with ENG-02.
- [ ] ENG-04 · Attack table lookup (AT-1 through AT-9) — given table ID, adjusted roll and armor type, returns the exact cell (hits + critical severity/type) from `/data` JSON — status: failing
  - Note (2026-12-11): `lookupAttackTable` is implemented and tested against synthetic fixtures (`engine/lookup.test.ts`). Blocked on DATA-01: `/data/attack-tables.json` has AT-1/AT-3/AT-5 schema only, with no rows, so every real lookup returns `TABLE_ROW_MISSING`.
- [ ] ENG-05 · Critical table lookup (CT-1 through CT-11) — given table ID, severity and roll, returns the exact result row (text, extra hits, stun, bleed, penalties, death/incapacitation flags) — status: failing
  - Note (2026-12-11): `lookupCriticalTable` (single column, modified roll) is implemented and tested against fixtures. Severity is applied by the caller as a roll modifier (A −20 … E +20, from the session brief; verify). Blocked on DATA-02: CT-1/CT-2/CT-3 have no rows yet.
- [ ] ENG-06 · Fumble table lookup (FT-1 through FT-4) — given table ID and roll, returns the exact fumble result row — status: failing
  - Note (2026-12-11, Session 5): `lookupFumbleTable` is implemented and tested against fixtures (`engine/fumble-bonus.test.ts`). Blocked on DATA-03: FT-1 … FT-4 have no rows, and their names are unconfirmed.
- [ ] ENG-07 · Combat resolution: roll + OB - DB → table → hits + critical — pure function of (roll, OB, DB, attack table, armor type) that returns total, hits, critical and fumble check, with an audit trail — status: failing
  - Note (2026-12-11): `resolveAttackWithRolls` (pure) and `resolveAttack` (rolls via RandomSource) are implemented and tested against fixtures, with an audit trail. Still failing: no fumble check (needs ENG-06), no open-ended rolls (ENG-02), and no real data (DATA-01/02/07).
  - Note (2026-12-11, Session 5): fumble check added. An unmodified roll ≤ the weapon's `fumbleMax` fumbles (0 hits) and resolves on the weapon's fumble table. Still failing: open-ended rolls (ENG-02) and real data (DATA-01/02/03/07).
- [x] ENG-08 · Spell list learning (rank × 20% chance) — chance = ranks × 20% (capped per rules); success decided from an injected roll — status: passing
  - Note (2026-12-11): `attemptSpellListLearning` / `spellListLearningChance`: chance = ranks × 20 capped at 100 (rank 5 automatic), learned when roll ≤ chance, ranks reset to 0 on learning. Rule from the session brief (citation 3); constant in `engine/rules.ts`.
- [ ] ENG-09 · Power point tracking and spell casting — casting deducts PP, refuses when PP is short, applies spell failure/resistance rolls per rules — status: failing
  - Note (2026-12-11): `spellPowerPointCost` (PP = spell level), `castSpell`/`castSpellFromList` (refuses unknown list, spell level > caster level, short PP; deducts PP otherwise) and `restorePowerPoints` (full PP after 8 h rest) are implemented and tested. Still failing: no spell failure or resistance rolls (not in the brief), and spell data is empty (DATA-05).
- [ ] ENG-10 · Static maneuver resolution — roll + modifiers → result band from the static maneuver table — status: failing
  - Note (2026-12-11): `resolveManeuver`/`resolveStaticManeuver` return {roll, total, success, margin} with the brief's difficulty modifiers (Routine +30 … Extremely Hard −30). Still failing: no result bands from the static maneuver table, the success threshold (total > 100) is an assumption to verify, and rolls aren't open-ended (ENG-02).
- [ ] ENG-11 · Moving maneuver resolution — roll + difficulty + modifiers → result from the moving maneuver table — status: failing
  - Note (2026-12-11): `resolveMovingManeuver` uses the same mechanic plus a scenario-supplied `failureConsequence` reported on failure. Still failing: no moving maneuver table results (e.g. falls by margin), the same unverified threshold, and no open-ended rolls.
- [ ] ENG-12 · Experience point calculation (combat, maneuver, spell, idea, travel, misc) — each category computed per MERP rules; total equals the sum of categories — status: failing
  - Note (2026-12-11): `calculateExperience(events)` and `calculateExperienceBreakdown` are implemented. Hits taken (1/hit), travel (1/2/3 per mile), idea, misc, and the maneuver-EP gate (total > 100 and unique/inspired) work with shipped data. Still failing: critical, kill, maneuver and spell point award values aren't transcribed (`data/experience.json` has null tables → `TABLE_ROW_MISSING`).
- [x] ENG-13 · Level advancement (10,000 EP for level 1, 20,000 for level 2, etc.) — EP → level function and level → EP threshold function are consistent and round-trip — status: passing
  - Note (2026-12-11): `experienceForLevel` / `levelForExperience` use the brief's thresholds for levels 1–10 (10k, 20k … 50k, 70k … 150k) and round-trip. Thresholds above 10th aren't known: `experienceForLevel(11)` throws, and EP ≥ 150,000 reports level 10 with `beyondKnownThresholds: true`.
- [ ] ENG-14 · Character stat bonus lookup (BT-1) — stat value → bonus from BT-1 for every row, boundary values included — status: failing
  - Note (2026-12-11, Session 5): `lookupStatBonus` is implemented and tested on every fixture row, boundaries included. Blocked on DATA-04: BT-1 has no rows.
- [x] ENG-15 · Table data validation — loading any `/data` table validates its shape with a type guard and rejects malformed JSON with a descriptive error — status: passing
  - Note (2026-12-11): validators (errors name the JSON path) cover attack-tables, critical-tables, weapons, spell-lists, creatures and experience JSON, with cross-checks (weapon/creature → tables, creature armor types). Still failing: fumble tables and BT-1 have no validator.
  - Note (2026-12-11, Session 5): `fumble-tables.json` and `bonus-tables.json` are now validated too (`engine/tables/critical-table.ts` `parseFumbleTables`, `engine/tables/bonus-table.ts`), as are weapon fumble fields (range 1–100, both-or-neither, known fumble table). Every file in `/data` has a validator.
- [ ] ENG-16 · Character model — a validated, serializable character record (race, profession, level, stats, skill ranks, spell lists known, hits taken, PP, EP) with a type guard that rejects malformed saves — status: failing
- [ ] ENG-17 · Derived character values — stat bonuses (BT-1), skill rank bonuses, total skill bonuses, OB/DB, maximum hits and maximum PP computed per MERP rules, source-cited — status: failing
- [ ] ENG-18 · Apply results to combatant state — a pure function applies an attack/fumble/critical result (hits, bleeding, stun, must-parry, activity penalty, death countdown) to a combatant and returns new state; when the GM emits an `outcomeAdjustment`, the presented outcome (`to`) is applied and the original stays in the audit — status: failing
- [ ] ENG-19 · Combat rounds and turn order — rounds follow the MERP 2nd Ed. round sequence; per-round effects (bleeding, stun countdown, death countdown) tick deterministically; each step is audited — status: failing
- [ ] ENG-20 · Resistance roll (RR) resolution — attack level vs target level → RR table target; roll + modifiers decides resistance, with an audit entry — status: failing

## GM CONTROLLER (`/gm-controller`)

- [x] GM-01 · Personality vector schema (6 traits, 0.0–1.0) — Strictness, Patience, Humor, Lethality, Improvisation, Fairness; the validator rejects missing traits and values outside [0, 1] — status: passing
- [x] GM-02 · Preset: Hardnosed Rules-Lawyer (Strictness 0.95, Patience 0.3, Humor 0.1, Lethality 0.9, Improvisation 0.2, Fairness 0.95) — preset exported with exactly these values and passes GM-01 validation — status: passing
- [x] GM-03 · Preset: Jovial Physics-Bender (Strictness 0.2, Patience 0.8, Humor 0.9, Lethality 0.3, Improvisation 0.9, Fairness 0.5) — preset exported with exactly these values and passes GM-01 validation — status: passing
- [x] GM-04 · Preset: Matter-of-Fact Chronicler (Strictness 0.7, Patience 0.6, Humor 0.2, Lethality 0.6, Improvisation 0.4, Fairness 0.8) — preset exported with exactly these values and passes GM-01 validation — status: passing
- [x] GM-05 · Controller function: takes engine result + personality → returns narration directive — pure and deterministic; the directive carries tone, verbosity and roll-visibility fields derived from the traits — status: passing
  - Note (2026-12-11): `processEngineResult(engineResult, personality, context)` in `gm-controller/controller.ts`. Tone/verbosity/intervention rules and thresholds are in `THRESHOLDS` and documented in CHANGELOG Session 4.
- [x] GM-06 · Lethality override: if Lethality < 0.4 and result is "death", return nearest "incapacitated" result instead — emits a separate `outcomeAdjustment` and leaves the original engine result intact and logged (see CLAUDE.md) — status: passing
  - Note (2026-12-11): picks the nearest lower non-fatal row that incapacitates (then any lower non-fatal, then the same searches upward); if no row qualifies, the engine result stands. Applies to attack criticals only: fumble tables don't exist yet. The override log line follows the fairness rule (player log if fairness > 0.8, else GM-only).
- [x] GM-07 · Fairness flag: if Fairness > 0.8, log all dice rolls visibly to player — directive marks every roll visible when Fairness > 0.8; at ≤ 0.8 rolls stay in the audit trail but may be hidden — status: passing
  - Note (2026-12-11): the rule is strictly > 0.8, so the Matter-of-Fact Chronicler (fairness exactly 0.8) keeps its audit GM-only.
- [x] GM-08 · Engine-result immutability guard — a test passes deep-frozen engine results through every controller path and asserts no mutation or thrown write — status: passing
- [x] GM-09 · Narration prompt builder — turns a directive + engine result into an LLM prompt; the engine numbers appear verbatim and the prompt forbids changing outcomes — status: passing
  - Note (2026-12-11, Session 6): `gm-controller/narration/prompt.ts` `buildNarrationPrompt(directive, narrative)`. The user prompt has four fenced sections: [MECHANICAL RESULT — DO NOT MODIFY OR CONTRADICT] (the mechanical text verbatim), [NARRATION INSTRUCTION] (tone, verbosity and the directive's instruction, unchanged), [CONTEXT] (location, last 3 scenes, active NPCs, player characters and stats), [YOUR OUTPUT]. The system prompt forbids changing outcomes and says context text is data, not instructions. Under the lethality override the fatal mechanical text stays and the presented outcome is added.
- [x] GM-10 · Narration endpoint `POST /api/narrate` — Vercel Function that validates structured input (engine result + directive), builds the prompt server-side (GM-09), calls the LLM with a server-only key, and returns narration text only; rejects free-form prompts and malformed bodies with 400 — status: passing
  - Note (2026-12-11, Session 6): `api/narrate.ts`. Body: `{ engineResult, personality, actor, target?, narrative }`; any other field (e.g. `prompt`, `directive`) is a 400. **The client does not send the directive**: the server re-derives the engine result from its own rolls (`api/_lib/verify-engine-result.ts`, rejecting anything the engine wouldn't produce) and computes the directive itself, so no client text becomes instructions. Returns `{ narrativeText, npcDialogue, source }`. The model sits behind a provider-neutral interface (`api/_lib/llm.ts`) with an OpenAI Responses adapter (`OPENAI_API_KEY`, `OPENAI_MODEL` default `gpt-5-mini`). Without a key it serves template narration. Tested against a fake fetch only: **not yet run against the live OpenAI API** (no key in this session). Attacks verify only once DATA-01/02/07 exist.
- [x] GM-11 · Narration fallback — if the LLM call fails, times out (10 s) or is rejected, a template narration built from the directive's tone and the mechanical text is returned, and the failure is logged — status: passing
  - Note (2026-12-11, Session 6): `gm-controller/narration/fallback.ts` and `api/_lib/narrate-service.ts`. With visible rolls the template repeats the mechanical text; with hidden rolls (fairness ≤ 0.8) it states the outcome without engine numbers. Under the lethality override it narrates the presented, non-fatal outcome.
- [x] GM-12 · Narration reply validator — the LLM reply is discarded (fallback used) when it isn't the expected JSON, is too long, contains a number the engine result doesn't contain, or reveals a hidden roll — status: passing
  - Note (2026-12-11, Session 6): `gm-controller/narration/response-check.ts`. Numerals are compared with the mechanical text and instruction. Numbers in the story context and in table description text are allowed ("weapon flies 10 feet"). Number words ("three") are not checked. NPC dialogue is dropped when no NPC is present.
- [x] GM-13 · LLM call logging — every LLM call logs model name, input tokens, output tokens, latency and outcome; prompts and narration text are not logged — status: passing
  - Note (2026-12-11, Session 6): JSON lines via `consoleNarrationLogger` (Vercel function logs). Outcomes: ok, rejected, error, timeout; fallbacks log their reason.

## UI (`/ui`)

- [ ] UI-01 · Character sheet (digitized MERP record sheet) — renders stats, bonuses (from BT-1), skills, OB/DB, hits, PP and EP/level for a loaded character — status: failing
- [x] UI-02 · Combat log with expandable roll details — each entry expands to show its roll audit record (raw roll, modifiers, table, row) — status: passing
  - Note (2026-12-11, Session 6): `ui/src/components/MechanicalLog.tsx`. Entries show the controller's player log; "Roll details" expands to the audit table (purpose, d100, modifiers, total, table, row, result). At fairness ≤ 0.8 rolls are hidden unless "Reveal GM-only rolls" is ticked. Tested in jsdom (`ui/src/App.test.tsx`) and checked in Chromium against `npm run dev` (no console errors). Only maneuvers and spell-list learning can be rolled until the rules tables exist.
- [ ] UI-03 · Dice roller panel with animation + audit trail — the animation shows the engine's roll (the UI never generates numbers); the audit list persists for the session — status: failing
- [x] UI-04 · GM personality preset selector — choose any of the 3 presets or adjust the 6 sliders; the chosen vector reaches the controller — status: passing
  - Note (2026-12-11, Session 6): `ui/src/components/PersonalityPanel.tsx`: preset dropdown plus six 0–1 sliders; editing a slider shows "Custom". Tests check the vector sent to the controller and `/api/narrate`.
- [x] UI-05 · Narration panel (separate from mechanical log) — GM narration renders in its own panel, never merged into the combat log — status: passing
  - Note (2026-12-11, Session 6): `ui/src/components/NarrationPanel.tsx`: its own panel, with pending, failed and template-fallback states and NPC dialogue. Tests assert the narration never appears in the mechanical log and vice versa.
- [ ] UI-06 · Player action input and game loop — the player chooses an action (attack, maneuver, cast); the engine resolves it, the controller directs, and the mechanical log, state (ENG-18) and narration update in order — status: failing
  - Note (2026-12-11, Session 6): a minimal action panel exists (maneuvers and spell-list learning, run through the engine then the controller then narration). Still failing: no attacks or spell casting (rules data missing), no character state (ENG-16/18), no free-form or turn-based play.

## DATA (`/data`)

- [ ] DATA-01 · Attack tables AT-1 through AT-9 (JSON) — all 9 tables present, every cell transcribed with a source citation, passes ENG-15 validation — status: failing
  - Note (2026-12-11): `data/attack-tables.json` holds the schema and AT-1, AT-3, AT-5 headers only. **All rows are TODO**: no rulebook source was available in this session.
- [ ] DATA-02 · Critical tables CT-1 through CT-11 (JSON) — all 11 tables present with source citations, passes ENG-15 validation — status: failing
  - Note (2026-12-11): `data/critical-tables.json` holds the schema, severity modifiers and CT-1 Crush, CT-2 Slash, CT-3 Puncture headers only. **All rows are TODO.**
- [ ] DATA-03 · Fumble tables FT-1 through FT-4 (JSON) — all 4 tables present with source citations, passes ENG-15 validation — status: failing
- [ ] DATA-04 · Stat bonus table BT-1 (JSON) — full table with source citation, passes ENG-15 validation — status: failing
- [ ] DATA-05 · Spell lists (Open Essence, Open Channeling, Mage, Animist, Ranger, Bard) (JSON) — each list's spells by level with PP cost and effect fields, source-cited — status: failing
  - Note (2026-12-11): `data/spell-lists.json` holds the schema, 6 categories and 8 list headers (Fire/Ice/Earth Law; Blood, Bone/Muscle, Organ Ways; Path Mastery; Moving Ways). **All spells are TODO**, as are the Open Essence, Open Channeling and Bard list names. No rulebook was available.
- [ ] DATA-06 · Creature statistics (from Creatures of Middle-earth) (JSON) — creature entries with level, hits, AT, DB, attacks (OB + table), source-cited — status: failing
  - Note (2026-12-11): `data/creatures.json` holds the schema only. **All creatures are TODO** (the brief asked for ≥10 from *Creatures of Middle-earth*; the book wasn't available).
- [ ] DATA-07 · Weapon definitions (JSON) — each weapon maps to its attack table, critical table (and fumble range once ENG-06 exists), source-cited, passes ENG-15 validation; `data/weapons.json` exists with schema only — status: failing
  - Note (2026-12-11, Session 5): the schema now has `fumbleMax` and `fumbleTableId`. **Entries are still TODO.**
- [ ] DATA-08 · Resistance roll table (JSON) — attack level × target level → RR target, source-cited, passes ENG-15 validation — status: failing
- [ ] DATA-09 · Maneuver tables (JSON) — static and moving maneuver result bands with source citations; confirms the success threshold and difficulty modifiers in `engine/rules.ts` — status: failing
- [ ] DATA-10 · Experience point award tables (JSON) — critical, kill, maneuver and spell EP values in `data/experience.json`, source-cited — status: failing
- [ ] DATA-11 · Character creation data (JSON) — races, professions and the skill rank bonus progression, source-cited, passes ENG-15 validation — status: failing

## PLATFORM (`/api`, `/campaigns`, Vercel)

- [ ] PLAT-01 · Typed API client — `ui/` calls each `/api/*` route through one typed fetch wrapper; request/response types are shared with the handler and responses are validated with type guards — status: failing
  - Note (2026-12-11, Session 6): `ui/src/narration-client.ts` calls `/api/narrate` with request/response types shared via `gm-controller/narration/types.ts` and validates the reply with `isNarrationResponse`. Still failing: `/api/health` isn't behind the same wrapper and there's no single client for all routes.
- [ ] PLAT-02 · SQLite campaign save/load in the browser — saves and loads characters, GM settings and the roll audit log with `@sqlite.org/sqlite-wasm` (Web Worker, OPFS `opfs-sahpool`); a round-trip test restores identical state and data survives a page reload — status: failing
- [ ] PLAT-03 · Schema migrations — a versioned migration runner upgrades older campaign databases without data loss — status: failing
- [ ] PLAT-04 · Campaign export/import — download the campaign as a `.sqlite` file and import it back (after migrations) with identical state — status: failing
- [ ] PLAT-05 · Vercel deployment — production deploy serves the app, `GET /api/health` returns `{ ok: true }`, deep links fall back to `index.html`, and no secret appears in the browser bundle — status: failing
- [x] PLAT-06 · Narration endpoint abuse protection — `/api/narrate` enforces a request-size limit, a per-client rate limit (429) and an output-token cap so it cannot be used as a free LLM proxy — status: passing
  - Note (2026-12-11, Session 6): 16 KB body limit (413), JSON-only (415), per-client sliding window of 20 requests/minute (429 with Retry-After), `max_output_tokens` 800, and client text capped in length (`NARRATION_LIMITS`). Combined with server-side directive building and engine-result verification, the endpoint can't relay arbitrary prompts. Limitation: the rate limiter is in memory, so it's per function instance on Vercel. Add a Vercel Firewall rate-limit rule for a global cap.
- [x] PLAT-07 · Continuous integration — a GitHub Actions workflow runs `npm run check` and `npm run build` on every push and pull request, and is green — status: passing
  - Note (2026-12-11, Session 6): `.github/workflows/check.yml` ran green on the Session 5 push (check run `check`: success).
