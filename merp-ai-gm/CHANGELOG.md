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
