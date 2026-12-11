import { useState } from 'react';
import { MANEUVER_DIFFICULTIES, type ManeuverDifficulty, type ManeuverKind } from '../../../engine';

export type PlayerAction =
  | { readonly type: 'maneuver'; readonly kind: ManeuverKind; readonly difficulty: ManeuverDifficulty; readonly skillBonus: number; readonly failureConsequence: string }
  | { readonly type: 'learn-spell-list'; readonly ranks: number };

export interface SceneSettings {
  readonly actor: string;
  readonly location: string;
  readonly npcs: string;
}

const DIFFICULTIES = Object.entries(MANEUVER_DIFFICULTIES) as [ManeuverDifficulty, { readonly name: string; readonly modifier: number }][];

function int(value: string): number {
  const n = Math.trunc(Number(value));
  return Number.isFinite(n) ? n : 0;
}

/** Scene settings and the actions the engine can resolve without rules tables. */
export function ActionPanel(props: {
  readonly scene: SceneSettings;
  readonly onSceneChange: (s: SceneSettings) => void;
  readonly onAction: (a: PlayerAction) => void;
  readonly busy: boolean;
}): React.JSX.Element {
  const { scene, onSceneChange, onAction, busy } = props;
  const [kind, setKind] = useState<ManeuverKind>('static');
  const [difficulty, setDifficulty] = useState<ManeuverDifficulty>('medium');
  const [skillBonus, setSkillBonus] = useState('25');
  const [consequence, setConsequence] = useState('falls');
  const [ranks, setRanks] = useState('2');
  const sceneReady = scene.actor.trim() !== '' && scene.location.trim() !== '';
  return (
    <section className="panel" aria-labelledby="action-heading">
      <h2 id="action-heading">Scene and actions</h2>
      <div className="fields">
        <label>Character <input value={scene.actor} maxLength={60} onChange={(e) => onSceneChange({ ...scene, actor: e.target.value })} /></label>
        <label>Location <input value={scene.location} maxLength={120} onChange={(e) => onSceneChange({ ...scene, location: e.target.value })} /></label>
        <label>NPCs present <input value={scene.npcs} placeholder="comma-separated" onChange={(e) => onSceneChange({ ...scene, npcs: e.target.value })} /></label>
      </div>
      <fieldset>
        <legend>Maneuver</legend>
        <label>Type{' '}
          <select value={kind} onChange={(e) => setKind(e.target.value === 'moving' ? 'moving' : 'static')}>
            <option value="static">Static</option>
            <option value="moving">Moving</option>
          </select>
        </label>
        <label>Difficulty{' '}
          <select aria-label="Difficulty" value={difficulty} onChange={(e) => setDifficulty(e.target.value as ManeuverDifficulty)}>
            {DIFFICULTIES.map(([id, d]) => <option key={id} value={id}>{d.name} ({d.modifier >= 0 ? '+' : ''}{d.modifier})</option>)}
          </select>
        </label>
        <label>Skill bonus <input type="number" value={skillBonus} onChange={(e) => setSkillBonus(e.target.value)} /></label>
        {kind === 'moving' && <label>On failure <input value={consequence} maxLength={200} onChange={(e) => setConsequence(e.target.value)} /></label>}
        <button
          type="button" disabled={busy || !sceneReady}
          onClick={() => onAction({ type: 'maneuver', kind, difficulty, skillBonus: int(skillBonus), failureConsequence: consequence.trim() })}
        >Roll maneuver</button>
      </fieldset>
      <fieldset>
        <legend>Spell list learning</legend>
        <label>Ranks <input type="number" min={0} value={ranks} onChange={(e) => setRanks(e.target.value)} /></label>
        <button type="button" disabled={busy || !sceneReady} onClick={() => onAction({ type: 'learn-spell-list', ranks: Math.max(0, int(ranks)) })}>Attempt to learn</button>
      </fieldset>
      <fieldset disabled>
        <legend>Attack</legend>
        <p className="hint">Needs the attack and critical tables, which aren't transcribed yet (DATA-01, DATA-02).</p>
      </fieldset>
    </section>
  );
}
