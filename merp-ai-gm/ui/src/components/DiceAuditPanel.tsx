import { useEffect, useState } from 'react';
import type { CampaignPersistence } from '../../../campaigns/client';
import { playerAuditView, type CampaignSummary, type DiceAuditRow, type PlayerAuditRow } from '../../../campaigns/snapshot';
import { Icon } from '../icons';
import { formatTime } from '../log-format';
import type { ViewMode } from './CombatLog';

const signed = (v: number): string => (v < 0 ? `−${Math.abs(v)}` : `+${v}`);

function time(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : `${d.toLocaleDateString()} ${formatTime(d)}`;
}

type Loaded = { readonly campaignId: string; readonly rows: readonly DiceAuditRow[] } | { readonly campaignId: string; readonly error: string };

/**
 * The saved dice_audit table. GM view: every roll of any campaign in this browser.
 * Player view: the open campaign only, filtered by playerAuditView (own rolls listed; numbers only
 * when the GM's fairness was above 0.8 at the time, as in the combat log).
 */
export function DiceAuditPanel(props: {
  readonly persistence: CampaignPersistence;
  readonly view: ViewMode;
  readonly currentCampaignId: string;
  readonly ownCharacterIds: readonly string[];
  /** Changes after each save, so the table follows the game. */
  readonly refreshKey: unknown;
}): React.JSX.Element {
  const { persistence, view, currentCampaignId } = props;
  const [chosen, setChosen] = useState(currentCampaignId);
  const [campaigns, setCampaigns] = useState<readonly CampaignSummary[]>([]);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const campaignId = view === 'gm' ? chosen : currentCampaignId;

  useEffect(() => {
    if (view !== 'gm') return;
    let live = true;
    persistence.list().then((list) => { if (live) setCampaigns(list); }, () => undefined);
    return () => { live = false; };
  }, [persistence, view, props.refreshKey]);

  useEffect(() => {
    let live = true;
    persistence.diceAudit(campaignId).then(
      (rows) => { if (live) setLoaded({ campaignId, rows }); },
      (error: unknown) => { if (live) setLoaded({ campaignId, error: error instanceof Error ? error.message : String(error) }); },
    );
    return () => { live = false; };
  }, [persistence, campaignId, props.refreshKey]);

  const current = loaded?.campaignId === campaignId ? loaded : null;
  return (
    <section className="panel" aria-labelledby="audit-heading" data-testid="dice-audit">
      <div className="panel-head">
        <h2 id="audit-heading"><Icon name="ledger" />Dice audit</h2>
        {view === 'gm' && (
          <label>Campaign
            <select value={chosen} onChange={(e) => setChosen(e.target.value)}>
              {(campaigns.some((c) => c.id === currentCampaignId) ? campaigns : [{ id: currentCampaignId, name: 'This campaign' }, ...campaigns])
                .map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
        )}
      </div>
      {current === null ? <p className="hint">Loading…</p> : 'error' in current ? <p role="alert" className="error">{current.error}</p> : (
        view === 'gm' ? <GmAuditTable rows={current.rows} /> : <PlayerAuditTable rows={playerAuditView(current.rows, props.ownCharacterIds)} />
      )}
    </section>
  );
}

function GmAuditTable(props: { readonly rows: readonly DiceAuditRow[] }): React.JSX.Element {
  if (props.rows.length === 0) return <p className="hint">No rolls saved yet.</p>;
  return (
    <div className="audit-scroll">
      <table aria-label="Dice audit">
        <thead><tr><th>Time</th><th>Actor</th><th>Roll for</th><th>d100</th><th>Mod</th><th>Total</th><th>Table</th><th>Result</th><th>Players</th></tr></thead>
        <tbody>
          {[...props.rows].reverse().map((r) => (
            <tr key={r.id}>
              <td>{time(r.timestamp)}</td><td>{r.actor}</td><td>{r.purpose}</td>
              <td className="num">{r.roll}</td><td className="num">{signed(r.modifier)}</td><td className="num">{r.total}</td>
              <td>{r.tableUsed ?? '—'}</td><td>{r.resultSummary}</td><td>{r.playerVisible ? 'shown' : 'hidden'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PlayerAuditTable(props: { readonly rows: readonly PlayerAuditRow[] }): React.JSX.Element {
  if (props.rows.length === 0) return <p className="hint">No rolls you can see yet.</p>;
  return (
    <div className="audit-scroll">
      <table aria-label="Dice audit">
        <thead><tr><th>Time</th><th>Actor</th><th>Roll for</th><th>d100</th><th>Mod</th><th>Total</th><th>Result</th></tr></thead>
        <tbody>
          {[...props.rows].reverse().map((v) => (
            <tr key={v.row.id}>
              <td>{time(v.row.timestamp)}</td><td>{v.row.actor}</td><td>{v.row.purpose}</td>
              {v.numbers ? (
                <><td className="num">{v.row.roll}</td><td className="num">{signed(v.row.modifier)}</td><td className="num">{v.row.total}</td><td>{v.row.resultSummary}</td></>
              ) : <td colSpan={4} className="hint">Hidden by the GM (fairness 0.8 or below)</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
