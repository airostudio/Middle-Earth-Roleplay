// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { CHRONICLER, PHYSICS_BENDER, RULES_LAWYER, type NarrationRequest } from '../../gm-controller';
import { App } from './App';

afterEach(cleanup);

/** A fake /api/narrate that records requests and answers with a fixed narration (or never answers). */
function fakeNarrate(reply: { narrativeText: string; npcDialogue: string | null; source: 'llm' | 'fallback' } | 'hang' | 'error') {
  const requests: NarrationRequest[] = [];
  const fetchImpl = (_url: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    requests.push(JSON.parse(String(init?.body)) as NarrationRequest);
    if (reply === 'hang') return new Promise(() => undefined);
    if (reply === 'error') return Promise.resolve(Response.json({ error: 'bad_request', message: 'nope' }, { status: 400 }));
    return Promise.resolve(Response.json(reply));
  };
  return { requests, fetchImpl: fetchImpl as typeof fetch };
}

const story = { narrativeText: 'Beren hauls himself over the ledge as the wind howls.', npcDialogue: 'Hold fast!', source: 'llm' as const };

describe('narration panel (UI-05)', () => {
  it('renders narration in its own panel, separate from the mechanical log', async () => {
    const api = fakeNarrate(story);
    render(<App fetchImpl={api.fetchImpl} />);
    fireEvent.change(screen.getByLabelText('GM preset'), { target: { value: RULES_LAWYER.id } });
    fireEvent.click(screen.getByRole('button', { name: 'Roll maneuver' }));

    const narration = screen.getByTestId('narration-panel');
    const log = screen.getByTestId('mechanical-log');
    await within(narration).findByText(story.narrativeText);
    expect(within(narration).getByText('“Hold fast!”')).toBeTruthy();
    // The engine's record is in the log, and only there; the narration is only in the narration panel.
    expect(log.textContent).toContain('Static maneuver: d100');
    expect(narration.textContent).not.toContain('d100');
    expect(log.textContent).not.toContain(story.narrativeText);
    expect(narration.compareDocumentPosition(log) & Node.DOCUMENT_POSITION_CONTAINED_BY).toBe(0);
  });

  it('shows a pending state, then template narration with a note', async () => {
    const api = fakeNarrate({ ...story, source: 'fallback', npcDialogue: null });
    render(<App fetchImpl={api.fetchImpl} />);
    fireEvent.click(screen.getByRole('button', { name: 'Attempt to learn' }));
    const narration = screen.getByTestId('narration-panel');
    expect(within(narration).getByText(/The GM considers/)).toBeTruthy();
    await within(narration).findByText(/Template narration/);
  });

  it('keeps the mechanical log when narration fails', async () => {
    const api = fakeNarrate('error');
    render(<App fetchImpl={api.fetchImpl} />);
    fireEvent.click(screen.getByRole('button', { name: 'Attempt to learn' }));
    await within(screen.getByTestId('narration-panel')).findByText(/Narration unavailable \(Narration request failed: nope\)/);
    expect(screen.getByTestId('mechanical-log').textContent).toContain('Beren: Spell list learning');
  });

  it('sends the last three narrations, the location and NPCs as context', async () => {
    const api = fakeNarrate(story);
    render(<App fetchImpl={api.fetchImpl} />);
    fireEvent.change(screen.getByLabelText('NPCs present'), { target: { value: 'Gimli, Legolas' } });
    for (let i = 0; i < 5; i++) {
      fireEvent.click(screen.getByRole('button', { name: 'Attempt to learn' }));
      await waitFor(() => expect(screen.getByRole('button', { name: 'Attempt to learn' })).toHaveProperty('disabled', false));
    }
    const last = api.requests.at(-1);
    expect(last?.narrative).toEqual({
      recentScenes: [story.narrativeText, story.narrativeText, story.narrativeText],
      location: 'The Misty Mountains', activeNpcs: ['Gimli', 'Legolas'], characters: [{ name: 'Beren', stats: {} }],
    });
    expect(api.requests[0]?.narrative.recentScenes).toEqual([]);
  });
});

describe('GM personality selector (UI-04)', () => {
  it('applies presets and sliders, and the chosen vector reaches the controller and the API', async () => {
    const api = fakeNarrate('hang');
    render(<App fetchImpl={api.fetchImpl} />);
    const preset = screen.getByLabelText<HTMLSelectElement>('GM preset');
    expect(preset.value).toBe(CHRONICLER.id);

    fireEvent.change(preset, { target: { value: PHYSICS_BENDER.id } });
    expect(screen.getByLabelText<HTMLInputElement>('Humor').value).toBe('0.9');
    fireEvent.change(screen.getByLabelText('Fairness'), { target: { value: '0.85' } });
    expect(preset.value).toBe('custom');

    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Attempt to learn' })); await Promise.resolve(); });
    expect(api.requests[0]?.personality).toEqual({ ...PHYSICS_BENDER.personality, fairness: 0.85 });
    // fairness 0.85 > 0.8: the controller made the rolls player-visible.
    expect(screen.getByTestId('mechanical-log').textContent).toContain('Spell list learning: d100');
  });
});

describe('mechanical log (UI-02)', () => {
  it('expands an entry to its roll audit record', async () => {
    const api = fakeNarrate('hang');
    render(<App fetchImpl={api.fetchImpl} />);
    fireEvent.change(screen.getByLabelText('GM preset'), { target: { value: RULES_LAWYER.id } });
    fireEvent.change(screen.getByLabelText('Difficulty'), { target: { value: 'hard' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Roll maneuver' })); await Promise.resolve(); });

    const sent = api.requests[0]?.engineResult;
    if (sent?.kind !== 'maneuver') throw new Error('expected a maneuver');
    const audit = sent.result.audit[0];
    if (audit === undefined) throw new Error('expected an audit entry');
    const log = screen.getByTestId('mechanical-log');
    fireEvent.click(within(log).getByText('Roll details'));
    const cells = within(log).getAllByRole('cell').map((c) => c.textContent);
    expect(cells).toEqual(['maneuver', String(audit.roll), '+25 skill bonus, −10 Hard', String(audit.total), '—', '—', audit.result]);
  });

  it('hides rolls at fairness 0.8 or below unless the GM-only log is revealed', async () => {
    const api = fakeNarrate('hang');
    render(<App fetchImpl={api.fetchImpl} />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Roll maneuver' })); await Promise.resolve(); });
    const log = screen.getByTestId('mechanical-log');
    expect(log.textContent).toContain('Rolls hidden by this GM');
    expect(log.textContent).not.toContain('d100');
    fireEvent.click(within(log).getByLabelText(/Reveal GM-only rolls/));
    expect(log.textContent).toContain('GM-only log');
    expect(log.textContent).toContain('Static maneuver: d100');
  });
});
