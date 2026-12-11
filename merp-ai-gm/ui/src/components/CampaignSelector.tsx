import { useState } from 'react';
import type { CampaignSummary } from '../../../campaigns/snapshot';
import { Icon } from '../icons';

const PRESET_NAME: Readonly<Record<string, string>> = {
  'rules-lawyer': 'Hardnosed', 'physics-bender': 'Jovial', chronicler: 'Chronicler', custom: 'Custom GM',
};

export function formatSavedAt(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

/** Shown on start when more than one campaign is saved, and from the campaign bar. */
export function CampaignSelector(props: {
  readonly campaigns: readonly CampaignSummary[];
  readonly currentId: string | null;
  readonly error: string | null;
  readonly onOpen: (id: string) => void;
  readonly onCreate: (name: string) => void;
  readonly onImport: (file: File) => void;
  readonly onCancel?: () => void;
}): React.JSX.Element {
  const [name, setName] = useState('');
  return (
    <main className="selector">
      <section className="panel" aria-labelledby="selector-heading">
        <h2 id="selector-heading"><Icon name="book" />Choose a campaign</h2>
        {props.error !== null && <p role="alert" className="error">{props.error}</p>}
        {props.campaigns.length === 0 ? <p className="hint">No campaigns are saved in this browser.</p> : (
          <ul className="campaign-list" aria-label="Saved campaigns">
            {props.campaigns.map((c) => (
              <li key={c.id}>
                <div>
                  <strong>{c.name}</strong>{c.id === props.currentId && <span className="hint"> (open)</span>}
                  <div className="hint">
                    {c.characterNames.join(', ')} · {PRESET_NAME[c.gmPreset] ?? c.gmPreset} · last saved {formatSavedAt(c.updatedAt)}
                  </div>
                </div>
                <button type="button" onClick={() => props.onOpen(c.id)} aria-label={`Open ${c.name}`}>Open</button>
              </li>
            ))}
          </ul>
        )}
        <form className="selector-new" onSubmit={(e) => { e.preventDefault(); props.onCreate(name.trim() === '' ? 'New campaign' : name.trim()); }}>
          <label>New campaign <input value={name} maxLength={80} placeholder="Name" onChange={(e) => setName(e.target.value)} /></label>
          <button type="submit">Start</button>
        </form>
        <div className="selector-actions">
          <label className="file-button">
            <Icon name="upload" />Import a backup (.json or .sqlite)
            <input type="file" accept=".json,.sqlite,.sqlite3,.db,application/json" onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file !== undefined) props.onImport(file);
            }} />
          </label>
          {props.onCancel !== undefined && <button type="button" onClick={props.onCancel}>Back to the game</button>}
        </div>
      </section>
    </main>
  );
}
