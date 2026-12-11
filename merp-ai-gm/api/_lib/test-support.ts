import type { LlmCompletion, LlmRequest, NarrationModel } from './llm';
import type { FallbackLog, LlmCallLog, NarrationLogger } from './narrate-service';

/** A model that answers with a fixed reply, or runs a custom function. Records every request. */
export function fakeModel(answer: string | ((req: LlmRequest) => Promise<LlmCompletion>)): NarrationModel & { readonly requests: LlmRequest[] } {
  const requests: LlmRequest[] = [];
  return {
    name: 'fake-model',
    requests,
    complete(req) {
      requests.push(req);
      if (typeof answer === 'string') return Promise.resolve({ text: answer, model: 'fake-model-2026', inputTokens: 321, outputTokens: 45 });
      return answer(req);
    },
  };
}

/** A model that never answers until its request is aborted. */
export const hangingModel: NarrationModel = {
  name: 'hanging-model',
  complete: (req) => new Promise((_, reject) => req.signal.addEventListener('abort', () => reject(new Error('aborted')))),
};

export function memoryLogger(): NarrationLogger & { readonly entries: (LlmCallLog | FallbackLog)[] } {
  const entries: (LlmCallLog | FallbackLog)[] = [];
  return { entries, log: (e) => entries.push(e) };
}
