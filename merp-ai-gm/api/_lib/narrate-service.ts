import {
  buildNarrationPrompt, fallbackNarration, processEngineResult, validateNarration,
  type NarrationRequest, type NarrationResponse,
} from '../../gm-controller';
import type { GameData } from '../../engine';
import { LlmError, type NarrationModel } from './llm';

export const NARRATION_TIMEOUT_MS = 10_000;
export const NARRATION_MAX_OUTPUT_TOKENS = 800;

export type LlmCallOutcome = 'ok' | 'rejected' | 'error' | 'timeout';

/** One line per LLM call. Prompts and narration text are not logged. */
export interface LlmCallLog {
  readonly event: 'llm-call';
  readonly model: string;
  readonly inputTokens: number | null;
  readonly outputTokens: number | null;
  readonly latencyMs: number;
  readonly outcome: LlmCallOutcome;
  readonly detail?: string;
}

export interface FallbackLog {
  readonly event: 'narration-fallback';
  readonly reason: 'no-model' | LlmCallOutcome;
  readonly detail: string;
}

export interface NarrationLogger {
  log(entry: LlmCallLog | FallbackLog): void;
}

/** Structured JSON lines on stdout/stderr; Vercel collects them in the function logs. */
export const consoleNarrationLogger: NarrationLogger = {
  log(entry) {
    const line = JSON.stringify(entry);
    if (entry.event === 'llm-call' && entry.outcome === 'ok') console.info(line);
    else console.warn(line);
  },
};

export interface NarrationDeps {
  /** null when no API key is configured: every narration uses the fallback. */
  readonly model: NarrationModel | null;
  readonly logger: NarrationLogger;
  readonly timeoutMs?: number;
  readonly maxOutputTokens?: number;
  readonly clock?: () => number;
  readonly gameData?: GameData;
}

class TimeoutError extends Error {}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Directive → prompt → LLM → checked narration, or the template fallback.
 * The engine result is read only; the LLM's reply is never parsed back into game state.
 */
export async function generateNarration(request: NarrationRequest, deps: NarrationDeps): Promise<NarrationResponse> {
  const directive = processEngineResult(request.engineResult, request.personality, {
    scene: request.narrative.location,
    actor: request.actor,
    ...(request.target === undefined ? {} : { target: request.target }),
    ...(deps.gameData === undefined ? {} : { gameData: deps.gameData }),
  });
  const fallback = (reason: FallbackLog['reason'], detail: string): NarrationResponse => {
    deps.logger.log({ event: 'narration-fallback', reason, detail });
    return { ...fallbackNarration(directive, request.engineResult, request.actor), source: 'fallback' };
  };
  const model = deps.model;
  if (model === null) return fallback('no-model', 'no LLM configured (OPENAI_API_KEY unset)');

  const prompt = buildNarrationPrompt(directive, request.narrative);
  const clock = deps.clock ?? (() => performance.now());
  const timeoutMs = deps.timeoutMs ?? NARRATION_TIMEOUT_MS;
  const abort = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let timedOut = false;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      timedOut = true;
      reject(new TimeoutError(`no reply within ${timeoutMs} ms`));
      abort.abort();
    }, timeoutMs);
  });
  const started = clock();
  const logCall = (outcome: LlmCallOutcome, fields: { model?: string; inputTokens?: number | null; outputTokens?: number | null; detail?: string }): void => {
    deps.logger.log({
      event: 'llm-call', model: fields.model ?? model.name, inputTokens: fields.inputTokens ?? null, outputTokens: fields.outputTokens ?? null,
      latencyMs: Math.round(clock() - started), outcome, ...(fields.detail === undefined ? {} : { detail: fields.detail }),
    });
  };
  try {
    const completion = await Promise.race([
      model.complete({ system: prompt.system, user: prompt.user, maxOutputTokens: deps.maxOutputTokens ?? NARRATION_MAX_OUTPUT_TOKENS, signal: abort.signal }),
      timeout,
    ]);
    const check = validateNarration(completion.text, directive, request.narrative, request.engineResult);
    if (!check.ok) {
      const detail = `${check.reason}: ${check.detail}`;
      logCall('rejected', { ...completion, detail });
      return fallback('rejected', detail);
    }
    logCall('ok', completion);
    return { ...check.output, source: 'llm' };
  } catch (error: unknown) {
    // The abort can make the model reject before the timeout promise does; the timeout is still the cause.
    const outcome: LlmCallOutcome = timedOut || error instanceof TimeoutError ? 'timeout' : 'error';
    const detail = outcome === 'timeout' ? `no reply within ${timeoutMs} ms` : errorText(error);
    const usage = error instanceof LlmError ? { inputTokens: error.inputTokens, outputTokens: error.outputTokens } : {};
    logCall(outcome, { ...usage, detail });
    return fallback(outcome, detail);
  } finally {
    clearTimeout(timer);
  }
}
