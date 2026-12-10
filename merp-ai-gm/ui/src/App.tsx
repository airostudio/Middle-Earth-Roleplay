import { useEffect, useState } from 'react';

type ApiStatus = 'checking' | 'ok' | 'unreachable';

/**
 * Placeholder shell. Panels (character sheet, combat log, dice roller,
 * GM preset selector, narration panel) are tracked in ../../FEATURES.md.
 */
export function App(): React.JSX.Element {
  const [apiStatus, setApiStatus] = useState<ApiStatus>('checking');

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/health', { signal: controller.signal })
      .then((res) => setApiStatus(res.ok ? 'ok' : 'unreachable'))
      .catch(() => {
        if (!controller.signal.aborted) setApiStatus('unreachable');
      });
    return () => controller.abort();
  }, []);

  return (
    <main style={{ fontFamily: 'Georgia, serif', padding: '2rem' }}>
      <h1>MERP AI Gamemaster</h1>
      <p>Project scaffold. No features implemented yet.</p>
      <p style={{ opacity: 0.6 }}>API: {apiStatus}</p>
    </main>
  );
}
