/**
 * POST /api/narrate — turns an engine result into GM narration (GM-10).
 *
 * Accepts structured input only: { engineResult, personality, actor, target?, narrative }.
 * The engine result is re-derived by the engine and the directive is computed here, so the
 * client can't supply prompt text. Returns { narrativeText, npcDialogue, source }: text only,
 * never game state. The OpenAI key is read from the server environment and never sent to the browser.
 */
import { DEFAULT_GAME_DATA, type GameData } from '../engine';
import { createOpenAIModel } from './_lib/openai';
import { consoleNarrationLogger, generateNarration, type NarrationLogger } from './_lib/narrate-service';
import type { NarrationModel } from './_lib/llm';
import { clientKeyOf, createRateLimiter, type RateLimiter } from './_lib/rate-limit';
import { BadRequestError, parseNarrateRequest } from './_lib/request';

export const MAX_BODY_BYTES = 16 * 1024;
export const DEFAULT_OPENAI_MODEL = 'gpt-5-mini';

export interface NarrateHandlerDeps {
  readonly model: NarrationModel | null;
  readonly logger: NarrationLogger;
  readonly rateLimiter: RateLimiter;
  readonly timeoutMs?: number;
  readonly gameData?: GameData;
}

function json(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return Response.json(body, { status, headers: { 'cache-control': 'no-store', ...headers } });
}

async function readLimitedBody(request: Request): Promise<string | null> {
  const declared = Number(request.headers.get('content-length') ?? '0');
  if (declared > MAX_BODY_BYTES) return null;
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.byteLength > MAX_BODY_BYTES) return null;
  return new TextDecoder().decode(bytes);
}

export function createNarrateHandler(deps: NarrateHandlerDeps): (request: Request) => Promise<Response> {
  return async (request) => {
    const limit = deps.rateLimiter.check(clientKeyOf(request));
    if (!limit.allowed) {
      return json(429, { error: 'rate_limited', message: 'Too many narration requests; slow down.' }, { 'retry-after': String(limit.retryAfterSeconds) });
    }
    if (!(request.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) {
      return json(415, { error: 'unsupported_media_type', message: 'Send application/json.' });
    }
    const text = await readLimitedBody(request);
    if (text === null) return json(413, { error: 'too_large', message: `Body exceeds ${MAX_BODY_BYTES} bytes.` });
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      return json(400, { error: 'bad_request', message: 'Body is not valid JSON.' });
    }
    try {
      const parsed = parseNarrateRequest(body, deps.gameData ?? DEFAULT_GAME_DATA);
      const narration = await generateNarration(parsed, {
        model: deps.model, logger: deps.logger,
        ...(deps.timeoutMs === undefined ? {} : { timeoutMs: deps.timeoutMs }),
        ...(deps.gameData === undefined ? {} : { gameData: deps.gameData }),
      });
      return json(200, narration);
    } catch (error: unknown) {
      if (error instanceof BadRequestError) return json(400, { error: 'bad_request', message: error.message });
      throw error;
    }
  };
}

/** Production wiring from environment variables (read on first request). */
function modelFromEnv(): NarrationModel | null {
  const apiKey = process.env['OPENAI_API_KEY'];
  if (apiKey === undefined || apiKey === '') return null;
  const model = process.env['OPENAI_MODEL'] || DEFAULT_OPENAI_MODEL;
  // gpt-5-mini reasons by default; minimal effort keeps narration fast. Override with OPENAI_REASONING_EFFORT.
  const effort = process.env['OPENAI_REASONING_EFFORT'] || (model === DEFAULT_OPENAI_MODEL ? 'minimal' : undefined);
  return createOpenAIModel({ apiKey, model, ...(effort === undefined ? {} : { reasoningEffort: effort }) });
}

let handler: ((request: Request) => Promise<Response>) | null = null;

export function POST(request: Request): Promise<Response> {
  handler ??= createNarrateHandler({
    model: modelFromEnv(),
    logger: consoleNarrationLogger,
    rateLimiter: createRateLimiter({ limit: 20, windowMs: 60_000 }),
  });
  return handler(request);
}
