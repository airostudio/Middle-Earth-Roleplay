import { describe, expect, it } from 'vitest';
import { resolveManeuver, type EngineResult } from '../../engine';
import { CHRONICLER, FALLBACK_OPENERS, PROMPT_SECTIONS, RULES_LAWYER, type NarrationRequest } from '../../gm-controller';
import { LlmError } from './llm';
import { generateNarration } from './narrate-service';
import { fakeModel, hangingModel, memoryLogger } from './test-support';

const result: EngineResult = { kind: 'maneuver', result: resolveManeuver({ kind: 'static', roll: 80, skillBonus: 35, difficulty: 'medium' }) };
const request: NarrationRequest = {
  engineResult: result, personality: RULES_LAWYER.personality, actor: 'Beren',
  narrative: { recentScenes: ['The party reached the cliff.'], location: 'The Misty Mountains', activeNpcs: ['Gimli'], characters: [{ name: 'Beren', stats: { Level: 3 } }] },
};
const good = JSON.stringify({ narrativeText: 'Beren scales the rock face.', npcDialogue: 'Nicely done, lad.' });

describe('generateNarration', () => {
  it('returns checked LLM narration and logs tokens, latency and model', async () => {
    const logger = memoryLogger();
    let t = 1000;
    const model = fakeModel(() => { t += 420; return Promise.resolve({ text: good, model: 'fake-model-2026', inputTokens: 321, outputTokens: 45 }); });
    const out = await generateNarration(request, { model, logger, clock: () => t });
    expect(out).toEqual({ narrativeText: 'Beren scales the rock face.', npcDialogue: 'Nicely done, lad.', source: 'llm' });
    expect(logger.entries).toEqual([{ event: 'llm-call', model: 'fake-model-2026', inputTokens: 321, outputTokens: 45, latencyMs: 420, outcome: 'ok' }]);
    expect(model.requests[0]?.user.startsWith(PROMPT_SECTIONS.mechanical)).toBe(true);
    expect(model.requests[0]?.maxOutputTokens).toBe(800);
  });

  it('falls back after a 10 s timeout by default, aborting the call', async () => {
    const logger = memoryLogger();
    const out = await generateNarration(request, { model: hangingModel, logger, timeoutMs: 30 });
    expect(out.source).toBe('fallback');
    expect(out.narrativeText.startsWith(FALLBACK_OPENERS.clinical)).toBe(true);
    expect(logger.entries).toMatchObject([
      { event: 'llm-call', model: 'hanging-model', outcome: 'timeout', inputTokens: null, outputTokens: null, detail: 'no reply within 30 ms' },
      { event: 'narration-fallback', reason: 'timeout' },
    ]);
    expect((logger.entries[0] as { latencyMs: number }).latencyMs).toBeGreaterThanOrEqual(25);
  });

  it('falls back when the call fails, logging the failure', async () => {
    const logger = memoryLogger();
    const out = await generateNarration(request, { model: fakeModel(() => Promise.reject(new LlmError('OpenAI HTTP 500: boom', { inputTokens: 10 }))), logger });
    expect(out.source).toBe('fallback');
    expect(logger.entries).toMatchObject([
      { event: 'llm-call', outcome: 'error', inputTokens: 10, detail: 'OpenAI HTTP 500: boom' },
      { event: 'narration-fallback', reason: 'error', detail: 'OpenAI HTTP 500: boom' },
    ]);
  });

  it('discards narration with contradicting numbers and uses the fallback', async () => {
    const logger = memoryLogger();
    const out = await generateNarration(request, { model: fakeModel(JSON.stringify({ narrativeText: 'Beren fails by 40.', npcDialogue: null })), logger });
    expect(out.source).toBe('fallback');
    expect(logger.entries).toMatchObject([
      { event: 'llm-call', outcome: 'rejected', model: 'fake-model-2026', inputTokens: 321, outputTokens: 45 },
      { event: 'narration-fallback', reason: 'rejected' },
    ]);
    expect(logger.entries[0]).toHaveProperty('detail', expect.stringContaining('contradicting-number'));
  });

  it('uses the fallback without calling anything when no model is configured', async () => {
    const logger = memoryLogger();
    const out = await generateNarration({ ...request, personality: CHRONICLER.personality }, { model: null, logger });
    expect(out).toEqual({ narrativeText: `${FALLBACK_OPENERS["matter-of-fact"]} Beren succeeds.`, npcDialogue: null, source: 'fallback' });
    expect(logger.entries).toEqual([{ event: 'narration-fallback', reason: 'no-model', detail: 'no LLM configured (OPENAI_API_KEY unset)' }]);
  });
});
