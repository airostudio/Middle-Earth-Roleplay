import type { StorageInfo } from '../../../campaigns/protocol';
import { Icon } from '../icons';
import { formatTime } from '../log-format';
import type { SaveStatus } from '../use-autosave';

function statusText(s: SaveStatus): string {
  switch (s.state) {
    case 'idle': return 'Saved';
    case 'saving': return 'Saving…';
    case 'saved': return `Saved at ${formatTime(s.at)}`;
    case 'error': return `Not saved: ${s.message}`;
  }
}

/** The open campaign: its name, save status, and backup actions. */
export function CampaignBar(props: {
  readonly name: string;
  readonly onRename: (name: string) => void;
  readonly status: SaveStatus;
  readonly storage: StorageInfo | null;
  readonly auditOpen: boolean;
  readonly onToggleAudit: () => void;
  readonly onSwitch: () => void;
  readonly onExportJson: () => void;
  readonly onExportSqlite: () => void;
  readonly onImport: (file: File) => void;
  readonly message: string | null;
}): React.JSX.Element {
  return (
    <section className="campaign-bar" aria-label="Campaign controls">
      <label><Icon name="book" />Campaign <input value={props.name} maxLength={80} onChange={(e) => props.onRename(e.target.value)} /></label>
      <span className={`save-status${props.status.state === 'error' ? ' error' : ''}`} role="status" data-testid="save-status">{statusText(props.status)}</span>
      <div className="bar-actions">
        <button type="button" onClick={props.onSwitch}>Campaigns…</button>
        <button type="button" aria-pressed={props.auditOpen} onClick={props.onToggleAudit}><Icon name="ledger" />Dice audit</button>
        <button type="button" onClick={props.onExportJson}><Icon name="download" />Export JSON</button>
        <button type="button" onClick={props.onExportSqlite}><Icon name="download" />Export .sqlite</button>
        <label className="file-button">
          <Icon name="upload" />Import
          <input type="file" aria-label="Import a campaign file" accept=".json,.sqlite,.sqlite3,.db,application/json" onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file !== undefined) props.onImport(file);
          }} />
        </label>
      </div>
      {props.storage?.warning != null && <p role="alert" className="error bar-note">{props.storage.warning}</p>}
      {props.message !== null && <p role="status" className="hint bar-note">{props.message}</p>}
    </section>
  );
}
