# What the MERP AI Gamemaster still needs

Status on 2026-12-11: 30 of 59 features pass. Almost everything still failing is blocked on **rules data
from the books**. Part A is the data request to hand to an outside helper. Part B lists the code still to build.
That code is written in this repo once the data exists, so it is not part of the request.

---

## Read this first: how the data must be supplied

The project rule (CLAUDE.md, "Data provenance") is strict: **every number, row and spell must be transcribed
from the books, never written from memory.** A language model asked for "the MERP attack tables" will produce
tables that look plausible and are partly invented. The engine cannot tell the difference, and players would
get wrong results presented as correct.

So the helper must work **from scans or a PDF of books you own**, and every entry must carry:
- `source.book`: the book title, e.g. `Middle-earth Role Playing, 2nd Edition (ICE)`.
- `source.table`: the table code, e.g. `AT-1`.
- `source.page`: the page number the values were read from.
- `verified: false`. It is set to `true` here only after a spot-check against your scan.
- `complete: true` only when every row of that table is present.

If a value is unreadable or missing in the scan, leave the row out and say so. **Never fill a gap with a guess.**
Gaps are allowed: the engine reports `TABLE_ROW_MISSING` instead of guessing.

Copyright: these tables are ICE's copyrighted material. Keep the repository private while it contains them.

Return each file as JSON in the exact shape described below. These are the existing files in `merp-ai-gm/data/`;
each file's `notes` field repeats its schema. On delivery, the engine's loaders validate every file and reject
any malformed one with the JSON path of the problem.

---

## Progress (2026-12-11, after the first outside answer)

The first answer came from web searches, not the books, so it supplied **leads, not data**. Used so far,
all still unverified:
- Open-ended thresholds 96 / 05: the code is ready, but the sources disagree (95 vs 96, 04 vs 05).
- All 40 spell list names.
- The six stats ST AG CO IG IT PR.
- The kill-point table's shape (a matrix).

Still needed for every item below: **the printed values and a page number.** Web searches cannot supply table
rows. The next request should send the helper the relevant rulebook pages (scans or PDF) and ask it to transcribe
them.

---

## Part A — Data to supply (from the books)

Book abbreviations: **MERP** = *Middle-earth Role Playing, 2nd Edition* (ICE). **CoME** = *Creatures of Middle-earth* (ICE).

### A1. Attack tables AT-1 … AT-9 → `attack-tables.json` (DATA-01; unblocks ENG-04, ENG-07, attacks in the UI)

- All 9 tables. Give each table's **real name as printed**; current placeholders are AT-1 "1-Handed Slashing",
  AT-3 "2-Handed" and AT-5 "Missile".
- Armor columns, in this order: `plate`, `chain`, `rigid-leather`, `soft-leather`, `no-armor`. **If the book's
  columns differ (names, count or order), say so rather than forcing them into this shape.**
- Row: `{ "min": 66, "max": 70, "results": ["0", "2", "4", "5A", "7B"] }`
  - One cell per armor column: the hits, plus a critical letter A–E if the cell has one.
  - Ranges are inclusive, ascending and non-overlapping.
  - `min: null` means "and below" (first row only); `max: null` means "and above" (last row only).
- Also needed: how the table treats very high and very low totals (the maximum result row) and any printed notes.

### A2. Critical tables CT-1 … CT-11 → `critical-tables.json` (DATA-02; unblocks ENG-05, ENG-18)

- All 11 tables, with real names. Current placeholders: CT-1 Crush, CT-2 Slash, CT-3 Puncture.
- **Confirm how the severity letter is applied.** The file currently assumes a single column with a roll modifier
  (A −20, B −10, C 0, D +10, E +20). That value came from a brief and has not been checked. If the book instead
  prints one column per severity, say so and transcribe it that way.
- Row: `{ "min", "max", "description", "effects" }`. `effects` may contain only these fields (omit any that don't apply):
  - `extraHits`
  - `bleedingPerRound`
  - `stunRounds`
  - `stunNoParryRounds`
  - `mustParryRounds`
  - `activityPenalty` (a number ≤ 0)
  - `attackerBonus`
  - `incapacitated`, `unconscious`
  - `deathInRounds`: `0` means instant death; leave it out if there is no death.

  If the book has an effect that doesn't fit these fields, list it separately; don't squeeze it in.
- Include the special tables (e.g. large/super-large creature criticals, if MERP 2nd Ed. has them), with their codes.

### A3. Fumble tables FT-1 … FT-4 → `fumble-tables.json` (DATA-03; unblocks ENG-06)

- All 4 tables: **names**, every row, and the same `effects` fields as above (`extraHits` = hits the fumbler takes).
- Confirm the lookup method: plain d100, or columns by weapon type, or modifiers?

### A4. Stat bonus table BT-1 → `bonus-tables.json` (DATA-04; unblocks ENG-14, ENG-17, UI-01)

- Every row: `{ "min", "max", "bonus" }`.
- If BT-1 has more columns (e.g. power-point multipliers or development points), include them and name them.

### A5. Weapons → `weapons.json` (DATA-07; unblocks attacks)

- For every weapon in the rulebook's weapon table:
  - `{ "id", "name", "attackTableId", "criticalTableId", "fumbleMax", "fumbleTableId", "verified", "source" }`
  - `fumbleMax`: unmodified attack rolls at or below this number are fumbles.
  - Add any other printed columns (range modifiers, weight, notes) as extra fields, and say they were added.

### A6. Resistance roll table → new file `resistance-table.json` (DATA-08; unblocks ENG-20, spells)

- The full grid: attack level (columns) × target level (rows) → the number needed to resist.
- Plus the RR modifiers listed in the rules (realm or stat bonuses), with page citations.

### A7. Maneuver tables → new file `maneuver-tables.json` (DATA-09; unblocks ENG-10, ENG-11)

- Static maneuver table (result bands) and moving maneuver table (result bands or percentages).
- Confirm or correct the difficulty modifiers currently in the engine, which came from a brief:
  - Routine +30, Easy +20, Light +10, Medium 0, Hard −10, Very Hard −20, Extremely Hard −30.
  - Success means a total **above 100**.

### A8. Open-ended rolls (ENG-02)

- The exact open-ended rule: which rolls trigger a high reroll and which a low one (e.g. 96–100 / 01–05?), and
  how the extra rolls are added or subtracted, with a page number.

### A9. Spell lists → `spell-lists.json` (DATA-05; unblocks spell casting, ENG-09)

- Every list's **name** in Open Essence, Open Channeling, and the Mage, Animist, Ranger and Bard base lists.
- Lists already named (still to be checked):
  - Mage: Fire Law, Ice Law, Earth Law.
  - Animist: Blood Ways, Bone/Muscle Ways, Organ Ways.
  - Ranger: Path Mastery, Moving Ways.
- For each spell: `{ "id", "name", "level" }`, plus the printed area of effect, duration, range and type, and a
  short description *in the helper's own words* (not copied text).
- Confirm or correct three values the engine took from a brief:
  - PP cost = 1 PP per spell level.
  - Spell-list learning = 20% per rank.
  - Full PP recovery after 8 hours' rest.

### A10. Experience awards → `experience.json` (DATA-10; unblocks ENG-12)

- `criticalPoints`: EP per critical severity, `{ "A": n, … "E": n }`.
- `killPoints`: EP by the victim's level, as `[{ "min", "max", "points" }]`.
- `maneuverPoints`: EP by difficulty, `{ "routine": n, … "extremely-hard": n }`.
- `spellPoints`: EP by spell level, as `[{ "min", "max", "points" }]`.
- Confirm or correct these values from the brief:
  - Level thresholds: 10,000 EP for level 1, then 20k, 30k, 40k, 50k, 70k, 90k, 110k, 130k and 150k for level 10.
  - The thresholds for levels above 10.
  - 1 EP per hit taken.
  - Travel EP of 1, 2 or 3 per mile.

### A11. Character creation → new file `character-creation.json` (DATA-11; unblocks ENG-17, UI-01)

- **Stat names and abbreviations** as printed on the character record sheet. The sample character uses
  St/Ag/Co/Ig/It/Pr/Ap, which hasn't been checked.
- **Races**: stat modifiers, resistance-roll modifiers, background options and any hit-dice or endurance notes.
- **Professions**: prime stats, realm, and skill development or rank costs.
- **Skill list**: every skill and its governing stat.
- **Skill rank bonus progression**: bonus per rank (e.g. ranks 1–10 versus 11+).
- **How OB, DB, maximum hits and maximum power points are calculated**, step by step, with page numbers.
- **Combat round sequence** (ENG-19): the phases of a round, initiative, and how bleeding, stun and the death
  countdown tick each round.

### A12. Creatures → `creatures.json` (DATA-06; from CoME)

- At least 20 creatures. For each:
  - `{ "id", "name", "level", "hits", "armorType", "db", "attacks": [{ "name", "ob", "attackTableId", "notes" }], "notes", "verified", "source" }`
  - `armorType` must be one of the five armor columns, and `attackTableId` one of AT-1 … AT-9.
- Add movement, size and critical-type modifiers as extra fields if they are printed.

**Priority order** (what unblocks the most play soonest):
1. A4 BT-1, A1 attack tables, A2 critical tables and A5 weapons: these four give real attacks.
2. A3 fumbles, then A8 open-ended rolls.
3. A11 character creation, then A7 maneuver tables.
4. A9 spells, A6 resistance rolls and A10 experience.
5. A12 creatures.

---

## Part B — Code still to build in this repo (not part of the request)

Built here, with tests, as the data above arrives.

| Feature | Component | Waits on |
|---|---|---|
| ENG-02 | Open-ended d100 rolls, each sub-roll audited | A8 |
| ENG-04 / 05 / 06 | Attack, critical and fumble lookups (code done; needs real rows to pass) | A1, A2, A3 |
| ENG-07 | Full combat resolution against real tables | A1, A2, A5 |
| ENG-09 | Spell failure and resistance rolls on casting | A6, A9 |
| ENG-10 / 11 | Static and moving maneuver tables (code currently uses the brief's threshold) | A7 |
| ENG-12 | Experience calculation for criticals, kills, maneuvers and spells | A10 |
| ENG-14 | Stat bonus lookup (code done; needs rows) | A4 |
| ENG-17 | Derived values: stat and skill bonuses, OB/DB, maximum hits and PP | A4, A11 |
| ENG-18 | Apply hits, bleeding, stun and death to combatants | A2 |
| ENG-19 | Combat rounds and turn order | A11 (round sequence) |
| ENG-20 | Resistance rolls | A6 |
| UI-01 | Full character sheet: bonuses, OB/DB | A4, A11 |
| UI-06 | Game loop with attacks and casting, and state updates | A1–A5, ENG-18 |
| PLAT-01 | One typed client for every `/api/*` route | nothing (can do now) |
| PLAT-05 | Vercel production deploy and `/api/health` check | your Vercel project and `OPENAI_API_KEY` |

Smaller gaps from earlier sessions:
- Campaign delete button.
- Multi-tab saves.
- Narration run against the live OpenAI API (needs the key).
- A decision on whether players see the numbers on their own rolls when the GM's fairness is 0.8 or below.
