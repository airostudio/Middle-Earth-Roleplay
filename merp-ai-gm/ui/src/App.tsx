import { useRef, useState } from 'react';
import { attemptSpellListLearning, cryptoRandomSource, resolveManeuver, rollD100, type Character, type EngineResult, type RandomSource } from '../../engine';
import { CHRONICLER, processEngineResult, type NarrativeContext, type PersonalityVector } from '../../gm-controller';
import { ActionPanel, type PlayerAction } from './components/ActionPanel';
import { CharacterSheet } from './components/CharacterSheet';
import { CombatLog, type ViewMode } from './components/CombatLog';
import { DiceRoller, type DiceRoll } from './components/DiceRoller';
import { GMPersonalityPanel } from './components/GMPersonalityPanel';
import { NarrationPanel, type NarrationItem } from './components/NarrationPanel';
import { MapPlaceholder, npcList, ScenePanel, type SceneSettings } from './components/ScenePanel';
import { Icon } from './icons';
import type { CombatLogEntry } from './log-format';
import { requestNarration } from './narration-client';
import { SAMPLE_CHARACTER } from './sample-character';

const MAX_SCENE_CHARS = 600;

/** Run a player action through the engine. Rolls come from the engine's crypto source, never from the UI. */
function resolveAction(action: PlayerAction, random: RandomSource): { action: string; result: EngineResult } {
  if (action.type === 'maneuver') {
    const result = resolveManeuver({
      kind: action.kind, roll: rollD100(random), skillBonus: action.skillBonus, difficulty: action.difficulty,
      ...(action.kind === 'moving' && action.failureConsequence !== '' ? { failureConsequence: action.failureConsequence } : {}),
    });
    return { action: `${action.kind === 'static' ? 'Static' : 'Moving'} maneuver (${action.difficulty})`, result: { kind: 'maneuver', result } };
  }
  return { action: 'Spell list learning', result: { kind: 'spell-learning', result: attemptSpellListLearning({ ranks: action.ranks, roll: rollD100(random) }) } };
}

export interface AppProps {
  readonly fetchImpl?: typeof fetch;
  readonly random?: RandomSource;
  readonly now?: () => Date;
  readonly initialView?: ViewMode;
}

export function App(props: AppProps): React.JSX.Element {
  const random = props.random ?? cryptoRandomSource;
  const [view, setView] = useState<ViewMode>(props.initialView ?? 'player');
  const [sheetOpen, setSheetOpen] = useState(true);
  const [character, setCharacter] = useState<Character>(SAMPLE_CHARACTER);
  const [personality, setPersonality] = useState<PersonalityVector>({ ...CHRONICLER.personality });
  const [scene, setScene] = useState<SceneSettings>({ location: 'The Misty Mountains', npcs: '' });
  const [log, setLog] = useState<readonly CombatLogEntry[]>([]);
  const [narrations, setNarrations] = useState<readonly NarrationItem[]>([]);
  const [dice, setDice] = useState<readonly DiceRoll[]>([]);
  const [busy, setBusy] = useState(false);
  const nextId = useRef(0);

  const actor = character.name.trim();
  const location = scene.location.trim();

  const act = (playerAction: PlayerAction): void => {
    const id = `action-${String(++nextId.current)}`;
    const { action, result } = resolveAction(playerAction, random);
    const directive = processEngineResult(result, personality, { scene: location, actor });
    setLog((l) => [...l, { id, at: props.now?.() ?? new Date(), actor, action, engineResult: result, directive }]);
    setNarrations((n) => [...n, { id, state: 'pending' }]);

    const narrative: NarrativeContext = {
      recentScenes: narrations.flatMap((n) => (n.state === 'done' ? [n.narration.narrativeText.slice(0, MAX_SCENE_CHARS)] : [])).slice(-3),
      location,
      activeNpcs: npcList(scene),
      characters: [{ name: actor, stats: Object.fromEntries(character.stats.map((s) => [s.id, s.value])) }],
    };
    setBusy(true);
    requestNarration({ engineResult: result, personality, actor, narrative }, props.fetchImpl)
      .then((narration) => setNarrations((n) => n.map((item) => (item.id === id ? { id, state: 'done', narration } : item))))
      .catch((error: unknown) => {
        const message = error instanceof Error ? error.message : String(error);
        setNarrations((n) => n.map((item) => (item.id === id ? { id, state: 'failed', error: message } : item)));
      })
      .finally(() => setBusy(false));
  };

  const layoutClass = `layout${view === 'player' ? ' player' : ''}${sheetOpen ? '' : ' sheet-collapsed'}`;
  return (
    <>
      <header className="app-header">
        <div>
          <h1>MERP AI Gamemaster</h1>
          <p className="hint">The rules engine decides every outcome. The combat log is the record; the narration is flavor.</p>
        </div>
        <div className="view-switch" role="group" aria-label="View">
          <button type="button" aria-pressed={view === 'player'} onClick={() => setView('player')}><Icon name="eye" />Player view</button>
          <button type="button" aria-pressed={view === 'gm'} onClick={() => setView('gm')}><Icon name="crown" />GM view</button>
        </div>
      </header>
      <main className={layoutClass}>
        <aside className="panel" aria-label="Character sheet">
          <div className="panel-head">
            {sheetOpen && <h2><Icon name="person" />Character</h2>}
            <button
              type="button" className="collapse-toggle" aria-expanded={sheetOpen}
              aria-label={sheetOpen ? 'Collapse character sheet' : 'Expand character sheet'}
              onClick={() => setSheetOpen((o) => !o)}
            >
              <Icon name={sheetOpen ? 'chevron-left' : 'chevron-right'} />
            </button>
          </div>
          {sheetOpen && <CharacterSheet character={character} onChange={setCharacter} />}
        </aside>
        <div className="column">
          <MapPlaceholder scene={scene} />
          <ActionPanel onAction={act} disabled={busy || actor === '' || location === ''} />
          <NarrationPanel items={narrations} />
          <CombatLog entries={log} view={view} />
        </div>
        {view === 'gm' && (
          <div className="column" data-testid="gm-panel">
            <DiceRoller history={dice} onRoll={(r) => setDice((d) => [...d, r])} random={random} />
            <GMPersonalityPanel value={personality} onChange={setPersonality} />
            <ScenePanel scene={scene} onChange={setScene} />
          </div>
        )}
      </main>
    </>
  );
}
