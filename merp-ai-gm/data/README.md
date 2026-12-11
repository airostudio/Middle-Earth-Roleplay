# /data — MERP rules data (JSON)

One JSON file per table family. The engine imports and validates each file when it loads
(`engine/game-data.ts`); malformed data fails fast with `INVALID_TABLE_DATA` and the JSON path.

| File | Contents | Validator | Feature |
|---|---|---|---|
| `attack-tables.json` | AT-1, AT-3, AT-5 headers (of AT-1 … AT-9); **rows TODO** | `engine/tables/attack-table.ts` | DATA-01 |
| `critical-tables.json` | Severity modifiers + CT-1, CT-2, CT-3 headers (of CT-1 … CT-11); **rows TODO** | `engine/tables/critical-table.ts` | DATA-02 |
| `weapons.json` | Weapon → attack table + critical table; **entries TODO** | `engine/tables/weapons.ts` | DATA-07 |
| `fumble-tables.json` (planned) | FT-1 … FT-4 | — | DATA-03 |
| `bonus-tables.json` (planned) | BT-1 stat bonuses | — | DATA-04 |
| `spell-lists.json` (planned) | Open Essence, Open Channeling, Mage, Animist, Ranger, Bard | — | DATA-05 |
| `creatures.json` (planned) | *Creatures of Middle-earth* statistics | — | DATA-06 |

Each file's `notes` field documents its row schema.

Rules:
- Every table/entry carries `source` (`book`, `table`, `page`) plus `verified` and `complete` flags.
- Values are transcribed from the books, never invented. Unverified data keeps its feature `failing`.
- Ranges are inclusive. `min: null` means "and below" (first row only); `max: null` means "and above" (last row only).
- Rows may have gaps until `complete` is true. A lookup into a gap returns `TABLE_ROW_MISSING`; the engine never guesses.
- Test numbers live in `engine/test-fixtures.ts`. They are synthetic and must never be copied here.
