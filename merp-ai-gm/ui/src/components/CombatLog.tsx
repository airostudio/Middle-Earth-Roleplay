import type { EngineResult, RollAuditEntry } from '../../../engine';
import { formatTime, resultSummary, type CombatLogEntry } from '../log-format';
import { Icon } from '../icons';

export type ViewMode = 'player' | 'gm';

function auditOf(r: EngineResult): readonly RollAuditEntry[] {
  return r.kind === 'attack' || r.kind === 'maneuver' || r.kind === 'spell-learning' ? r.result.audit : [];
}

const signed = (v: number): string => (v < 0 ? `−${Math.abs(v)}` : `+${v}`);

/** Attack-specific facts: roll, OB, DB, table used, raw table result. */
function AttackFacts(props: { readonly r: EngineResult }): React.JSX.Element | null {
  if (props.r.kind !== 'attack') return null;
  const a = props.r.result;
  return (
    <dl className="sheet-grid">
      <dt>Roll</dt><dd>{a.roll}</dd>
      <dt>OB</dt><dd>{signed(a.ob)}</dd>
      <dt>DB</dt><dd>{signed(-a.db)}</dd>
      <dt>Total</dt><dd>{a.total}</dd>
      <dt>Table used</dt><dd>{a.fumble === null ? `${a.attackTableId} (${a.armorType})` : `${a.fumble.tableId} ${a.fumble.tableName}`}</dd>
      <dt>Raw result</dt><dd>{a.fumble === null ? a.rawTableResult ?? '—' : `${a.fumble.row}: ${a.fumble.description}`}</dd>
    </dl>
  );
}

function Breakdown(props: { readonly entry: CombatLogEntry; readonly lines: readonly string[] }): React.JSX.Element {
  const audit = auditOf(props.entry.engineResult);
  return (
    <div className="breakdown">
      <AttackFacts r={props.entry.engineResult} />
      {audit.length === 0 ? <p className="hint">No dice were rolled.</p> : (
        <table aria-label="Roll audit">
          <thead><tr><th>Roll</th><th>d100</th><th>Modifiers</th><th>Total</th><th>Table</th><th>Row</th><th>Result</th></tr></thead>
          <tbody>
            {audit.map((a) => (
              <tr key={a.id}>
                <td>{a.purpose}</td>
                <td className="num">{a.roll}</td>
                <td>{a.modifiers.length === 0 ? '—' : a.modifiers.map((m) => `${signed(m.value)} ${m.label}`).join(', ')}</td>
                <td className="num">{a.total}</td>
                <td>{a.table ?? '—'}</td>
                <td>{a.row ?? '—'}</td>
                <td>{a.result}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <pre className="mechanical">{props.lines.join('\n')}</pre>
    </div>
  );
}

/**
 * UI-02: the scrolling, timestamped mechanical log: "[time] [actor] [action] → [result]".
 * Audit on (fairness > 0.8) or GM view: full entries that expand to the roll breakdown.
 * Audit off in player view: narrative summaries only (outcome words, no numbers, no breakdown).
 */
export function CombatLog(props: { readonly entries: readonly CombatLogEntry[]; readonly view: ViewMode }): React.JSX.Element {
  return (
    <section className="panel" aria-labelledby="log-heading" data-testid="combat-log">
      <div className="panel-head">
        <h2 id="log-heading"><Icon name="list" />Combat log</h2>
        {props.view === 'gm' && <span className="hint">GM view: full audit</span>}
      </div>
      <div className="log-scroll" tabIndex={0} aria-label="Combat log entries">
        {props.entries.length === 0 ? <p className="hint">No actions yet.</p> : (
          <ol className="log">
            {[...props.entries].reverse().map((entry) => {
              const d = entry.directive;
              const visible = props.view === 'gm' || d.playerVisibleAudit;
              const line = (
                <span className="log-line">
                  <time dateTime={entry.at.toISOString()}>[{formatTime(entry.at)}]</time>
                  {entry.actor} · {entry.action} → {resultSummary(entry.engineResult, d, visible)}
                </span>
              );
              const lines = props.view === 'gm' ? [...d.log.player, ...d.log.gmOnly] : d.log.player;
              return (
                <li key={entry.id} className="log-entry" data-testid="log-entry">
                  {visible ? (
                    <details>
                      <summary>{line}</summary>
                      <Breakdown entry={entry} lines={lines} />
                    </details>
                  ) : line}
                </li>
              );
            })}
          </ol>
        )}
      </div>
      {props.view === 'player' && props.entries.some((e) => !e.directive.playerVisibleAudit) && (
        <p className="hint">This GM keeps rolls hidden (fairness 0.8 or below): you see outcomes only.</p>
      )}
    </section>
  );
}
