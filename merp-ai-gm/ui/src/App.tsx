import { useRef, useState } from 'react';
import { attemptSpellListLearning, cryptoRandomSource, resolveManeuver, rollD100, type EngineResult } from '../../engine';
import { CHRONICLER, processEngineResult, type NarrativeContext, type PersonalityVector } from '../../gm-controller';
import { ActionPanel, type PlayerAction, type SceneSettings } from './components/ActionPanel';
import { MechanicalLog, type LogEntry } from './components/MechanicalLog';
import { NarrationPanel, type NarrationItem } from './components/NarrationPanel';
import { PersonalityPanel } from './components/PersonalityPanel';
import { requestNarration } from './narration-client';

const MAX_SCENE_CHARS = 600;

/** Run a player action through the engine. The UI never makes up numbers: rolls come from the engine's crypto source. */
function resolveAction(action: PlayerAction): { label: string; result: EngineResult } {
  if (action.type === 'maneuver') {
    const result = resolveManeuver({
      kind: action.kind, roll: rollD100(cryptoRandomSource), skillBonus: action.skillBonus, difficulty: action.difficulty,
      ...(action.kind === 'moving' && action.failureConsequence !== '' ? { failureConsequence: action.failureConsequence } : {}),
    });
    return { label: `${action.kind === 'static' ? 'Static' : 'Moving'} maneuver (${action.difficulty})`, result: { kind: 'maneuver', result } };
  }
  return { label: 'Spell list learning', result: { kind: 'spell-learning', result: attemptSpellListLearning({ ranks: action.ranks, roll: rollD100(cryptoRandomSource) }) } };
}

export function App(props: { readonly fetchImpl?: typeof fetch }): React.JSX.Element {
  const [personality, setPersonality] = useState<PersonalityVector>({ ...CHRONICLER.personality });
  const [scene, setScene] = useState<SceneSettings>({ actor: 'Beren', location: 'The Misty Mountains', npcs: '' });
  const [log, setLog] = useState<readonly LogEntry[]>([]);
  const [narrations, setNarrations] = useState<readonly NarrationItem[]>([]);
  const [busy, setBusy] = useState(false);
  const nextId = useRef(0);

  const act = (action: PlayerAction): void => {
    const id = `action-${++nextId.current}`;
    const actor = scene.actor.trim();
    const location = scene.location.trim();
    const { label, result } = resolveAction(action);
    const directive = processEngineResult(result, personality, { scene: location, actor });
    setLog((l) => [...l, { id, label: `${actor}: ${label}`, engineResult: result, directive }]);
    setNarrations((n) => [...n, { id, label, state: 'pending' }]);

    const recentScenes = narrations
      .flatMap((n) => (n.state === 'done' ? [n.narration.narrativeText.slice(0, MAX_SCENE_CHARS)] : []))
      .slice(-3);
    const narrative: NarrativeContext = {
      recentScenes, location,
      activeNpcs: scene.npcs.split(',').map((s) => s.trim()).filter((s) => s !== '').slice(0, 6),
      characters: [{ name: actor, stats: {} }],
    };
    setBusy(true);
    requestNarration({ engineResult: result, personality, actor, narrative }, props.fetchImpl)
      .then((narration) => setNarrations((n) => n.map((item) => (item.id === id ? { id, label, state: 'done', narration } : item))))
      .catch((error: unknown) => {
        const message = error instanceof Error ? error.message : String(error);
        setNarrations((n) => n.map((item) => (item.id === id ? { id, label, state: 'failed', error: message } : item)));
      })
      .finally(() => setBusy(false));
  };

  return (
    <main>
      <header>
        <h1>MERP AI Gamemaster</h1>
        <p className="hint">The rules engine decides every outcome. The mechanical log is the record; the narration is flavor.</p>
      </header>
      <div className="layout">
        <div className="column">
          <PersonalityPanel value={personality} onChange={setPersonality} />
          <ActionPanel scene={scene} onSceneChange={setScene} onAction={act} busy={busy} />
        </div>
        <div className="column">
          <NarrationPanel items={narrations} />
          <MechanicalLog entries={log} />
        </div>
      </div>
    </main>
  );
}
