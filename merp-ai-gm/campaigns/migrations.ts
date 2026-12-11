import type { SqlDatabase } from './sql';

/**
 * PLAT-03: versioned schema migrations. The database's version lives in `PRAGMA user_version`.
 * Each migration runs in its own transaction together with the version bump, so a failed
 * migration leaves the database exactly as it was. Never edit a shipped migration: add a new one.
 */
export interface Migration {
  readonly version: number;
  readonly description: string;
  readonly sql: string;
}

export const MIGRATIONS: readonly Migration[] = [
  {
    version: 1,
    description: 'Campaigns, characters, game state and the dice audit log',
    sql: `
      CREATE TABLE campaigns (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        -- The preset the GM personality matches ('rules-lawyer', 'physics-bender', 'chronicler') or 'custom'.
        gm_preset TEXT NOT NULL,
        -- The full six-trait vector, so custom slider settings survive.
        personality_json TEXT NOT NULL
      );
      CREATE TABLE characters (
        id TEXT NOT NULL,
        campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
        sort_order INTEGER NOT NULL,
        name TEXT NOT NULL,
        race TEXT NOT NULL,
        profession TEXT NOT NULL,
        stats_json TEXT NOT NULL,
        skills_json TEXT NOT NULL,
        -- MERP counts hits taken against a maximum; hp_current is derived so the two can't disagree.
        hits_taken INTEGER NOT NULL,
        max_hits INTEGER NOT NULL,
        hp_current INTEGER GENERATED ALWAYS AS (max_hits - hits_taken) VIRTUAL,
        pp_current INTEGER NOT NULL,
        max_pp INTEGER NOT NULL,
        equipment_json TEXT NOT NULL,
        spell_lists_json TEXT NOT NULL,
        ep_total INTEGER NOT NULL,
        -- Cached from the engine's levelForExperience(ep_total) at save time; ep_total is the source.
        level INTEGER NOT NULL,
        PRIMARY KEY (campaign_id, id)
      );
      CREATE TABLE game_state (
        campaign_id TEXT PRIMARY KEY REFERENCES campaigns(id) ON DELETE CASCADE,
        current_scene_json TEXT NOT NULL,
        combat_log_json TEXT NOT NULL,
        narration_log_json TEXT NOT NULL,
        npc_states_json TEXT NOT NULL
      );
      CREATE TABLE dice_audit (
        id TEXT NOT NULL,
        campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
        timestamp TEXT NOT NULL,
        actor TEXT NOT NULL,
        -- The player character that rolled, or NULL for the GM's free rolls.
        character_id TEXT,
        purpose TEXT NOT NULL,
        roll INTEGER NOT NULL,
        modifier INTEGER NOT NULL,
        total INTEGER NOT NULL,
        table_used TEXT,
        result_summary TEXT NOT NULL,
        -- Fairness > 0.8 when the roll was made: players may see its numbers.
        player_visible INTEGER NOT NULL CHECK (player_visible IN (0, 1)),
        -- The combat log entry the roll belongs to, or NULL for a free roll.
        log_entry_id TEXT,
        seq INTEGER NOT NULL,
        PRIMARY KEY (campaign_id, id)
      );
      CREATE INDEX dice_audit_by_time ON dice_audit (campaign_id, seq);
    `,
  },
];

export const LATEST_SCHEMA_VERSION = MIGRATIONS.reduce((max, m) => Math.max(max, m.version), 0);

export class MigrationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MigrationError';
  }
}

export function schemaVersion(db: SqlDatabase): number {
  const value = db.select('PRAGMA user_version')[0]?.['user_version'];
  return typeof value === 'number' ? value : 0;
}

/** Upgrade `db` to the newest version in `migrations`. Returns the versions applied, oldest first. */
export function migrate(db: SqlDatabase, migrations: readonly Migration[] = MIGRATIONS): number[] {
  const ordered = [...migrations].sort((a, b) => a.version - b.version);
  ordered.forEach((m, i) => {
    if (m.version !== i + 1) throw new MigrationError(`Migrations must be numbered 1, 2, 3…; found ${String(m.version)} at position ${String(i + 1)}.`);
  });
  const latest = ordered.length;
  const current = schemaVersion(db);
  if (current > latest) {
    throw new MigrationError(`This save was written by a newer version of the game (schema ${String(current)}; this version knows ${String(latest)}).`);
  }
  const applied: number[] = [];
  for (const m of ordered.slice(current)) {
    try {
      db.transaction(() => {
        db.exec(m.sql);
        db.exec(`PRAGMA user_version = ${String(m.version)}`);
      });
    } catch (error: unknown) {
      throw new MigrationError(`Migration ${String(m.version)} (${m.description}) failed: ${error instanceof Error ? error.message : String(error)}`);
    }
    applied.push(m.version);
  }
  return applied;
}
