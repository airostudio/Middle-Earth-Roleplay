import { describe, expect, it } from 'vitest';
import { LlmError } from './llm';
import { createOpenAIModel, NARRATION_JSON_SCHEMA } from './openai';

function fakeFetch(status: number, body: unknown): typeof fetch & { calls: { url: string; init: RequestInit }[] } {
  const calls: { url: string; init: RequestInit }[] = [];
  const f = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    calls.push({ url: String(input), init: init ?? {} });
    return Promise.resolve(Response.json(body, { status }));
  };
  return Object.assign(f, { calls }) as typeof fetch & { calls: typeof calls };
}

const completed = {
  status: 'completed', model: 'gpt-5-mini-2025-08-07',
  output: [
    { type: 'reasoning', summary: [] },
    { type: 'message', content: [{ type: 'output_text', text: '{"narrativeText":"Steel rings.","npcDialogue":null}' }] },
  ],
  usage: { input_tokens: 512, output_tokens: 64 },
};

const request = { system: 'SYS', user: 'USER', maxOutputTokens: 800, signal: new AbortController().signal };

describe('OpenAI Responses adapter', () => {
  it('sends a structured-output request with the key in the Authorization header only', async () => {
    const f = fakeFetch(200, completed);
    const model = createOpenAIModel({ apiKey: 'sk-test', model: 'gpt-5-mini', reasoningEffort: 'minimal', fetchImpl: f });
    await model.complete(request);
    const call = f.calls[0];
    expect(call?.url).toBe('https://api.openai.com/v1/responses');
    expect(new Headers(call?.init.headers).get('authorization')).toBe('Bearer sk-test');
    expect(JSON.parse(String(call?.init.body))).toEqual({
      model: 'gpt-5-mini', instructions: 'SYS', input: 'USER', max_output_tokens: 800, store: false,
      text: { format: { type: 'json_schema', name: 'narration', strict: true, schema: NARRATION_JSON_SCHEMA } },
      reasoning: { effort: 'minimal' },
    });
    expect(String(call?.init.body)).not.toContain('sk-test');
  });

  it('returns the text, model and token usage', async () => {
    const model = createOpenAIModel({ apiKey: 'k', model: 'gpt-5-mini', fetchImpl: fakeFetch(200, completed) });
    expect(await model.complete(request)).toEqual({
      text: '{"narrativeText":"Steel rings.","npcDialogue":null}', model: 'gpt-5-mini-2025-08-07', inputTokens: 512, outputTokens: 64,
    });
  });

  it('omits reasoning when no effort is configured', async () => {
    const f = fakeFetch(200, completed);
    await createOpenAIModel({ apiKey: 'k', model: 'some-model', fetchImpl: f }).complete(request);
    expect(JSON.parse(String(f.calls[0]?.init.body))).not.toHaveProperty('reasoning');
  });

  it('raises LlmError on HTTP errors, truncation and refusals, keeping token usage', async () => {
    const run = (status: number, body: unknown): Promise<unknown> => createOpenAIModel({ apiKey: 'k', model: 'm', fetchImpl: fakeFetch(status, body) }).complete(request);
    await expect(run(401, { error: { message: 'bad key' } })).rejects.toThrow('OpenAI HTTP 401: bad key');
    const truncated = run(200, { ...completed, status: 'incomplete', incomplete_details: { reason: 'max_output_tokens' } });
    await expect(truncated).rejects.toThrow('not completed: max_output_tokens');
    await expect(truncated).rejects.toMatchObject({ inputTokens: 512, outputTokens: 64 });
    await expect(run(200, { ...completed, output: [{ type: 'message', content: [{ type: 'refusal', refusal: 'no' }] }] })).rejects.toBeInstanceOf(LlmError);
    await expect(run(200, { ...completed, output: [] })).rejects.toThrow('no output text');
  });
});
