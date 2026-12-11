import type { NarrationResponse } from '../../../gm-controller';
import { Icon } from '../icons';

export type NarrationItem =
  | { readonly id: string; readonly state: 'pending' }
  | { readonly id: string; readonly state: 'done'; readonly narration: NarrationResponse }
  | { readonly id: string; readonly state: 'failed'; readonly error: string };

/** UI-05: the GM's narration. Flavor only: its own panel and scroll, italic, no borders. */
export function NarrationPanel(props: { readonly items: readonly NarrationItem[] }): React.JSX.Element {
  return (
    <section className="panel narration" aria-labelledby="narration-heading" data-testid="narration-panel">
      <h2 id="narration-heading"><Icon name="quill" />Narration</h2>
      <div className="narration-scroll" data-testid="narration-scroll" tabIndex={0} aria-label="Narration" aria-live="polite">
        {props.items.length === 0 ? <p className="hint">The tale has not begun.</p> : (
          [...props.items].reverse().map((item) => (
            <article key={item.id} className="narration-entry">
              {item.state === 'pending' && <p className="hint">The GM considers what happened…</p>}
              {item.state === 'failed' && <p className="hint">Narration unavailable ({item.error}). The combat log has the result.</p>}
              {item.state === 'done' && (
                <>
                  <p>{item.narration.narrativeText}</p>
                  {item.narration.npcDialogue !== null && <blockquote>“{item.narration.npcDialogue}”</blockquote>}
                  {item.narration.source === 'fallback' && <p className="hint">Template narration (the AI narrator was unavailable).</p>}
                </>
              )}
            </article>
          ))
        )}
      </div>
    </section>
  );
}
