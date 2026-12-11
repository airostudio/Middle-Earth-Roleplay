import { DEFAULT_GAME_DATA, type GameData } from '../../engine';
import { NARRATION_LIMITS, parseNarrativeContext, parsePersonality, readText, type NarrationRequest } from '../../gm-controller';
import { verifyEngineResult } from './verify-engine-result';

const REQUEST_FIELDS = ['engineResult', 'personality', 'actor', 'target', 'narrative'] as const;

/** The request body is malformed or carries fields the endpoint doesn't accept (e.g. a free-form prompt). */
export class BadRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BadRequestError';
  }
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Validate a /api/narrate body. Only the fields in REQUEST_FIELDS are accepted; the engine result is
 * re-derived by the engine (verifyEngineResult). Throws BadRequestError.
 */
export function parseNarrateRequest(body: unknown, data: GameData = DEFAULT_GAME_DATA): NarrationRequest {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) throw new BadRequestError('body must be a JSON object');
  const obj = body as { readonly [key: string]: unknown };
  for (const key of Object.keys(obj)) {
    if (!(REQUEST_FIELDS as readonly string[]).includes(key)) throw new BadRequestError(`unknown field "${key}" (accepted: ${REQUEST_FIELDS.join(', ')})`);
  }
  try {
    const engineResult = verifyEngineResult(obj['engineResult'], data);
    const personality = parsePersonality(obj['personality']);
    const actor = readText(obj['actor'], 'actor', NARRATION_LIMITS.nameChars);
    const target = obj['target'] === undefined ? undefined : readText(obj['target'], 'target', NARRATION_LIMITS.nameChars);
    const narrative = parseNarrativeContext(obj['narrative']);
    return { engineResult, personality, actor, ...(target === undefined ? {} : { target }), narrative };
  } catch (error: unknown) {
    throw new BadRequestError(errorText(error));
  }
}
