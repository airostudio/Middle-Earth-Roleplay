import { useState } from 'react';
import type { EngineResult, RollAuditEntry } from '../../../engine';
import type { NarrationDirective } from '../../../gm-controller';

export interface LogEntry {
  readonly id: string;
  readonly label: string;
  readonly engineResult: EngineResult;
  readonly directive: NarrationDirective;
}

function auditOf(r: EngineResult): readonly RollAuditEntry[] {
  return r.kind === 'attack' || r.kind === 'maneuver' || r.kind === 'spell-learning' ? r.result.audit : [];
}

const signed = (v: number): string => (v < 0 ? `−${Math.abs(v)}` : `+${v}`);

function AuditTable(props: { readonly audit: readonly RollAuditEntry[] }): React.JSX.Element {
  if (props.audit.length === 0) return <p className="hint">No dice were rolled.</p>;
  return (
    <table className="audit">
      <thead><tr><th>Roll</th><th>d100</th><th>Modifiers</th><th>Total</th><th>Table</th><th>Row</th><th>Result</th></tr></thead>
      <tbody>
        {props.audit.map((a) => (
          <tr key={a.id}>
            <td>{a.purpose}</td>
            <td>{a.roll}</td>
            <td>{a.modifiers.length === 0 ? '—' : a.modifiers.map((m) => `${signed(m.value)} ${m.label}`).join(', ')}</td>
            <td>{a.total}</td>
            <td>{a.table ?? '—'}</td>
            <td>{a.row ?? '—'}</td>
            <td>{a.result}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Entry(props: { readonly entry: LogEntry; readonly showGmOnly: boolean }): React.JSX.Element {
  const { entry, showGmOnly } = props;
  const d = entry.directive;
  const lines = d.playerVisibleAudit ? d.log.player : showGmOnly ? d.log.gmOnly : [];
  return (
    <li className="log-entry">
      <strong>{entry.label}</strong>
      {lines.length === 0 ? (
        <p className="hint">Rolls hidden by this GM (fairness 0.8 or below).</p>
      ) : (
        <>
          {!d.playerVisibleAudit && <p className="hint">GM-only log</p>}
          <pre className="mechanical">{lines.join('\n')}</pre>
          <details>
            <summary>Roll details</summary>
            <AuditTable audit={auditOf(entry.engineResult)} />
          </details>
        </>
      )}
    </li>
  );
}

/** UI-02: the engine's record, kept apart from narration. Entries expand to their roll audit records. */
export function MechanicalLog(props: { readonly entries: readonly LogEntry[] }): React.JSX.Element {
  const [showGmOnly, setShowGmOnly] = useState(false);
  return (
    <section className="panel" aria-labelledby="log-heading" data-testid="mechanical-log">
      <h2 id="log-heading">Mechanical log</h2>
      <label className="hint">
        <input type="checkbox" checked={showGmOnly} onChange={(e) => setShowGmOnly(e.target.checked)} /> Reveal GM-only rolls
      </label>
      {props.entries.length === 0 ? <p className="hint">No actions yet.</p> : (
        <ol className="log">{[...props.entries].reverse().map((e) => <Entry key={e.id} entry={e} showGmOnly={showGmOnly} />)}</ol>
      )}
    </section>
  );
}
