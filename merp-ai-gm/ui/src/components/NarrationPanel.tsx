import type { NarrationResponse } from '../../../gm-controller';

export type NarrationItem =
  | { readonly id: string; readonly label: string; readonly state: 'pending' }
  | { readonly id: string; readonly label: string; readonly state: 'done'; readonly narration: NarrationResponse }
  | { readonly id: string; readonly label: string; readonly state: 'failed'; readonly error: string };

/** UI-05: the GM's narration. Flavor only, in its own panel, never mixed into the mechanical log. */
export function NarrationPanel(props: { readonly items: readonly NarrationItem[] }): React.JSX.Element {
  return (
    <section className="panel narration" aria-labelledby="narration-heading" data-testid="narration-panel">
      <h2 id="narration-heading">Narration</h2>
      {props.items.length === 0 ? <p className="hint">The tale has not begun.</p> : (
        <ol className="log">
          {[...props.items].reverse().map((item) => (
            <li key={item.id} className="narration-entry">
              {item.state === 'pending' && <p className="hint">The GM considers what happened…</p>}
              {item.state === 'failed' && <p className="hint">Narration unavailable ({item.error}). The mechanical log has the result.</p>}
              {item.state === 'done' && (
                <>
                  <p>{item.narration.narrativeText}</p>
                  {item.narration.npcDialogue !== null && <blockquote>“{item.narration.npcDialogue}”</blockquote>}
                  {item.narration.source === 'fallback' && <p className="hint">Template narration (the AI narrator was unavailable).</p>}
                </>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
