import { LlmError, type LlmCompletion, type LlmRequest, type NarrationModel } from './llm';

export interface OpenAIModelOptions {
  readonly apiKey: string;
  readonly model: string;
  /** Sent as `reasoning.effort` when set (reasoning models only). */
  readonly reasoningEffort?: string;
  readonly baseUrl?: string;
  readonly fetchImpl?: typeof fetch;
}

/** JSON schema the reply must follow (OpenAI Structured Outputs, strict). */
export const NARRATION_JSON_SCHEMA = {
  type: 'object',
  properties: {
    narrativeText: { type: 'string' },
    npcDialogue: { type: ['string', 'null'] },
  },
  required: ['narrativeText', 'npcDialogue'],
  additionalProperties: false,
} as const;

function isRecord(value: unknown): value is { readonly [key: string]: unknown } {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function tokenCount(usage: unknown, key: string): number | null {
  if (!isRecord(usage)) return null;
  const v = usage[key];
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

/** Concatenate the `output_text` parts of a Responses API reply; report a refusal as an error. */
function extractText(output: unknown): string {
  if (!Array.isArray(output)) throw new LlmError('reply has no output array');
  const texts: string[] = [];
  for (const item of output as readonly unknown[]) {
    if (!isRecord(item) || item['type'] !== 'message' || !Array.isArray(item['content'])) continue;
    for (const part of item['content'] as readonly unknown[]) {
      if (!isRecord(part)) continue;
      if (part['type'] === 'refusal') throw new LlmError(`model refused: ${String(part['refusal'])}`);
      if (part['type'] === 'output_text' && typeof part['text'] === 'string') texts.push(part['text']);
    }
  }
  if (texts.length === 0) throw new LlmError('reply has no output text');
  return texts.join('');
}

/** OpenAI Responses API adapter (server-side only: the key never reaches the browser). */
export function createOpenAIModel(options: OpenAIModelOptions): NarrationModel {
  const fetchImpl = options.fetchImpl ?? fetch;
  const url = `${options.baseUrl ?? 'https://api.openai.com/v1'}/responses`;
  return {
    name: options.model,
    async complete(request: LlmRequest): Promise<LlmCompletion> {
      const body = {
        model: options.model,
        instructions: request.system,
        input: request.user,
        max_output_tokens: request.maxOutputTokens,
        store: false,
        text: { format: { type: 'json_schema', name: 'narration', strict: true, schema: NARRATION_JSON_SCHEMA } },
        ...(options.reasoningEffort === undefined ? {} : { reasoning: { effort: options.reasoningEffort } }),
      };
      const response = await fetchImpl(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${options.apiKey}` },
        body: JSON.stringify(body),
        signal: request.signal,
      });
      const json: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message = isRecord(json) && isRecord(json['error']) && typeof json['error']['message'] === 'string' ? json['error']['message'] : 'no detail';
        throw new LlmError(`OpenAI HTTP ${response.status}: ${message}`);
      }
      if (!isRecord(json)) throw new LlmError('OpenAI reply is not a JSON object');
      const usage = { inputTokens: tokenCount(json['usage'], 'input_tokens'), outputTokens: tokenCount(json['usage'], 'output_tokens') };
      if (json['status'] !== 'completed') {
        const why = isRecord(json['incomplete_details']) ? String(json['incomplete_details']['reason']) : String(json['status']);
        throw new LlmError(`OpenAI reply not completed: ${why}`, usage);
      }
      let text: string;
      try {
        text = extractText(json['output']);
      } catch (error: unknown) {
        throw new LlmError(error instanceof Error ? error.message : String(error), usage);
      }
      return { text, model: typeof json['model'] === 'string' ? json['model'] : options.model, ...usage };
    },
  };
}
