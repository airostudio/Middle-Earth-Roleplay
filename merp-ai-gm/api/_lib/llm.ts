/**
 * Provider-neutral narration model interface. The narration service depends only on this, so the
 * OpenAI adapter (openai.ts) can be swapped for another provider or a local model without other changes.
 */
export interface LlmRequest {
  readonly system: string;
  readonly user: string;
  /** Hard cap on generated tokens (reasoning tokens included where the provider counts them). */
  readonly maxOutputTokens: number;
  readonly signal: AbortSignal;
}

export interface LlmCompletion {
  /** The raw reply text (expected to be the narration JSON). */
  readonly text: string;
  /** The model that actually answered, as the provider reports it. */
  readonly model: string;
  readonly inputTokens: number | null;
  readonly outputTokens: number | null;
}

export interface NarrationModel {
  /** Configured model name, used in logs when the provider doesn't answer. */
  readonly name: string;
  complete(request: LlmRequest): Promise<LlmCompletion>;
}

/** A provider-side failure: HTTP error, refusal, truncated or unreadable reply. */
export class LlmError extends Error {
  readonly inputTokens: number | null;
  readonly outputTokens: number | null;

  constructor(message: string, usage: { readonly inputTokens?: number | null; readonly outputTokens?: number | null } = {}) {
    super(message);
    this.name = 'LlmError';
    this.inputTokens = usage.inputTokens ?? null;
    this.outputTokens = usage.outputTokens ?? null;
  }
}
