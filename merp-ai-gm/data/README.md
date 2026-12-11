# /data — MERP rules data (JSON)

One JSON file per table family. The engine imports and validates each file when it loads
(`engine/game-data.ts`); malformed data fails fast with `INVALID_TABLE_DATA` and the JSON path.

| File | Contents | Validator | Feature |
|---|---|---|---|
| `attack-tables.json` | AT-1, AT-3, AT-5 headers (of AT-1 … AT-9); **rows TODO** | `engine/tables/attack-table.ts` | DATA-01 |
| `critical-tables.json` | Severity modifiers + CT-1, CT-2, CT-3 headers (of CT-1 … CT-11); **rows TODO** | `engine/tables/critical-table.ts` | DATA-02 |
| `weapons.json` | Weapon → attack table, critical table, fumble range + fumble table; **entries TODO** | `engine/tables/weapons.ts` | DATA-07 |
| `spell-lists.json` | 6 categories + 8 list headers; **spells TODO** | `engine/tables/spell-lists.ts` | DATA-05 |
| `creatures.json` | Creature schema; **creatures TODO** | `engine/tables/creatures.ts` | DATA-06 |
| `experience.json` | EP award tables (critical, kill, maneuver, spell); **all null/TODO** | `engine/tables/experience-awards.ts` | DATA-10 |
| `fumble-tables.json` | FT-1 … FT-4 headers (names unconfirmed); **rows TODO** | `engine/tables/critical-table.ts` (`parseFumbleTables`) | DATA-03 |
| `bonus-tables.json` | BT-1 stat bonus header; **rows TODO** | `engine/tables/bonus-table.ts` | DATA-04 |

Each file's `notes` field documents its row schema.

Rule constants that come from session briefs rather than tables (spell learning %, PP cost, rest hours, maneuver
difficulty modifiers and threshold, level thresholds, hit/travel EP) live in `engine/rules.ts`.

Source books:
- Put rulebook scans or PDFs in `merp-ai-gm/sources/`. That folder is git-ignored, so the books themselves are
  never committed or pushed; only the transcribed tables here are. Cite the book and page in each entry.

Rules:
- Every table/entry carries `source` (`book`, `table`, `page`) plus `verified` and `complete` flags.
- Values are transcribed from the books, never invented. Unverified data keeps its feature `failing`.
- Ranges are inclusive. `min: null` means "and below" (first row only); `max: null` means "and above" (last row only).
- Rows may have gaps until `complete` is true. A lookup into a gap returns `TABLE_ROW_MISSING`; the engine never guesses.
- Test numbers live in `engine/test-fixtures.ts`. They are synthetic and must never be copied here.
