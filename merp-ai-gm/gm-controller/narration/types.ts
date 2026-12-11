import type { EngineResult } from '../../engine';
import { GmControllerError } from '../errors';
import type { PersonalityVector } from '../personality';

/** A player character as the narrator sees it: a name and the stats worth mentioning. */
export interface CharacterSummary {
  readonly name: string;
  readonly stats: Readonly<Record<string, number | string>>;
}

/** Story context for one narration. Supplied by the player's client: it is data, never instructions. */
export interface NarrativeContext {
  /** The last scenes, oldest first (at most 3). */
  readonly recentScenes: readonly string[];
  readonly location: string;
  readonly activeNpcs: readonly string[];
  readonly characters: readonly CharacterSummary[];
}

/** What the narrator produces. Text only: no game state is ever read back from it. */
export interface NarrationOutput {
  /** Prose, typically 2–4 sentences. */
  readonly narrativeText: string;
  /** A line spoken by an active NPC, or null. */
  readonly npcDialogue: string | null;
}

/** `llm`: the model's text passed every check. `fallback`: template narration (LLM unavailable, failed, timed out or rejected). */
export type NarrationSource = 'llm' | 'fallback';

/** Body returned by POST /api/narrate. */
export interface NarrationResponse extends NarrationOutput {
  readonly source: NarrationSource;
}

/**
 * Body accepted by POST /api/narrate. Structured only: the server recomputes the directive from
 * the engine result and personality, so the client never supplies instruction or prompt text.
 */
export interface NarrationRequest {
  readonly engineResult: EngineResult;
  readonly personality: PersonalityVector;
  /** Who acts. */
  readonly actor: string;
  /** Who is acted on, if anyone. */
  readonly target?: string;
  readonly narrative: NarrativeContext;
}

/** Size limits on client-supplied text, so the endpoint can't carry arbitrary prompts. */
export const NARRATION_LIMITS = {
  recentScenes: 3,
  sceneChars: 600,
  locationChars: 120,
  nameChars: 60,
  activeNpcs: 6,
  characters: 6,
  statsPerCharacter: 12,
  statKeyChars: 30,
  statValueChars: 60,
  narrativeTextChars: 1200,
  npcDialogueChars: 400,
} as const;

function fail(message: string): never {
  throw new GmControllerError('INVALID_CONTEXT', message);
}

function isRecord(value: unknown): value is { readonly [key: string]: unknown } {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function checkKeys(obj: { readonly [key: string]: unknown }, allowed: readonly string[], path: string): void {
  for (const key of Object.keys(obj)) if (!allowed.includes(key)) fail(`${path}: unknown field "${key}"`);
}

/** A trimmed, non-empty single string of at most `max` characters. */
export function readText(value: unknown, path: string, max: number, options: { readonly allowEmpty?: boolean } = {}): string {
  if (typeof value !== 'string') fail(`${path}: expected a string`);
  const text = value.trim();
  if (text === '' && options.allowEmpty !== true) fail(`${path}: must not be empty`);
  if (text.length > max) fail(`${path}: at most ${max} characters (got ${text.length})`);
  return text;
}

function readList(value: unknown, path: string, maxItems: number): readonly unknown[] {
  if (!Array.isArray(value)) fail(`${path}: expected an array`);
  if (value.length > maxItems) fail(`${path}: at most ${maxItems} entries (got ${value.length})`);
  return value as readonly unknown[];
}

/** Validate client-supplied narrative context. Throws GmControllerError INVALID_CONTEXT with the field path. */
export function parseNarrativeContext(value: unknown, path = 'narrative'): NarrativeContext {
  if (!isRecord(value)) fail(`${path}: expected an object`);
  checkKeys(value, ['recentScenes', 'location', 'activeNpcs', 'characters'], path);
  const L = NARRATION_LIMITS;
  const recentScenes = readList(value['recentScenes'], `${path}.recentScenes`, L.recentScenes)
    .map((s, i) => readText(s, `${path}.recentScenes[${i}]`, L.sceneChars));
  const location = readText(value['location'], `${path}.location`, L.locationChars);
  const activeNpcs = readList(value['activeNpcs'], `${path}.activeNpcs`, L.activeNpcs)
    .map((s, i) => readText(s, `${path}.activeNpcs[${i}]`, L.nameChars));
  const characters = readList(value['characters'], `${path}.characters`, L.characters).map((c, i): CharacterSummary => {
    const p = `${path}.characters[${i}]`;
    if (!isRecord(c)) fail(`${p}: expected an object`);
    checkKeys(c, ['name', 'stats'], p);
    const name = readText(c['name'], `${p}.name`, L.nameChars);
    const rawStats = c['stats'] ?? {};
    if (!isRecord(rawStats)) fail(`${p}.stats: expected an object`);
    const entries = Object.entries(rawStats);
    if (entries.length > L.statsPerCharacter) fail(`${p}.stats: at most ${L.statsPerCharacter} entries`);
    const stats: Record<string, number | string> = {};
    for (const [key, v] of entries) {
      const k = readText(key, `${p}.stats key`, L.statKeyChars);
      if (typeof v === 'number') {
        if (!Number.isFinite(v)) fail(`${p}.stats.${k}: must be a finite number`);
        stats[k] = v;
      } else {
        stats[k] = readText(v, `${p}.stats.${k}`, L.statValueChars);
      }
    }
    return { name, stats };
  });
  return { recentScenes, location, activeNpcs, characters };
}

/** Type guard for the /api/narrate response body (used by the UI client). */
export function isNarrationResponse(value: unknown): value is NarrationResponse {
  if (!isRecord(value)) return false;
  const { narrativeText, npcDialogue, source } = value;
  return typeof narrativeText === 'string'
    && (npcDialogue === null || typeof npcDialogue === 'string')
    && (source === 'llm' || source === 'fallback');
}
