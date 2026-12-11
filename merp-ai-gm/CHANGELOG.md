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

## 2026-12-11 — Session 3: spells, maneuvers, experience and levels

Correction to this session's brief: combat resolution (ENG-04/05/07) is implemented but **not** passing. It still
waits on table rows (see Session 2).

Implemented (`engine/`):
- `rules.ts`: the brief's rule constants in one place, each marked for checking against the rulebook. They are spell
  learning 20%/rank, PP = spell level, 8 h rest restores PP, the maneuver difficulty modifiers (Routine +30 … Extremely
  Hard −30), success when total > 100, level thresholds 1–10, 1 EP per hit taken, travel 1/2/3 EP per mile, and the
  maneuver-EP gate (> 100).
- `spells.ts`: `attemptSpellListLearning({ ranks, roll })` returns chance, learned and ranksAfter (reset to 0 on
  success); `spellListLearningChance`; `spellPowerPointCost`; `castSpell(caster, { listId, spellLevel })` and
  `castSpellFromList(caster, listId, spellId)`; `restorePowerPoints(current, max, hoursRested)`. A refused cast (list
  not known, spell above caster level, too few PP) is a result with `refusal`, not an error.
- `maneuvers.ts`: `resolveManeuver` (pure, rolls as input), plus `resolveStaticManeuver` and `resolveMovingManeuver`
  (rolled). They return { roll, total, success, margin } plus modifiers and difficulty. Moving maneuvers report an
  optional scenario-supplied `failureConsequence` when they fail.
- `experience.ts`: `experienceForLevel`, `levelForExperience` (with next threshold and a `beyondKnownThresholds`
  flag), and `calculateExperience(events)` / `calculateExperienceBreakdown(events)` over eight event types: hits-taken,
  critical, kill, maneuver, spell, idea, travel, misc.
- Validators and `GameData` wiring for `spell-lists.json`, `creatures.json` and `experience.json`; new error codes
  `UNKNOWN_SPELL_LIST`, `UNKNOWN_SPELL` and `UNKNOWN_DIFFICULTY`.

Tests: 90 passing (40 new), using the synthetic fixtures (spells, creature, EP award tables added).

Data:
- `spell-lists.json`: categories Open Essence, Open Channeling, Mage, Animist, Ranger and Bard. List headers for Fire
  Law, Ice Law and Earth Law (Mage); Blood Ways, Bone/Muscle Ways and Organ Ways (Animist); Path Mastery and Moving Ways
  (Ranger).
- `creatures.json`: schema only.
- `experience.json`: award tables for critical, kill, maneuver and spell points, all `null`.

**Data still TODO.** No rulebook or *Creatures of Middle-earth* was available, and CLAUDE.md forbids filling values from
memory, so none of these were populated:
- Every spell name/level on all 8 lists. The Open Essence, Open Channeling and Bard list names. Realms for the Mage,
  Animist, Ranger and Bard categories.
- All creatures (the brief asked for ≥ 10).
- EP award values for criticals, kills, maneuvers and spells. The brief names these categories but gives no numbers.
  The shapes in experience.json are provisional.
- To verify: the maneuver success threshold (> 100 is inferred from the brief's maneuver-EP rule), difficulty levels
  beyond the seven listed, and level thresholds above 10th.

Known gaps: no spell failure or resistance rolls (ENG-09), no static/moving maneuver result tables (ENG-10/11), and no
open-ended rolls for maneuvers (ENG-02).

Features flipped: **ENG-08 → passing, ENG-13 → passing.** ENG-09, ENG-10, ENG-11, ENG-12 and ENG-15 have code and tests
but stay failing for the reasons in their notes; DATA-05 and DATA-06 have schema only. Features: 3 / 42 passing.

## 2026-12-11 — Session 4: GM personality controller

Correction to this session's brief: the engine is **not** complete. 3 / 42 features were passing before this session
(ENG-01, 08, 13). Combat, criticals and fumbles still wait on table data, and fumble lookup (ENG-06) doesn't exist.
The controller was built and tested against engine results from the synthetic fixtures.

Engine additions (types only, no rules logic):
- `engine/results.ts`: `EngineResult`, a tagged union of `attack`, `fumble`, `maneuver`, `spell-cast` and
  `spell-learning`. Also `FumbleResult`, the contract ENG-06 must fulfil (it reuses the critical effect fields).

Implemented (`gm-controller/`):
- `personality.ts`: the `PersonalityVector` interface; `parsePersonality(unknown)`, which rejects missing or unknown
  traits, values outside [0, 1], NaN and non-numbers; the frozen presets `RULES_LAWYER`, `PHYSICS_BENDER` and
  `CHRONICLER` with the brief's exact values; and `PRESETS`.
- `mechanical-text.ts`: `formatMechanicalText(engineResult)`. It renders the engine's own numbers and audit entries.
  It's independent of personality, and tests check it's identical for every preset.
- `lethality.ts`: `findMercifulCritical`. It picks the nearest lower non-fatal row that incapacitates
  (incapacitated or unconscious), then any lower non-fatal row, then the same two searches upward. If none qualifies
  it returns null and the engine result stands.
- `controller.ts`: `processEngineResult(engineResult, personality, context)` returns a `NarrationDirective`: `tone`,
  `verbosity`, `intervention`, `instruction`, `mechanicalText`, `playerVisibleAudit`, `outcomeAdjustment` and
  `log { player, gmOnly }`. The rules, in priority order:
  - tone: a fatal outcome as presented → ominous; humor > 0.6 → comedic; strictness ≥ 0.8 → clinical; a critical →
    dramatic; otherwise matter-of-fact.
  - verbosity: patience < 0.4 → terse; patience ≥ 0.7 or improvisation ≥ 0.7 → flourished; otherwise normal.
  - intervention: lethality override → soften; humor > 0.6 on a fumble or critical → exaggerate (description only);
    improvisation ≥ 0.7 with strictness < 0.8 on a failure → redirect; otherwise none.
  - lethality < 0.4 on a fatal critical → `outcomeAdjustment { reason, from, to }` plus the log line "GM
    intervention: lethality override. Original result: … Presented result: …". The engine result and
    `mechanicalText` keep the death.
  - fairness > 0.8 → audit entries go to `log.player`; otherwise to `log.gmOnly`.
  - fumble with humor > 0.6 → "Describe this fumble as embarrassing or absurd. The character is not seriously hurt
    unless the table says so."; otherwise "Describe this fumble matter-of-factly."
  - every instruction ends with "Never change, add or remove hits, effects or outcomes. Outcome to narrate:" followed
    by the mechanical text, or by the presented outcome when the override applies.
- CLAUDE.md: the lethality-override audit entry now follows the fairness visibility rule (the brief hides all audit
  entries when fairness ≤ 0.8).

Tests: 135 passing (45 new). They cover a preset × {successful attack, critical hit, fumble, fatal critical} matrix
checking tone, verbosity, intervention and the audit flag, plus threshold boundaries (lethality 0.39/0.4,
fairness 0.8/0.81, humor 0.6/0.61), log routing, the override fallbacks and context validation. The deep-freeze
immutability guard runs every result kind through every preset; an injected mutation was confirmed to make it fail.

Design decisions to review:
- The Matter-of-Fact Chronicler has fairness exactly 0.8, so with the brief's strict "> 0.8" its rolls are GM-only.
- The game-state layer must apply `outcomeAdjustment.to` (not the engine's critical) when an override is present.
  The directive only reports it.
- The lethality override covers attack criticals only. Fatal fumbles can't be softened until fumble tables exist.

Not done (later sessions): GM-09 prompt builder, GM-10 `/api/narrate`. No LLM is called.

Features flipped: **GM-01 … GM-08 → passing.** Features: 11 / 42 passing.

## 2026-12-11 — Session 5: project audit, decisions, housekeeping, audit IDs, fumbles, BT-1

Before starting the next build stage, the user asked for a review of the whole project. Findings and fixes follow.

Decisions settled with the user (recorded in CLAUDE.md, "Decisions log"):
- Saves stay local per browser (SQLite-WASM + OPFS) with file export/import. No accounts.
- The narration LLM is **OpenAI**, server-side only (`OPENAI_API_KEY`; `.env.example` updated).
- Fairness stays strictly `> 0.8`, so the Matter-of-Fact Chronicler keeps rolls GM-only.
- The lethality-override log line follows the fairness rule.

Housekeeping:
- Removed the Session 0 scaffold test and the `ENGINE_MODULE` / `GM_CONTROLLER_MODULE` placeholders.
- CLAUDE.md now matches the code: the `resolveAttackWithRolls` example, the audit-entry wording and the engine
  import boundary.
- Added a repo-root `README.md`.
- Added CI: `.github/workflows/check.yml` runs `npm ci`, `npm run check` and `npm run build` on Node 22 for every
  push and PR.

Engine:
- **ENG-03 audit record** (`engine/audit.ts`):
  - `RollAuditEntry` now carries an `id` from an injected `IdSource`: `cryptoIdSource` (UUIDs) by default, or
    `createSequentialIdSource()` in tests.
  - Table and row are nullable, for rolls that use no table.
  - Entries are frozen, and their total is computed from roll + modifiers.
  - `parseRollAuditEntry` restores an entry from JSON and rejects malformed or tampered entries.
  - Attacks, criticals, fumbles, maneuvers (`ManeuverResult.audit`) and spell-list learning
    (`SpellListLearningResult.audit`) all emit entries. Each takes an `options.ids`.
- **Fumbles** (ENG-06 logic, ENG-07 fumble check):
  - Added `lookupFumbleTable` and `data/fumble-tables.json` (FT-1 … FT-4 headers, names unconfirmed, rows TODO).
  - Weapons gain `fumbleMax` and `fumbleTableId`, validated as a pair.
  - An unmodified attack roll ≤ `fumbleMax` fumbles: 0 hits, resolved on the fumble table. `AttackResult.fumble`
    holds the row, and `resolveAttack` rolls the fumble die only when a fumble occurs.
- **BT-1** (ENG-14 logic): `lookupStatBonus(stat)` plus `data/bonus-tables.json` (header only, rows TODO).
- **ENG-15**: validators for the fumble and bonus files, so every `/data` file is now validated.

GM controller:
- Fumbles reported inside an attack result now get the same handling as stand-alone fumbles: humor instruction,
  exaggerate intervention, and a "Fumble:" line plus a "fumble, 0 hits" Result line in `mechanicalText`.
- The audit line renders rolls that use no table.

FEATURES.md:
- New features from the audit (gaps that nothing tracked):
  - ENG-16 character model, ENG-17 derived values (rank bonuses, OB/DB, max hits/PP).
  - ENG-18 applying results to combatant state, including `outcomeAdjustment.to`.
  - ENG-19 combat rounds and turn order, ENG-20 resistance rolls.
  - DATA-08 RR table, DATA-09 maneuver tables, DATA-10 EP award tables, DATA-11 character creation data.
  - UI-06 player action input and game loop.
  - PLAT-06 `/api/narrate` abuse protection, PLAT-07 CI.
- Notes added to ENG-03/06/07/14/15 and DATA-07.

Audit findings still open:
- **All rules data is missing.** Every table has a schema but no rows. This blocks ENG-04/05/06/12/14 and every DATA
  feature. A copy of the MERP 2nd Ed. rulebook and *Creatures of Middle-earth* is needed.
- **Unverified rules taken from briefs** (`engine/rules.ts` and `critical-tables.json`): table numbering and armor
  columns, the severity modifiers (A −20 … E +20), the maneuver success threshold (> 100), levels above 10th, and the
  open-ended roll ranges (ENG-02 deliberately not started).
- The lethality override still covers attack criticals only. A fatal fumble row would not be softened.
- No `main` branch existed on GitHub, and the app has never been deployed to Vercel (PLAT-05).

Tests: 155 passing (20 new). `npm run check` and `npm run build` are green.

Features flipped: **ENG-03, ENG-15 → passing.** Features: 13 / 54 passing.

## 2026-12-11 — Session 6: LLM narration layer, narration UI

Brief: wire an LLM to consume directives and produce narration, with a fixed prompt template, a 10 s timeout with
template fallback, a validator against contradicting numbers, call logging, and a narration panel separate from the
mechanical log. Engine and controller logic are unchanged.

Two choices to review:
- **Provider.** The brief offered "Claude API or a local model abstraction"; the Session 5 decision is OpenAI. The code
  uses a provider-neutral `NarrationModel` interface with an OpenAI Responses adapter. Switching providers means
  adding one adapter file.
- **Directive source.** The brief's LLM consumes the directive. The client does not send it: `/api/narrate`
  re-derives the engine result from its rolls, rejects anything the engine wouldn't produce, and computes the
  directive server-side. Client-written text never becomes instructions. This is what keeps the endpoint from
  being an open LLM proxy (CLAUDE.md).

Narration layer (pure, `gm-controller/narration/`):
- `buildNarrationPrompt` (GM-09): the brief's four sections. The mechanical text is verbatim; the directive's
  instruction is unchanged. [CONTEXT] holds the location, last 3 scenes, active NPCs and player characters with
  stats. The system prompt says context text is data, never instructions.
- The reply is JSON `{ narrativeText, npcDialogue }` (OpenAI Structured Outputs, strict schema).
- `validateNarration` (GM-12) discards replies that:
  - aren't valid JSON of that shape, or are empty or too long;
  - contain a numeral that isn't in the engine result or the story context ("contradicting-number");
  - contain an engine numeral while the GM keeps rolls hidden ("reveals-hidden-number").

  Numbers in table description text are allowed. Number words are not checked. NPC dialogue is dropped when no NPC
  is present.
- `fallbackNarration` (GM-11): a tone opener, then either the mechanical text (rolls visible) or a number-free
  outcome sentence (rolls hidden). Under the lethality override it narrates the presented, non-fatal outcome.

Server (`api/narrate.ts`, `api/_lib/`):
- POST `{ engineResult, personality, actor, target?, narrative }` returns `{ narrativeText, npcDialogue, source }`.
  Status codes: 400 for malformed or unknown fields (e.g. `prompt`) and tampered results; 413 over 16 KB; 415 for
  non-JSON; 429 with Retry-After after 20 requests/minute per client.
- 10 s timeout aborts the call. Timeouts, errors and rejections all fall back to template narration.
- Logging (GM-13): one JSON line per LLM call with model, input/output tokens, latency and outcome, plus a line per
  fallback with its reason. Prompts and narration are not logged.
- OpenAI settings: `OPENAI_API_KEY`, `OPENAI_MODEL` (default `gpt-5-mini`, reasoning effort `minimal`),
  `OPENAI_REASONING_EFFORT`, `max_output_tokens` 800, `store: false`. With no key, every request gets template
  narration.
- `npm run dev` loads `OPENAI_*` from `.env.local` (`vite.config.mts`).

UI (`ui/src/`):
- GM panel with preset and sliders (UI-04).
- Scene and actions panel: character, location, NPCs, maneuvers, spell-list learning. Attacks are disabled until the
  tables exist.
- Narration panel (UI-05) and mechanical log with expandable roll details (UI-02). Hidden rolls can be revealed with
  "Reveal GM-only rolls".
- The last three narrations become the next request's recent scenes.
- Tested in jsdom (`@testing-library/react`, new dev dependencies `jsdom`, `@testing-library/react`,
  `@testing-library/dom`). Driven in Chromium against `npm run dev`: both actions narrated (fallback, no key), roll
  details expand, no console errors.

Tests: 202 passing (47 new). `npm run check` and `npm run build` are green. The browser bundle contains no key or
OpenAI URL.

Features flipped: **GM-09, GM-10, UI-02, UI-04, UI-05, PLAT-06, PLAT-07 → passing.** Added and passing: GM-11
fallback, GM-12 reply validator, GM-13 call logging. Features: 23 / 57 passing.

Known gaps:
- **Never run against the live OpenAI API** (no key in this session). The adapter follows the Responses API docs and
  is tested with a fake fetch. Check the default model name is available on your account, or set `OPENAI_MODEL`.
- The rate limiter is in memory, so per Vercel function instance. Add a Vercel Firewall rate-limit rule for a global
  cap.
- The number validator ignores number words and allows any number that appears in the story context.
- Attacks can't be narrated from the UI until DATA-01/02/07 exist: the server verifies attacks against `/data`.

## 2026-12-11 — Session 7: UI rebuild (character sheet, combat log, dice roller, GM panel, views)

Brief: build the UI components (CharacterSheet, CombatLog, DiceRoller, GMPersonalityPanel, NarrationPanel), a
three-column layout and player/GM views, in a "period-appropriate but readable" style.

Departures from the brief:
- **Electron:** the brief said "Electron/React UI". The platform is a browser app on Vercel (Session 1 decision), so
  this is the browser React app.
- **"UI directory is empty":** it wasn't (Session 6 had a working UI). The components were rebuilt to the brief.
- **BT-4:** the brief asked for bonuses from BT-1 and BT-4. BT-4 isn't defined anywhere in this project, so it isn't
  used.
- **BT-1:** the shipped BT-1 has no rows, so the sheet shows "n/a" with the reason instead of a bonus.
- **Other derived values:** skill bonuses, OB/DB and maximum hits/PP need ENG-17 and DATA-11. They're marked "n/a"
  with footnotes, not calculated in the UI (the brief's own rule: no game logic in the UI).
- **Access levels:** player and GM views are a header switch. With no accounts (Session 5 decision), this is a
  presentation mode, not access control.

Engine:
- **ENG-16 character model** (`engine/character.ts`): `parseCharacter` validates a structural character record.
  It stores sheet entries and computes no rules.

UI (`ui/src/`):
- **Design:**
  - Colors: `#F4EBD0` background, `#2B2118` ink.
  - Fonts: EB Garamond headings, Crimson Pro body, self-hosted via `@fontsource` because the CSP blocks font CDNs.
  - 1px solid ink borders, no shadows or textures.
  - Monochrome 1.5px line icons as inline SVG (`icons.tsx`).
- **Layout:** a collapsible character sheet on the left. The center has a map placeholder showing the scene, the
  actions, narration, then the combat log. The right column is GM-only: dice roller, GM personality, scene
  (location, NPCs).
- **`CharacterSheet.tsx` (UI-01, still failing):** name and equipment notes are editable; everything else is
  read-only. Level comes from EP via the engine; stat bonuses come from `lookupStatBonus`. Shows the sample
  character in `sample-character.ts` until saves exist. Its stat abbreviations should be checked when DATA-11 is
  transcribed.
- **`CombatLog.tsx` (UI-02):**
  - Each line reads `[HH:MM:SS] actor · action → result`, timestamped by the UI, never by the engine.
  - Entries expand to the full breakdown when audit is visible.
  - When this GM hides rolls, the player sees outcome words only, with no numbers and no breakdown.
  - GM view always shows everything.
- **`DiceRoller.tsx` (UI-03):** `rollD100WithModifier` from the engine, a 300 ms tumble with no fake numbers (no
  animation when reduced motion is set), a large result and "Roll: n. Modifier: ±m. Total: t." lines.
- **`GMPersonalityPanel.tsx` (UI-04):** Hardnosed / Jovial / Chronicler buttons, the current preset name (or
  "Custom"), six sliders.
- **`NarrationPanel.tsx` (UI-05):** italic, no border, own scroll.
- **UI-07 (new):** player and GM views.

What renders (checked in Chromium against `npm run dev`, 1440×1000, at 1× and 2×, no console errors or warnings):
- Player view: [docs/screenshots/session-7-player-view.png](docs/screenshots/session-7-player-view.png).
  - The GM column is absent.
  - With the default Chronicler (fairness 0.8) the log reads "[time] Beren · Static maneuver (medium) → failure" with
    no numbers, and a note that this GM keeps rolls hidden.
  - Narration is italic template text (no OpenAI key here).
- GM view: [docs/screenshots/session-7-gm-view.png](docs/screenshots/session-7-gm-view.png).
  - A +15 roll showed the tumble class, then e.g. "Roll: 49. Modifier: +15. Total: 64." with 64 large on the die.
  - Pressing Hardnosed showed "Current: Hardnosed Rules-Lawyer".
  - The log showed totals and margins for every entry, and the newest entry expanded to its audit table.
- Computed styles confirmed: background `rgb(244, 235, 208)`, text `rgb(43, 33, 24)`, EB Garamond and Crimson Pro
  loaded, every bordered panel `1px solid rgb(43, 33, 24)`, no `box-shadow` on any element, narration italic with
  no border and `overflow-y: auto`, all icon strokes 1.5.
- Fixed during the check:
  - GM slider values overflowed their panel.
  - The missing-value dash looked like an underscore; it's now "n/a".
  - The map placeholder border was dashed; it's now solid as briefed.

Tests: 211 passing (component tests in jsdom with scripted dice and fixture data, plus ENG-16). `npm run check` and
`npm run build` are green.

Features flipped: **ENG-16, UI-03 → passing**; added and passing: **UI-07**. UI-02, UI-04 and UI-05 were rebuilt
and pass again. UI-01 stays failing (BT-1 rows, ENG-17). Features: 26 / 58 passing.

Known gaps:
- No saves yet (PLAT-02): the character, dice history and log reset on reload.
- The player/GM switch is not access control.
- Hits and PP on the sheet don't change from play yet (ENG-18).

## 2026-12-11 — Session 8b: save/load persistence (PLAT-02, PLAT-03, PLAT-04, PLAT-08)

The Session 8 data brief is on hold (no source scans in the session; nothing was invented). This session adds saves.

What changed:
- **`campaigns/` (new):**
  - SQLite (`@sqlite.org/sqlite-wasm` 3.55) in a Web Worker on the OPFS `opfs-sahpool` VFS.
  - Schema v1 with the briefed tables `campaigns`, `characters`, `game_state` and `dice_audit`. Added columns:
    - `campaigns.personality_json` and `updated_at`: custom slider settings and "last played".
    - `characters.hits_taken`, `max_hits`, `max_pp`, `race`, `profession`.
    - `hp_current` is a generated column (`max_hits − hits_taken`), because the engine's character tracks hits taken.
    - `level` is cached from `levelForExperience`.
    - `dice_audit.purpose`, `character_id`, `player_visible`, `log_entry_id`, `seq`.
  - `npc_states_json` is stored as `[]` until NPCs have state.
  - Migration runner with `PRAGMA user_version` (PLAT-03).
  - `.sqlite` export/import, one campaign per file (PLAT-04).
  - JSON backup in format `merp-ai-gm-campaign` v1.
  - Every saved, loaded or imported campaign is validated. Engine results are replayed through the engine, so a
    hand-edited result is rejected. Imported `.sqlite` files with triggers, views or foreign tables are refused, and
    imports never overwrite an existing campaign.
- **Engine:** `verifyEngineResult` moved from `api/_lib/verify-engine-result.ts` to `engine/verify-result.ts`
  (logic unchanged; `/api/narrate` imports it from the engine). Save loading needs the same replay check, and the
  browser bundle must not import `api/`. No other engine or controller logic changed.
- **UI:**
  - On start the app loads the only campaign, creates one on first visit, or shows a campaign selector when
    several exist.
  - Campaign bar: rename, save status, Campaigns…, Dice audit, Export JSON, Export .sqlite, Import.
  - Autosave: immediately after an action is resolved, a narration settles or a die is rolled. Scene, GM slider,
    sheet and name edits save after a 0.5 s pause and when the tab is hidden.
  - Log entries now record the personality and location used, so directives are recomputed on load exactly as
    first shown.
- **Dice audit inspector (PLAT-08, new feature):**
  - GM view: any campaign's `dice_audit`, with numbers.
  - Player view: the open campaign only. Own rolls are always listed, but numbers show only when the GM's
    fairness was above 0.8 at the time. Other actors' rolls (including GM free rolls) show only when visible.
  - The brief said "player view can only see own rolls unless fairness > 0.8". Showing the numbers of the player's
    own rolls under a fairness-0.8 GM would contradict the Session 5 decision (the Chronicler keeps rolls GM-only)
    and the combat log, so numbers stay hidden. **Needs the user's confirmation.**
- **Config:**
  - CSP adds `'wasm-unsafe-eval'` and `worker-src 'self'`.
  - Vite excludes sqlite-wasm from pre-bundling and builds workers as ES modules.
  - ESLint gets a `campaigns/` boundary block.

Checks:
- `npm run check`: 23 files, 237 tests.
  - `campaigns/store.test.ts`: round trip, reopen from bytes, migrations, export/import, tampering.
  - `ui/src/persistence.test.tsx`: the app on a real in-memory SQLite store. Covers reload, selector, autosave,
    save errors, audit views and export/import.
- `npm run build` is green.
- Chromium against `npm run dev`:
  - Set Hardnosed, changed the location, rolled a maneuver and a d100, then reloaded. The log entry, location,
    preset, roll history, narration and audit rows (2) all came back. No console errors.
  - A second tab fell back to memory and showed the warning. sqlite-wasm logs one console error there by itself.
- Chromium against `npm run preview`, the production build under the CSP:
  - A rename survived a reload.
  - `.sqlite` and JSON downloads worked.
  - Importing the `.sqlite` added "(imported)".
  - The selector appeared on the next start.
  - No console errors.
- Screenshots: [GM view with saves](docs/screenshots/session-8b-gm-view.png),
  [campaign selector](docs/screenshots/session-8b-campaign-selector.png).

Features flipped: **PLAT-02, PLAT-03, PLAT-04 → passing**; added and passing: **PLAT-08**. Features: 30 / 59 passing.

Known gaps:
- Only one schema version ships; the upgrade path is proven with a test-only v2 migration.
- Level-ups can't happen in the UI yet (EP isn't editable and no EP awards exist), so "save on level up" is
  covered only by the general sheet autosave.
- The game is single-tab: a second tab runs unsaved.
- A narration still pending at reload is lost; its log entry is kept.
- There is no campaign delete in the UI (the store supports it).

## 2026-12-11 — Session 8c: first results from the outside data request (no features flipped)

Input: a research summary from an outside helper (DeepSeek) answering `docs/MISSING-DATA-AND-COMPONENTS.md`.
It was built from web searches (wiki summaries, forums, VTT character sheets), not from the rulebook, and gives
no page numbers. Under the data-provenance rule, nothing from it can make a feature pass. What was used:

- **ENG-02 (open-ended rolls):** added `resolveOpenEnded` and `rollOpenEnded` (`engine/dice.ts`), pure functions
  with injected rolls and the thresholds as parameters, plus `OPEN_ENDED_THRESHOLDS` (96 / 05, marked unverified)
  in `engine/rules.ts`.
  - The sources disagree: high from 96 or from 95; low up to 05 or, in one quote, up to 04.
  - Not wired into any resolution yet, so no game result changes.
  - Tests: `engine/open-ended.test.ts`.
- **DATA-05:** 32 more spell list names, for 40 in all, all `verified: false`, with no spells.
  - Sources mix the 1986 and 1993 editions.
- **DATA-11:** the sample character now has six stats, ST AG CO IG IT PR. "Ap" was dropped, following a quoted
  rulebook line that MERP has six stats. This is a player's sheet entry, not rules data.
- **DATA-10:** recorded two leads in `data/experience.json` notes:
  - The kill-point table is a matrix by character and opponent level.
  - Travel EP has civilized and sea/air cases.
  - No values were added. The summary called the kill table "fully confirmed" but supplied only three example
    cells.

Not used:
- The suggested critical EP values (A=100 … E=500): the summary itself calls them a GM house rule.
- "1 EP per hit is confirmed by community practice": that is not a source.
- The OCR'd *Creatures of Middle-earth* lines: unreadable without the book.

Tests: 243 passing (`npm run check` green). Features: still 30 / 59 passing.

Still needed from the books (unchanged): every table row (AT, CT, FT, BT-1), weapons, the resistance roll table,
the maneuver tables, all spells, the EP award values, races, professions, the rank progression, creatures, and page
numbers for everything above.
