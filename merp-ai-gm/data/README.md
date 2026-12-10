# /data — MERP table data (JSON)

| Folder | Contents | Feature |
|---|---|---|
| `attack-tables/` | AT-1 … AT-9 | DATA-01 |
| `critical-tables/` | CT-1 … CT-11 | DATA-02 |
| `fumble-tables/` | FT-1 … FT-4 | DATA-03 |
| `bonus-tables/` (create when needed) | BT-1 stat bonuses | DATA-04 |
| `spell-lists/` | Open Essence, Open Channeling, Mage, Animist, Ranger, Bard | DATA-05 |
| `creatures/` | *Creatures of Middle-earth* statistics | DATA-06 |

Rules:
- Every file carries a `source` field (book, table ID, page).
- Values are transcribed from the books, never invented. Unverified data keeps its feature `failing`.
- The engine validates each file's shape at load time (ENG-15). Define the TypeScript type and guard in
  `engine/` before or alongside the first JSON file of each kind.

Empty until a data session populates it.
