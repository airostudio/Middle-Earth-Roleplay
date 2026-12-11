// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createD100Script } from '../../engine';
import { RULES_LAWYER } from '../../gm-controller';
import { exportCampaignJson, importCampaignJson, type CampaignSnapshot } from '../../campaigns/snapshot';
import { createTestPersistence, testSnapshot } from '../../campaigns/test-support';
import { App } from './App';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const narrate = (() => Promise.resolve(Response.json({ narrativeText: 'Beren climbs on.', npcDialogue: null, source: 'llm' }))) as typeof fetch;
const at = new Date('2026-12-11T09:05:07.000Z');
let ids = 0;
const newId = (): string => `camp-new-${String(++ids)}`;

async function saved(): Promise<void> {
  await waitFor(() => expect(screen.getByTestId('save-status').textContent).toMatch(/^Saved at/), { timeout: 2000 });
}

describe('save and load in the app (PLAT-02)', () => {
  it('creates a campaign on first start, saves after each action, and restores everything after a reload', async () => {
    const { ctx, persistence } = await createTestPersistence();
    const first = render(<App persistence={persistence} fetchImpl={narrate} random={createD100Script([66])} now={() => at} newId={newId} initialView="gm" />);
    await screen.findByDisplayValue('My first campaign');
    fireEvent.click(screen.getByRole('button', { name: 'Hardnosed' }));
    fireEvent.click(screen.getByRole('button', { name: 'Roll maneuver' }));
    await screen.findByText('Beren climbs on.');
    await saved();
    const id = ctx.store.list()[0]?.id ?? '';
    expect(ctx.store.load(id).combatLog).toHaveLength(1);
    expect(ctx.store.load(id).narrations).toEqual([{ id: 'action-1', state: 'done', narration: { narrativeText: 'Beren climbs on.', npcDialogue: null, source: 'llm' } }]);
    first.unmount();

    // Reload: a new app on the same storage opens the only campaign with the same state.
    render(<App persistence={persistence} fetchImpl={narrate} now={() => at} newId={newId} initialView="gm" />);
    await screen.findByDisplayValue('My first campaign');
    expect(screen.getByText('Beren climbs on.')).toBeTruthy();
    const entry = screen.getByTestId('log-entry');
    expect(entry.textContent).toContain('Static maneuver (medium)');
    expect(entry.textContent).toContain('failure (total 91, margin −9)'); // Rules Lawyer: audit visible
    expect(screen.getByTestId('current-preset').textContent).toBe(`Current: ${RULES_LAWYER.name}`);
    expect(ctx.store.list()).toHaveLength(1);
  });

  it('saves scene and GM changes after a short pause, and reports a save that failed', async () => {
    const { ctx, persistence } = await createTestPersistence();
    render(<App persistence={persistence} fetchImpl={narrate} now={() => at} newId={newId} initialView="gm" />);
    const nameInput = await screen.findByDisplayValue('My first campaign');
    fireEvent.change(screen.getByLabelText('Location'), { target: { value: 'Rivendell' } });
    await saved();
    const id = ctx.store.list()[0]?.id ?? '';
    expect(ctx.store.load(id).scene.location).toBe('Rivendell');
    fireEvent.change(nameInput, { target: { value: '  ' } });
    await waitFor(() => expect(screen.getByTestId('save-status').textContent).toMatch(/^Not saved: .*name: must not be empty/), { timeout: 2000 });
    expect(ctx.store.load(id).name).toBe('My first campaign');
  });

  it('shows the campaign selector when several campaigns are saved', async () => {
    const { ctx, persistence } = await createTestPersistence();
    ctx.store.save(testSnapshot());
    ctx.store.save(testSnapshot({ id: 'camp-2', name: 'Second Age', updatedAt: '2026-12-11T11:00:00.000Z' }));
    render(<App persistence={persistence} fetchImpl={narrate} now={() => at} newId={newId} />);
    const list = await screen.findByRole('list', { name: 'Saved campaigns' });
    expect(within(list).getAllByRole('listitem').map((li) => li.querySelector('strong')?.textContent)).toEqual(['Second Age', 'The Long Road']);
    fireEvent.click(screen.getByRole('button', { name: 'Open The Long Road' }));
    await screen.findByDisplayValue('The Long Road');
    expect(screen.getAllByTestId('log-entry')).toHaveLength(2);
    expect(screen.getByText('Beren slips on the ice.')).toBeTruthy();

    // Switching back lists both, marks the open one, and a new campaign can be started.
    fireEvent.click(screen.getByRole('button', { name: 'Campaigns…' }));
    await screen.findByText('(open)');
    fireEvent.change(screen.getByPlaceholderText('Name'), { target: { value: 'Third' } });
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    await screen.findByDisplayValue('Third');
    expect(ctx.store.list().map((c) => c.name).sort()).toEqual(['Second Age', 'The Long Road', 'Third']);
  });
});

describe('dice audit inspector', () => {
  async function openAudit(view: 'gm' | 'player'): Promise<HTMLElement> {
    const { ctx, persistence } = await createTestPersistence();
    ctx.store.save(testSnapshot());
    ctx.store.save(testSnapshot({ id: 'camp-2', name: 'Other', updatedAt: '2026-12-11T08:00:00.000Z', combatLog: [], narrations: [], freeRolls: [] }));
    render(<App persistence={persistence} fetchImpl={narrate} now={() => at} newId={newId} initialView={view} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Open The Long Road' }));
    await screen.findByDisplayValue('The Long Road');
    fireEvent.click(screen.getByRole('button', { name: 'Dice audit' }));
    return screen.findByTestId('dice-audit');
  }

  it('GM view: every roll, with numbers, for any campaign', async () => {
    const panel = await openAudit('gm');
    const rows = await within(panel).findAllByRole('row');
    expect(rows.slice(1).map((r) => r.querySelectorAll('td')[2]?.textContent)).toEqual(['free-roll', 'spell-learning', 'maneuver']);
    expect(rows[1]?.textContent).toContain('52');
    fireEvent.change(within(panel).getByLabelText('Campaign'), { target: { value: 'camp-2' } });
    await within(panel).findByText('No rolls saved yet.');
  });

  it('player view: own rolls only, numbers hidden where fairness was 0.8 or below', async () => {
    const panel = await openAudit('player');
    const rows = await within(panel).findAllByRole('row');
    expect(rows).toHaveLength(3); // header + maneuver (Rules Lawyer, shown) + spell learning (Chronicler, hidden)
    expect(rows[1]?.textContent).toContain('Hidden by the GM');
    expect(rows[2]?.textContent).toContain('81');
    expect(within(panel).queryByText('free-roll')).toBeNull();
    expect(within(panel).queryByLabelText('Campaign')).toBeNull();
  });
});

describe('export and import from the app', () => {
  function captureDownloads(): { files: { name: string; blob: Blob }[] } {
    const files: { name: string; blob: Blob }[] = [];
    let last: Blob | undefined;
    Object.assign(URL, { createObjectURL: (blob: Blob) => { last = blob; return 'blob:test'; }, revokeObjectURL: () => undefined });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      if (last !== undefined) files.push({ name: this.download, blob: last });
    });
    return { files };
  }

  it('exports the open campaign as JSON that imports back to the same state', async () => {
    const { ctx, persistence } = await createTestPersistence();
    ctx.store.save(testSnapshot());
    const downloads = captureDownloads();
    render(<App persistence={persistence} fetchImpl={narrate} now={() => at} newId={newId} />);
    await screen.findByDisplayValue('The Long Road');
    fireEvent.click(screen.getByRole('button', { name: 'Export JSON' }));
    const [file] = downloads.files;
    expect(file?.name).toBe('the-long-road.json');
    const restored = importCampaignJson(await (file?.blob ?? new Blob()).text());
    expect({ ...restored, updatedAt: '' }).toEqual(JSON.parse(JSON.stringify({ ...testSnapshot(), updatedAt: '' })));
  });

  it('exports .sqlite and imports a backup as a new campaign without overwriting', async () => {
    const { ctx, persistence } = await createTestPersistence();
    ctx.store.save(testSnapshot());
    const downloads = captureDownloads();
    render(<App persistence={persistence} fetchImpl={narrate} now={() => at} newId={newId} />);
    await screen.findByDisplayValue('The Long Road');
    fireEvent.click(screen.getByRole('button', { name: 'Export .sqlite' }));
    await waitFor(() => expect(downloads.files).toHaveLength(1));
    expect(downloads.files[0]?.name).toBe('the-long-road.sqlite');

    const backup: CampaignSnapshot = testSnapshot({ id: 'camp-9', name: 'From backup', personality: { ...RULES_LAWYER.personality } });
    const file = new File([exportCampaignJson(backup)], 'backup.json', { type: 'application/json' });
    await act(async () => {
      fireEvent.change(screen.getByLabelText('Import a campaign file'), { target: { files: [file] } });
      await Promise.resolve();
    });
    await screen.findByText('Imported “From backup”. Open it from Campaigns….');
    expect(ctx.store.list().map((c) => c.name).sort()).toEqual(['From backup', 'The Long Road']);
    expect(screen.getByDisplayValue('The Long Road')).toBeTruthy();
  });

  it('reports an import that is not a campaign file', async () => {
    const { persistence } = await createTestPersistence();
    render(<App persistence={persistence} fetchImpl={narrate} now={() => at} newId={newId} />);
    await screen.findByDisplayValue('My first campaign');
    const file = new File(['{"format":"something-else"}'], 'notes.json', { type: 'application/json' });
    fireEvent.change(screen.getByLabelText('Import a campaign file'), { target: { files: [file] } });
    await screen.findByText(/^Import failed: file: unknown field|^Import failed: file.format/);
  });
});
