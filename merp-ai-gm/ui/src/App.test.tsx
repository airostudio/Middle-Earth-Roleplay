// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createD100Script, resolveAttackWithRolls, resolveManeuver, type EngineResult } from '../../engine';
import { fixtureGameData } from '../../engine/test-fixtures';
import { CHRONICLER, PHYSICS_BENDER, processEngineResult, RULES_LAWYER, type NarrationRequest } from '../../gm-controller';
import { App } from './App';
import { CharacterSheet } from './components/CharacterSheet';
import { CombatLog } from './components/CombatLog';
import { DiceRoller, type DiceRoll } from './components/DiceRoller';
import type { CombatLogEntry } from './log-format';
import { SAMPLE_CHARACTER } from './sample-character';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

type Reply = { narrativeText: string; npcDialogue: string | null; source: 'llm' | 'fallback' };

/** A fake /api/narrate that records requests and answers with a fixed narration (or never, or with an error). */
function fakeNarrate(reply: Reply | 'hang' | 'error') {
  const requests: NarrationRequest[] = [];
  const fetchImpl = (_url: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    requests.push(JSON.parse(String(init?.body)) as NarrationRequest);
    if (reply === 'hang') return new Promise(() => undefined);
    if (reply === 'error') return Promise.resolve(Response.json({ error: 'bad_request', message: 'nope' }, { status: 400 }));
    return Promise.resolve(Response.json(reply));
  };
  return { requests, fetchImpl: fetchImpl as typeof fetch };
}

const story: Reply = { narrativeText: 'Beren hauls himself over the ledge as the wind howls.', npcDialogue: 'Hold fast!', source: 'llm' };
const at = new Date(2026, 11, 11, 9, 5, 7);
const data = fixtureGameData();
const context = { scene: 'A ledge', actor: 'Beren' };

function entry(result: EngineResult, personality = RULES_LAWYER.personality, action = 'Static maneuver (hard)'): CombatLogEntry {
  return {
    id: 'e1', at, actor: 'Beren', characterId: 'sample-beren', action, location: context.scene, personality,
    engineResult: result, directive: processEngineResult(result, personality, { ...context, gameData: data }),
  };
}

const maneuver: EngineResult = { kind: 'maneuver', result: resolveManeuver({ kind: 'static', roll: 66, skillBonus: 25, difficulty: 'hard' }) };

describe('character sheet (UI-01)', () => {
  it('shows stats with BT-1 bonuses from the engine, level from EP, hits, PP, spell lists and equipment', () => {
    render(<CharacterSheet character={SAMPLE_CHARACTER} onChange={() => undefined} gameData={data} />);
    const stats = within(screen.getByRole('table', { name: 'Stats' })).getAllByRole('row').map((r) => r.textContent);
    // Fixture BT-1: 11–89 → 0, 90–99 → +5.
    expect(stats).toEqual(['StatValueBonus (BT-1)', 'St90+5', 'Ag77+0', 'Co85+0', 'Ig60+0', 'It72+0', 'Pr68+0', 'Ap70+0']);
    expect(screen.getByTestId('level').textContent).toBe('1');
    expect(screen.getByText('12,500 EP (next level at 20,000)')).toBeTruthy();
    expect(screen.getByTestId('hits').textContent).toBe('0 taken of 52');
    expect(screen.getByTestId('pp').textContent).toBe('2 of 2');
    expect(screen.getByText('path-mastery')).toBeTruthy(); // not in the fixture data: shown by id
    expect(screen.getByLabelText('Notes: Rope (50 ft)')).toHaveProperty('value', 'Elven make');
  });

  it('marks values the engine cannot compute yet instead of guessing them', () => {
    render(<CharacterSheet character={SAMPLE_CHARACTER} onChange={() => undefined} />);
    const bonusCells = within(screen.getByRole('table', { name: 'Stats' })).getAllByTitle('BT-1 rows are not transcribed yet (DATA-04).');
    expect(bonusCells).toHaveLength(7);
    expect(within(screen.getByRole('table', { name: 'Skills' })).getAllByTitle(/skill rank bonus progression/)).toHaveLength(4);
    expect(screen.getByTitle(/OB and DB are derived values/)).toBeTruthy();
    expect(screen.getByText('Path Mastery')).toBeTruthy(); // list name from the shipped /data
  });

  it('edits only the name and equipment notes; derived values are read-only', () => {
    const onChange = vi.fn();
    render(<CharacterSheet character={SAMPLE_CHARACTER} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Barahir' } });
    expect(onChange).toHaveBeenLastCalledWith({ ...SAMPLE_CHARACTER, name: 'Barahir' });
    fireEvent.change(screen.getByLabelText('Notes: Long sword'), { target: { value: 'Notched' } });
    expect(onChange.mock.lastCall?.[0].equipment[0]).toEqual({ name: 'Long sword', notes: 'Notched' });
    expect(within(screen.getByRole('table', { name: 'Stats' })).queryAllByRole('textbox')).toHaveLength(0);
    expect(screen.getAllByRole('textbox')).toHaveLength(1 + SAMPLE_CHARACTER.equipment.length);
  });
});

describe('combat log (UI-02)', () => {
  it('writes "[time] [actor] [action] → [result]" and expands to the roll breakdown when audit is on', () => {
    render(<CombatLog entries={[entry(maneuver)]} view="player" />);
    const log = screen.getByTestId('combat-log');
    expect(within(log).getByTestId('log-entry').querySelector('summary')?.textContent)
      .toBe('[09:05:07]Beren · Static maneuver (hard) → failure (total 81, margin −19)');
    fireEvent.click(within(log).getByText(/Static maneuver \(hard\)/));
    const cells = within(within(log).getByRole('table', { name: 'Roll audit' })).getAllByRole('cell').map((c) => c.textContent);
    expect(cells).toEqual(['maneuver', '66', '+25 skill bonus, −10 Hard', '81', '—', '—', 'failure (total 81 vs > 100)']);
  });

  it('shows roll, OB, DB, table used and raw result for attacks', () => {
    const attack: EngineResult = { kind: 'attack', result: resolveAttackWithRolls({ weaponId: 'fx-sword', ob: 30, db: 10, armorType: 'none', attackRoll: 50, criticalRoll: 50 }, data) };
    render(<CombatLog entries={[entry(attack, RULES_LAWYER.personality, 'Attack')]} view="player" />);
    const facts = within(screen.getByTestId('combat-log')).getAllByRole('definition').map((d) => d.textContent);
    expect(facts).toEqual(['50', '+30', '−10', '70', 'FX-AT (none)', '9A']);
  });

  it('shows narrative summaries only when audit is off, and the full audit in GM view', () => {
    const hidden = entry(maneuver, CHRONICLER.personality);
    const { rerender } = render(<CombatLog entries={[hidden]} view="player" />);
    const log = screen.getByTestId('combat-log');
    expect(within(log).getByTestId('log-entry').textContent).toBe('[09:05:07]Beren · Static maneuver (hard) → failure');
    expect(log.querySelector('details')).toBeNull();
    rerender(<CombatLog entries={[hidden]} view="gm" />);
    expect(within(log).getByText('GM view: full audit')).toBeTruthy();
    expect(log.querySelector('summary')?.textContent).toContain('failure (total 81, margin −19)');
    expect(log.querySelector('.mechanical')?.textContent).toContain('Static maneuver: d100 66');
  });
});

describe('dice roller (UI-03)', () => {
  it('rolls with the engine, animates for 300 ms, then shows the result and its audit line', () => {
    vi.useFakeTimers();
    const mathRandom = vi.spyOn(Math, 'random');
    const rolls: DiceRoll[] = [];
    const { rerender } = render(<DiceRoller history={rolls} onRoll={(r) => rolls.push(r)} random={createD100Script([67])} />);
    fireEvent.change(screen.getByLabelText('Modifier'), { target: { value: '15' } });
    fireEvent.click(screen.getByRole('button', { name: 'Roll d100' }));
    const face = screen.getByTestId('die-face');
    expect(face.className).toContain('rolling');
    expect(face.textContent).toBe('');
    act(() => { vi.advanceTimersByTime(299); });
    expect(rolls).toHaveLength(0);
    act(() => { vi.advanceTimersByTime(1); });
    expect(rolls).toEqual([{ id: 'die-1', roll: 67, modifier: 15, total: 82 }]);
    rerender(<DiceRoller history={rolls} onRoll={(r) => rolls.push(r)} random={createD100Script([67])} />);
    expect(face.textContent).toBe('82');
    expect(screen.getByText('Roll: 67. Modifier: +15. Total: 82.')).toBeTruthy();
    expect(mathRandom).not.toHaveBeenCalled();
  });

  it('keeps the roll history for the session, across view changes', () => {
    vi.useFakeTimers();
    render(<App fetchImpl={fakeNarrate('hang').fetchImpl} random={createD100Script([12, 99])} initialView="gm" />);
    for (let i = 0; i < 2; i++) {
      fireEvent.click(screen.getByRole('button', { name: 'Roll d100' }));
      act(() => { vi.advanceTimersByTime(300); });
    }
    fireEvent.click(screen.getByRole('button', { name: /Player view/ }));
    expect(screen.queryByRole('button', { name: 'Roll d100' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /GM view/ }));
    expect(within(screen.getByRole('list', { name: 'Roll history' })).getAllByRole('listitem').map((li) => li.textContent))
      .toEqual(['Roll: 99. Modifier: +0. Total: 99.', 'Roll: 12. Modifier: +0. Total: 12.']);
  });
});

describe('GM personality panel (UI-04)', () => {
  it('has three preset buttons, shows the current preset, and the chosen vector reaches the controller and the API', async () => {
    const api = fakeNarrate('hang');
    render(<App fetchImpl={api.fetchImpl} random={createD100Script([30])} initialView="gm" />);
    expect(screen.getByTestId('current-preset').textContent).toBe('Current: Matter-of-Fact Chronicler');
    fireEvent.click(screen.getByRole('button', { name: 'Jovial' }));
    expect(screen.getByRole('button', { name: 'Jovial' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('current-preset').textContent).toBe('Current: Jovial Physics-Bender');
    expect(screen.getByLabelText<HTMLInputElement>('Humor').value).toBe('0.9');
    fireEvent.change(screen.getByLabelText('Fairness'), { target: { value: '0.85' } });
    expect(screen.getByTestId('current-preset').textContent).toBe('Current: Custom');

    fireEvent.click(screen.getByRole('button', { name: /Player view/ }));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Attempt to learn' })); await Promise.resolve(); });
    expect(api.requests[0]?.personality).toEqual({ ...PHYSICS_BENDER.personality, fairness: 0.85 });
    // fairness 0.85 > 0.8, so the controller made the roll visible to the player.
    expect(screen.getByTestId('combat-log').querySelector('summary')?.textContent).toContain('d100 30 vs 40%');
  });
});

describe('narration panel (UI-05)', () => {
  it('shows narrative text in its own scroll area, apart from the combat log', async () => {
    const api = fakeNarrate(story);
    render(<App fetchImpl={api.fetchImpl} />);
    fireEvent.click(screen.getByRole('button', { name: 'Roll maneuver' }));
    const narration = screen.getByTestId('narration-panel');
    const log = screen.getByTestId('combat-log');
    await within(narration).findByText(story.narrativeText);
    expect(within(narration).getByText('“Hold fast!”')).toBeTruthy();
    expect(within(narration).getByText(story.narrativeText).closest('.narration-entry')).not.toBeNull();
    expect(log.textContent).not.toContain(story.narrativeText);
    expect(narration.textContent).not.toContain('Static maneuver (');
    const scroll = screen.getByTestId('narration-scroll');
    expect(log.contains(scroll) || scroll.contains(log)).toBe(false);
  });

  it('shows a pending state, template narration, and failures without losing the log', async () => {
    const api = fakeNarrate('error');
    render(<App fetchImpl={api.fetchImpl} />);
    fireEvent.click(screen.getByRole('button', { name: 'Attempt to learn' }));
    const narration = screen.getByTestId('narration-panel');
    expect(within(narration).getByText(/The GM considers/)).toBeTruthy();
    await within(narration).findByText(/Narration unavailable \(Narration request failed: nope\)/);
    expect(screen.getByTestId('combat-log').textContent).toContain('Beren · Spell list learning');
  });

  it('sends the last three narrations, location, NPCs and character stats as context', async () => {
    const api = fakeNarrate(story);
    render(<App fetchImpl={api.fetchImpl} initialView="gm" />);
    fireEvent.change(screen.getByLabelText('NPCs present'), { target: { value: 'Gimli, Legolas' } });
    for (let i = 0; i < 5; i++) {
      fireEvent.click(screen.getByRole('button', { name: 'Attempt to learn' }));
      await waitFor(() => expect(screen.getByRole('button', { name: 'Attempt to learn' })).toHaveProperty('disabled', false));
    }
    expect(api.requests.at(-1)?.narrative).toEqual({
      recentScenes: [story.narrativeText, story.narrativeText, story.narrativeText],
      location: 'The Misty Mountains', activeNpcs: ['Gimli', 'Legolas'],
      characters: [{ name: 'Beren', stats: { St: 90, Ag: 77, Co: 85, Ig: 60, It: 72, Pr: 68, Ap: 70 } }],
    });
    expect(api.requests[0]?.narrative.recentScenes).toEqual([]);
  });
});

describe('player and GM views (UI-07)', () => {
  it('hides the GM tools from players; GM view shows them and the full audit', async () => {
    render(<App fetchImpl={fakeNarrate('hang').fetchImpl} random={createD100Script([66])} />);
    expect(screen.queryByTestId('gm-panel')).toBeNull();
    expect(screen.queryByText('GM personality')).toBeNull();
    expect(screen.getByRole('complementary', { name: 'Character sheet' })).toBeTruthy();

    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Roll maneuver' })); await Promise.resolve(); });
    // Chronicler (fairness 0.8): outcome only for the player.
    expect(screen.getByTestId('log-entry').textContent).toMatch(/→ (success|failure)$/);
    expect(screen.getByTestId('log-entry').textContent).not.toContain('66');

    fireEvent.click(screen.getByRole('button', { name: /GM view/ }));
    expect(screen.getByTestId('gm-panel')).toBeTruthy();
    expect(screen.getByTestId('log-entry').querySelector('summary')?.textContent).toContain('total 91');
  });

  it('collapses and expands the character sheet', () => {
    render(<App fetchImpl={fakeNarrate('hang').fetchImpl} />);
    fireEvent.click(screen.getByRole('button', { name: 'Collapse character sheet' }));
    expect(screen.queryByLabelText('Name')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Expand character sheet' }));
    expect(screen.getByLabelText('Name')).toBeTruthy();
  });
});
