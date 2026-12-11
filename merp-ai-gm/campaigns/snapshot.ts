import { parseCharacter, verifyEngineResult, type Character, type EngineResult, type RollAuditEntry } from '../engine';
import { isNarrationResponse, parsePersonality, PRESETS, PERSONALITY_TRAITS, processEngineResult, type NarrationResponse, type PersonalityVector } from '../gm-controller';

/**
 * A campaign's saved state: exactly what the app holds in memory, in plain JSON.
 * Persistence wraps this state; it never computes rules. Directives are not stored: they are
 * recomputed from the engine result and the personality in force when the action was taken,
 * with the same controller call the app uses, so a save can't disagree with the controller.
 */
export interface SceneState {
  readonly location: string;
  /** Comma-separated, as the GM typed it. */
  readonly npcs: string;
}

export interface StoredLogEntry {
  readonly id: string;
  /** ISO 8601 wall-clock time of the action. */
  readonly at: string;
  readonly actor: string;
  /** The player character who acted, if any. */
  readonly characterId: string | null;
  readonly action: string;
  /** Scene location when the action was taken (the controller's `scene` context). */
  readonly location: string;
  /** The GM personality in force when the action was taken. */
  readonly personality: PersonalityVector;
  readonly engineResult: EngineResult;
}

export type StoredNarration =
  | { readonly id: string; readonly state: 'done'; readonly narration: NarrationResponse }
  | { readonly id: string; readonly state: 'failed'; readonly error: string };

/** A GM free roll from the dice roller (UI-03). */
export interface FreeRoll {
  readonly id: string;
  readonly at: string;
  readonly roll: number;
  readonly modifier: number;
  readonly total: number;
}

export interface CampaignSnapshot {
  readonly id: string;
  readonly name: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly personality: PersonalityVector;
  /** At least one. The app plays the first. */
  readonly characters: readonly Character[];
  readonly scene: SceneState;
  readonly combatLog: readonly StoredLogEntry[];
  readonly narrations: readonly StoredNarration[];
  readonly freeRolls: readonly FreeRoll[];
}

export interface CampaignSummary {
  readonly id: string;
  readonly name: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly gmPreset: string;
  readonly characterNames: readonly string[];
}

/** One row of the dice_audit table. */
export interface DiceAuditRow {
  readonly id: string;
  readonly campaignId: string;
  readonly timestamp: string;
  readonly actor: string;
  readonly characterId: string | null;
  readonly purpose: string;
  readonly roll: number;
  readonly modifier: number;
  readonly total: number;
  readonly tableUsed: string | null;
  readonly resultSummary: string;
  readonly playerVisible: boolean;
  readonly logEntryId: string | null;
}

export const SNAPSHOT_LIMITS = {
  nameChars: 80,
  characters: 6,
  logEntries: 5000,
  freeRolls: 5000,
  textChars: 2000,
} as const;

export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

type Obj = { readonly [key: string]: unknown };

function fail(path: string, message: string): never {
  throw new SnapshotError(`${path}: ${message}`);
}

function obj(value: unknown, path: string, keys: readonly string[]): Obj {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return fail(path, 'expected an object');
  const o = value as Obj;
  for (const k of Object.keys(o)) if (!keys.includes(k)) fail(path, `unknown field "${k}"`);
  return o;
}

const ID = /^[A-Za-z0-9_.:-]{1,64}$/;

function id(o: Obj, key: string, path: string): string {
  const v = o[key];
  if (typeof v !== 'string' || !ID.test(v)) return fail(`${path}.${key}`, 'expected an id (letters, digits, _ . : -; at most 64)');
  return v;
}

function text(o: Obj, key: string, path: string, max: number = SNAPSHOT_LIMITS.textChars): string {
  const v = o[key];
  if (typeof v !== 'string') return fail(`${path}.${key}`, 'expected a string');
  if (v.length > max) fail(`${path}.${key}`, `at most ${max} characters`);
  return v;
}

function isoTime(o: Obj, key: string, path: string): string {
  const v = text(o, key, path, 40);
  if (!/^\d{4}-\d{2}-\d{2}T/.test(v) || Number.isNaN(Date.parse(v))) fail(`${path}.${key}`, 'expected an ISO 8601 time');
  return v;
}

function int(o: Obj, key: string, path: string): number {
  const v = o[key];
  if (typeof v !== 'number' || !Number.isInteger(v)) return fail(`${path}.${key}`, 'expected an integer');
  return v;
}

function list(o: Obj, key: string, path: string, max: number): readonly unknown[] {
  const v = o[key];
  if (!Array.isArray(v)) return fail(`${path}.${key}`, 'expected an array');
  if (v.length > max) fail(`${path}.${key}`, `at most ${max} entries`);
  return v as readonly unknown[];
}

function wrap<T>(path: string, run: () => T): T {
  try {
    return run();
  } catch (error: unknown) {
    if (error instanceof SnapshotError) throw error;
    return fail(path, error instanceof Error ? error.message : String(error));
  }
}

function uniqueIds(items: readonly { readonly id: string }[], path: string): void {
  const seen = new Set<string>();
  for (const item of items) {
    if (seen.has(item.id)) fail(path, `duplicate id "${item.id}"`);
    seen.add(item.id);
  }
}

function parseLogEntry(value: unknown, path: string): StoredLogEntry {
  const o = obj(value, path, ['id', 'at', 'actor', 'characterId', 'action', 'location', 'personality', 'engineResult']);
  const characterId = o['characterId'] === null ? null : id(o, 'characterId', path);
  return {
    id: id(o, 'id', path),
    at: isoTime(o, 'at', path),
    actor: text(o, 'actor', path, 60),
    characterId,
    action: text(o, 'action', path, 200),
    location: text(o, 'location', path, 120),
    personality: wrap(`${path}.personality`, () => parsePersonality(o['personality'])),
    // Replays the rolls through the engine: a hand-edited result is rejected, not loaded.
    engineResult: wrap(`${path}.engineResult`, () => verifyEngineResult(o['engineResult'])),
  };
}

function parseNarration(value: unknown, path: string): StoredNarration {
  const o = obj(value, path, ['id', 'state', 'narration', 'error']);
  const itemId = id(o, 'id', path);
  if (o['state'] === 'failed') return { id: itemId, state: 'failed', error: text(o, 'error', path, 500) };
  if (o['state'] !== 'done') return fail(`${path}.state`, 'expected "done" or "failed"');
  const n = obj(o['narration'], `${path}.narration`, ['narrativeText', 'npcDialogue', 'source']);
  if (!isNarrationResponse(n)) return fail(`${path}.narration`, 'malformed narration');
  text(n, 'narrativeText', `${path}.narration`);
  if (n.npcDialogue !== null) text(n, 'npcDialogue', `${path}.narration`);
  return { id: itemId, state: 'done', narration: { narrativeText: n.narrativeText, npcDialogue: n.npcDialogue, source: n.source } };
}

function parseFreeRoll(value: unknown, path: string): FreeRoll {
  const o = obj(value, path, ['id', 'at', 'roll', 'modifier', 'total']);
  const roll = int(o, 'roll', path);
  const modifier = int(o, 'modifier', path);
  const total = int(o, 'total', path);
  if (roll < 1 || roll > 100) fail(`${path}.roll`, 'expected 1–100');
  if (total !== roll + modifier) fail(`${path}.total`, `must equal roll + modifier (${String(roll + modifier)})`);
  return { id: id(o, 'id', path), at: isoTime(o, 'at', path), roll, modifier, total };
}

const SNAPSHOT_KEYS = ['id', 'name', 'createdAt', 'updatedAt', 'personality', 'characters', 'scene', 'combatLog', 'narrations', 'freeRolls'];

/** Validate untrusted campaign data (an import, or a row read back from the database). Throws SnapshotError naming the field. */
export function parseCampaignSnapshot(value: unknown, path = 'campaign'): CampaignSnapshot {
  const o = obj(value, path, SNAPSHOT_KEYS);
  const name = text(o, 'name', path, SNAPSHOT_LIMITS.nameChars);
  if (name.trim() === '') fail(`${path}.name`, 'must not be empty');
  const characters = list(o, 'characters', path, SNAPSHOT_LIMITS.characters).map((c, i) => wrap(`${path}.characters[${i}]`, () => parseCharacter(c, `${path}.characters[${i}]`)));
  if (characters.length === 0) fail(`${path}.characters`, 'at least one character is required');
  uniqueIds(characters, `${path}.characters`);
  const scene = obj(o['scene'], `${path}.scene`, ['location', 'npcs']);
  const combatLog = list(o, 'combatLog', path, SNAPSHOT_LIMITS.logEntries).map((e, i) => parseLogEntry(e, `${path}.combatLog[${i}]`));
  uniqueIds(combatLog, `${path}.combatLog`);
  const narrations = list(o, 'narrations', path, SNAPSHOT_LIMITS.logEntries).map((n, i) => parseNarration(n, `${path}.narrations[${i}]`));
  uniqueIds(narrations, `${path}.narrations`);
  const freeRolls = list(o, 'freeRolls', path, SNAPSHOT_LIMITS.freeRolls).map((r, i) => parseFreeRoll(r, `${path}.freeRolls[${i}]`));
  uniqueIds(freeRolls, `${path}.freeRolls`);
  return {
    id: id(o, 'id', path),
    name,
    createdAt: isoTime(o, 'createdAt', path),
    updatedAt: isoTime(o, 'updatedAt', path),
    personality: wrap(`${path}.personality`, () => parsePersonality(o['personality'])),
    characters,
    scene: { location: text(scene, 'location', `${path}.scene`, 120), npcs: text(scene, 'npcs', `${path}.scene`, 600) },
    combatLog,
    narrations,
    freeRolls,
  };
}

/** The preset id this vector matches exactly, or 'custom'. Stored in campaigns.gm_preset. */
export function presetIdOf(p: PersonalityVector): string {
  return PRESETS.find((preset) => PERSONALITY_TRAITS.every((t) => preset.personality[t] === p[t]))?.id ?? 'custom';
}

function auditOf(r: EngineResult): readonly RollAuditEntry[] {
  return r.kind === 'attack' || r.kind === 'maneuver' || r.kind === 'spell-learning' ? r.result.audit : [];
}

/**
 * The dice_audit rows for a campaign: every roll the engine consumed (from each result's audit trail)
 * plus the GM's free rolls. Visibility comes from the controller's directive for that action
 * (fairness > 0.8 at the time); free rolls are behind the GM's screen.
 */
export function diceAuditRows(s: CampaignSnapshot): DiceAuditRow[] {
  const rows: DiceAuditRow[] = [];
  for (const entry of s.combatLog) {
    const directive = processEngineResult(entry.engineResult, entry.personality, { scene: entry.location, actor: entry.actor });
    for (const a of auditOf(entry.engineResult)) {
      rows.push({
        id: a.id, campaignId: s.id, timestamp: entry.at, actor: entry.actor, characterId: entry.characterId,
        purpose: a.purpose, roll: a.roll, modifier: a.total - a.roll, total: a.total,
        tableUsed: a.table === null ? null : a.row === null ? a.table : `${a.table}, row ${a.row}`,
        resultSummary: a.result, playerVisible: directive.playerVisibleAudit, logEntryId: entry.id,
      });
    }
  }
  for (const r of s.freeRolls) {
    rows.push({
      id: r.id, campaignId: s.id, timestamp: r.at, actor: 'GM', characterId: null, purpose: 'free-roll',
      roll: r.roll, modifier: r.modifier, total: r.total, tableUsed: null, resultSummary: `free d100 roll, total ${String(r.total)}`,
      playerVisible: false, logEntryId: null,
    });
  }
  return rows;
}

/** What a player may see of one audit row. `numbers` false: that a roll happened, not its values. */
export type PlayerAuditRow =
  | { readonly row: DiceAuditRow; readonly numbers: true }
  | { readonly row: Pick<DiceAuditRow, 'id' | 'timestamp' | 'actor' | 'purpose'>; readonly numbers: false };

/**
 * The player's view of the dice audit. Their own characters' rolls are always listed; any roll's
 * numbers are shown only when the GM's fairness was above 0.8 at the time (the same rule as the
 * combat log). Other actors' rolls, including the GM's free rolls, appear only when visible.
 */
export function playerAuditView(rows: readonly DiceAuditRow[], ownCharacterIds: readonly string[]): PlayerAuditRow[] {
  return rows.flatMap((row): PlayerAuditRow[] => {
    if (row.playerVisible) return [{ row, numbers: true }];
    if (row.characterId !== null && ownCharacterIds.includes(row.characterId)) {
      return [{ row: { id: row.id, timestamp: row.timestamp, actor: row.actor, purpose: row.purpose }, numbers: false }];
    }
    return [];
  });
}

/** JSON backup format (version 1). */
export const EXPORT_FORMAT = 'merp-ai-gm-campaign';
export const EXPORT_VERSION = 1;

export function exportCampaignJson(s: CampaignSnapshot): string {
  return `${JSON.stringify({ format: EXPORT_FORMAT, version: EXPORT_VERSION, campaign: s }, null, 2)}\n`;
}

/** Parse a JSON backup. Throws SnapshotError on anything that isn't a valid campaign. */
export function importCampaignJson(textValue: string): CampaignSnapshot {
  let parsed: unknown;
  try {
    parsed = JSON.parse(textValue);
  } catch {
    return fail('file', 'not valid JSON');
  }
  const o = obj(parsed, 'file', ['format', 'version', 'campaign']);
  if (o['format'] !== EXPORT_FORMAT) fail('file.format', `expected "${EXPORT_FORMAT}"`);
  if (o['version'] !== EXPORT_VERSION) fail('file.version', `expected ${String(EXPORT_VERSION)} (this file is from another version of the game)`);
  return parseCampaignSnapshot(o['campaign']);
}
