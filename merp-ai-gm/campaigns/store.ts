import { levelForExperience } from '../engine';
import { migrate, MIGRATIONS, type Migration } from './migrations';
import {
  diceAuditRows, parseCampaignSnapshot, presetIdOf, SnapshotError,
  type CampaignSnapshot, type CampaignSummary, type DiceAuditRow, type FreeRoll,
} from './snapshot';
import type { SqlDatabase, SqlRow } from './sql';

export class CampaignNotFoundError extends Error {
  constructor(id: string) {
    super(`No campaign with id "${id}".`);
    this.name = 'CampaignNotFoundError';
  }
}

function str(row: SqlRow, key: string): string {
  const v = row[key];
  if (typeof v !== 'string') throw new SnapshotError(`database column ${key}: expected text`);
  return v;
}

function num(row: SqlRow, key: string): number {
  const v = row[key];
  if (typeof v !== 'number') throw new SnapshotError(`database column ${key}: expected a number`);
  return v;
}

function json(row: SqlRow, key: string): unknown {
  try {
    return JSON.parse(str(row, key));
  } catch (error: unknown) {
    if (error instanceof SnapshotError) throw error;
    throw new SnapshotError(`database column ${key}: not valid JSON`);
  }
}

function toAuditRow(row: SqlRow): DiceAuditRow {
  const nullableText = (key: string): string | null => (row[key] === null ? null : str(row, key));
  return {
    id: str(row, 'id'), campaignId: str(row, 'campaign_id'), timestamp: str(row, 'timestamp'), actor: str(row, 'actor'),
    characterId: nullableText('character_id'), purpose: str(row, 'purpose'),
    roll: num(row, 'roll'), modifier: num(row, 'modifier'), total: num(row, 'total'),
    tableUsed: nullableText('table_used'), resultSummary: str(row, 'result_summary'),
    playerVisible: num(row, 'player_visible') === 1, logEntryId: nullableText('log_entry_id'),
  };
}

/**
 * PLAT-02: campaigns in SQLite. Every save writes the whole campaign in one transaction, so a save
 * either lands completely or not at all. Snapshots are validated on the way in and on the way out.
 */
export class CampaignStore {
  readonly db: SqlDatabase;

  constructor(db: SqlDatabase, migrations: readonly Migration[] = MIGRATIONS) {
    this.db = db;
    migrate(db, migrations);
  }

  list(): CampaignSummary[] {
    const names = new Map<string, string[]>();
    for (const row of this.db.select('SELECT campaign_id, name FROM characters ORDER BY campaign_id, sort_order')) {
      const key = str(row, 'campaign_id');
      names.set(key, [...(names.get(key) ?? []), str(row, 'name')]);
    }
    return this.db.select('SELECT id, name, created_at, updated_at, gm_preset FROM campaigns ORDER BY updated_at DESC, name').map((row) => ({
      id: str(row, 'id'), name: str(row, 'name'), createdAt: str(row, 'created_at'), updatedAt: str(row, 'updated_at'),
      gmPreset: str(row, 'gm_preset'), characterNames: names.get(str(row, 'id')) ?? [],
    }));
  }

  has(id: string): boolean {
    return this.db.select('SELECT 1 AS found FROM campaigns WHERE id = ?', [id]).length > 0;
  }

  load(id: string): CampaignSnapshot {
    const campaign = this.db.select('SELECT * FROM campaigns WHERE id = ?', [id])[0];
    if (campaign === undefined) throw new CampaignNotFoundError(id);
    const state = this.db.select('SELECT * FROM game_state WHERE campaign_id = ?', [id])[0];
    if (state === undefined) throw new SnapshotError(`campaign ${id}: game_state row is missing`);
    const characters = this.db.select('SELECT * FROM characters WHERE campaign_id = ? ORDER BY sort_order', [id]).map((row) => ({
      schemaVersion: 1,
      id: str(row, 'id'), name: str(row, 'name'), race: str(row, 'race'), profession: str(row, 'profession'),
      stats: json(row, 'stats_json'), skills: json(row, 'skills_json'), spellListsKnown: json(row, 'spell_lists_json'),
      experiencePoints: num(row, 'ep_total'), hitsTaken: num(row, 'hits_taken'), maxHits: num(row, 'max_hits'),
      currentPP: num(row, 'pp_current'), maxPP: num(row, 'max_pp'), equipment: json(row, 'equipment_json'),
    }));
    const freeRolls: FreeRoll[] = this.db
      .select("SELECT id, timestamp, roll, modifier, total FROM dice_audit WHERE campaign_id = ? AND purpose = 'free-roll' ORDER BY seq", [id])
      .map((row) => ({ id: str(row, 'id'), at: str(row, 'timestamp'), roll: num(row, 'roll'), modifier: num(row, 'modifier'), total: num(row, 'total') }));
    return parseCampaignSnapshot({
      id, name: str(campaign, 'name'), createdAt: str(campaign, 'created_at'), updatedAt: str(campaign, 'updated_at'),
      personality: json(campaign, 'personality_json'),
      characters,
      scene: json(state, 'current_scene_json'),
      combatLog: json(state, 'combat_log_json'),
      narrations: json(state, 'narration_log_json'),
      freeRolls,
    }, `campaign ${id}`);
  }

  /** Validate and write the whole campaign. Dice audit rows are append-only: existing rows are kept as written. */
  save(snapshot: CampaignSnapshot): void {
    const s = parseCampaignSnapshot(snapshot);
    const audit = diceAuditRows(s);
    this.db.transaction(() => {
      this.db.exec(
        `INSERT INTO campaigns (id, name, created_at, updated_at, gm_preset, personality_json) VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET name = excluded.name, updated_at = excluded.updated_at,
           gm_preset = excluded.gm_preset, personality_json = excluded.personality_json`,
        [s.id, s.name, s.createdAt, s.updatedAt, presetIdOf(s.personality), JSON.stringify(s.personality)],
      );
      this.db.exec('DELETE FROM characters WHERE campaign_id = ?', [s.id]);
      s.characters.forEach((c, i) => {
        this.db.exec(
          `INSERT INTO characters (id, campaign_id, sort_order, name, race, profession, stats_json, skills_json, hits_taken, max_hits,
             pp_current, max_pp, equipment_json, spell_lists_json, ep_total, level)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [c.id, s.id, i, c.name, c.race, c.profession, JSON.stringify(c.stats), JSON.stringify(c.skills), c.hitsTaken, c.maxHits,
            c.currentPP, c.maxPP, JSON.stringify(c.equipment), JSON.stringify(c.spellListsKnown), c.experiencePoints,
            levelForExperience(c.experiencePoints).level],
        );
      });
      this.db.exec(
        `INSERT INTO game_state (campaign_id, current_scene_json, combat_log_json, narration_log_json, npc_states_json) VALUES (?, ?, ?, ?, '[]')
         ON CONFLICT(campaign_id) DO UPDATE SET current_scene_json = excluded.current_scene_json,
           combat_log_json = excluded.combat_log_json, narration_log_json = excluded.narration_log_json`,
        [s.id, JSON.stringify(s.scene), JSON.stringify(s.combatLog), JSON.stringify(s.narrations)],
      );
      const nextSeq = this.db.select('SELECT COALESCE(MAX(seq), 0) AS seq FROM dice_audit WHERE campaign_id = ?', [s.id])[0];
      let seq = nextSeq === undefined ? 0 : num(nextSeq, 'seq');
      for (const r of audit) {
        seq += 1;
        this.db.exec(
          `INSERT INTO dice_audit (id, campaign_id, timestamp, actor, character_id, purpose, roll, modifier, total, table_used,
             result_summary, player_visible, log_entry_id, seq)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(campaign_id, id) DO NOTHING`,
          [r.id, r.campaignId, r.timestamp, r.actor, r.characterId, r.purpose, r.roll, r.modifier, r.total, r.tableUsed,
            r.resultSummary, r.playerVisible ? 1 : 0, r.logEntryId, seq],
        );
      }
    });
  }

  delete(id: string): void {
    this.db.transaction(() => {
      this.db.exec('DELETE FROM campaigns WHERE id = ?', [id]);
    });
  }

  /** The dice audit log of one campaign, in the order the rolls were saved. */
  diceAudit(campaignId: string): DiceAuditRow[] {
    if (!this.has(campaignId)) throw new CampaignNotFoundError(campaignId);
    return this.db.select('SELECT * FROM dice_audit WHERE campaign_id = ? ORDER BY seq', [campaignId]).map(toAuditRow);
  }
}
