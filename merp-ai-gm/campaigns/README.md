# /campaigns — save-game persistence (browser)

Saves campaigns (characters, GM personality, scene, combat log, narration log and the dice audit log) in the
player's browser. Persistence wraps the app's state; it never computes rules.

| File | What it does |
|---|---|
| `worker.ts` | The Web Worker. Opens SQLite (`@sqlite.org/sqlite-wasm`) on the OPFS `opfs-sahpool` VFS (no COOP/COEP headers needed). Falls back to an in-memory database, with a warning, if OPFS can't be opened (e.g. the game is open in another tab). |
| `client.ts` | `CampaignPersistence`, the typed postMessage client the UI uses. |
| `protocol.ts` | Request/reply types and `handleRequest`, the worker's logic (tests call it directly). `.sqlite` and JSON import/export live here. |
| `store.ts` | `CampaignStore`: list, load, save (one transaction per save), delete, dice audit. |
| `migrations.ts` | Versioned schema (`PRAGMA user_version`), one transaction per migration (PLAT-03). |
| `snapshot.ts` | The saved shape (`CampaignSnapshot`), its validator, the dice-audit derivation, the player's audit view and the JSON backup format. |
| `sql.ts` | A small `SqlDatabase` interface over sqlite-wasm, plus opening a `.sqlite` file from bytes. |
| `test-support.ts` | Test helpers: the same SQLite build loaded in Node, sample campaigns, a direct (no-worker) persistence. |

## Schema (version 1)

- `campaigns (id, name, created_at, updated_at, gm_preset, personality_json)`
- `characters (id, campaign_id, sort_order, name, race, profession, stats_json, skills_json, hits_taken, max_hits,
  hp_current [generated: max_hits − hits_taken], pp_current, max_pp, equipment_json, spell_lists_json, ep_total, level)`
  - `level` is cached from the engine's `levelForExperience(ep_total)`.
- `game_state (campaign_id, current_scene_json, combat_log_json, narration_log_json, npc_states_json)`
  - `npc_states_json` is reserved (always `[]`) until NPCs have state.
- `dice_audit (id, campaign_id, timestamp, actor, character_id, purpose, roll, modifier, total, table_used,
  result_summary, player_visible, log_entry_id, seq)`
  - One row per roll the engine consumed (from each result's audit trail) plus the GM's free rolls. Append-only.

Combat log entries store the engine result plus the personality and location in force at the time. Directives are
recomputed with `processEngineResult` on load, so a loaded log shows what it showed when it was written. Every
engine result is replayed through the engine (`verifyEngineResult`) when saved, loaded or imported.

## Backups

Saves live per browser and site origin; clearing site data deletes them. Use **Export .sqlite** (one campaign per
file, importable after migrations) or **Export JSON** (format `merp-ai-gm-campaign`, version 1). Imports never
overwrite: a campaign whose id is taken is added as a copy.
