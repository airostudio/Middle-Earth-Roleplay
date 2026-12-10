/**
 * Placeholder shell. Panels (character sheet, combat log, dice roller,
 * GM preset selector, narration panel) are tracked in ../../FEATURES.md.
 */
export function App(): React.JSX.Element {
  const versions = window.merp?.versions;
  return (
    <main style={{ fontFamily: 'Georgia, serif', padding: '2rem' }}>
      <h1>MERP AI Gamemaster</h1>
      <p>Project scaffold. No features implemented yet.</p>
      {versions ? (
        <p style={{ opacity: 0.6 }}>
          Electron {versions.electron} · Node {versions.node} · Chromium {versions.chrome}
        </p>
      ) : null}
    </main>
  );
}
