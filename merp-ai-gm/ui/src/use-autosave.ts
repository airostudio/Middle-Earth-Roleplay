import { useCallback, useEffect, useRef, useState } from 'react';
import type { CampaignPersistence } from '../../campaigns/client';
import type { CampaignSnapshot } from '../../campaigns/snapshot';

export type SaveStatus =
  | { readonly state: 'idle' }
  | { readonly state: 'saving' }
  | { readonly state: 'saved'; readonly at: Date }
  | { readonly state: 'error'; readonly message: string };

/** Typing in the scene, the sheet or the sliders saves after this pause. */
export const EDIT_SAVE_DELAY_MS = 500;

/**
 * Autosave. `milestone` changes on significant events (an action resolved, a narration settled, a die
 * rolled): those save at once. Any other change (scene, GM sliders, sheet edits) saves after a short pause.
 * Saves never overlap: a change during a save queues one more save of the latest state.
 * Returns the status and `flush`, which saves now and resolves when the latest state is stored.
 */
export function useAutosave(
  persistence: CampaignPersistence | undefined,
  build: (updatedAt: string) => CampaignSnapshot,
  stateKey: unknown,
  milestone: string,
  now: () => Date,
): { readonly status: SaveStatus; readonly flush: () => Promise<void> } {
  const [status, setStatus] = useState<SaveStatus>({ state: 'idle' });
  const buildRef = useRef(build);
  const nowRef = useRef(now);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const running = useRef<Promise<void> | null>(null);
  const again = useRef(false);
  const lastKey = useRef(stateKey);
  const lastMilestone = useRef(milestone);

  useEffect(() => {
    buildRef.current = build;
    nowRef.current = now;
  });

  const flush = useCallback((): Promise<void> => {
    clearTimeout(timer.current);
    if (persistence === undefined) return Promise.resolve();
    if (running.current !== null) {
      again.current = true;
      return running.current;
    }
    const run = async (): Promise<void> => {
      do {
        again.current = false;
        setStatus({ state: 'saving' });
        try {
          const at = nowRef.current();
          await persistence.save(buildRef.current(at.toISOString()));
          setStatus({ state: 'saved', at });
        } catch (error: unknown) {
          setStatus({ state: 'error', message: error instanceof Error ? error.message : String(error) });
        }
      } while (again.current);
      running.current = null;
    };
    running.current = run();
    return running.current;
  }, [persistence]);

  useEffect(() => {
    if (milestone !== lastMilestone.current) {
      lastMilestone.current = milestone;
      lastKey.current = stateKey;
      void flush();
      return;
    }
    // Unchanged state (e.g. the campaign just loaded) is already saved.
    if (stateKey === lastKey.current) return;
    lastKey.current = stateKey;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), EDIT_SAVE_DELAY_MS);
  }, [stateKey, milestone, flush]);

  // Don't lose a pending edit when the tab is hidden or closed.
  useEffect(() => {
    const onHide = (): void => {
      if (document.visibilityState === 'hidden') void flush();
    };
    document.addEventListener('visibilitychange', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      clearTimeout(timer.current);
    };
  }, [flush]);

  return { status, flush };
}
