import { Icon } from '../icons';

export interface SceneSettings {
  readonly location: string;
  readonly npcs: string;
}

export function npcList(scene: SceneSettings): string[] {
  return scene.npcs.split(',').map((s) => s.trim()).filter((s) => s !== '').slice(0, 6);
}

/** GM-only: where the story is and who is present. */
export function ScenePanel(props: { readonly scene: SceneSettings; readonly onChange: (s: SceneSettings) => void }): React.JSX.Element {
  const { scene, onChange } = props;
  return (
    <section className="panel" aria-labelledby="scene-heading">
      <h2 id="scene-heading"><Icon name="map" />Scene</h2>
      <div className="stack">
        <label>Location <input value={scene.location} maxLength={120} onChange={(e) => onChange({ ...scene, location: e.target.value })} /></label>
        <label>NPCs present <input value={scene.npcs} placeholder="comma-separated" onChange={(e) => onChange({ ...scene, npcs: e.target.value })} /></label>
      </div>
    </section>
  );
}

/** Center placeholder until maps exist: shows the scene. */
export function MapPlaceholder(props: { readonly scene: SceneSettings }): React.JSX.Element {
  const npcs = npcList(props.scene);
  return (
    <section className="panel map" aria-label="Map">
      <div>
        <Icon name="map" />
        <p><strong>{props.scene.location || 'Unknown place'}</strong></p>
        <p className="hint">{npcs.length === 0 ? 'No one else is here.' : `Present: ${npcs.join(', ')}`}</p>
        <p className="hint">Map: not built yet.</p>
      </div>
    </section>
  );
}
