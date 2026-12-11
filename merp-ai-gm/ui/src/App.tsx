import { useEffect, useMemo, useRef, useState } from 'react';
import { attemptSpellListLearning, cryptoRandomSource, resolveManeuver, rollD100, type Character, type EngineResult, type RandomSource } from '../../engine';
import { CHRONICLER, processEngineResult, type NarrativeContext, type PersonalityVector } from '../../gm-controller';
import type { CampaignPersistence } from '../../campaigns/client';
import type { StorageInfo } from '../../campaigns/protocol';
import { exportCampaignJson, type CampaignSummary, type FreeRoll } from '../../campaigns/snapshot';
import { fromSnapshot, toSnapshot, type PlayState } from './campaign-state';
import { ActionPanel, type PlayerAction } from './components/ActionPanel';
import { CampaignBar } from './components/CampaignBar';
import { CampaignSelector } from './components/CampaignSelector';
import { CharacterSheet } from './components/CharacterSheet';
import { CombatLog, type ViewMode } from './components/CombatLog';
import { DiceAuditPanel } from './components/DiceAuditPanel';
import { DiceRoller } from './components/DiceRoller';
import { GMPersonalityPanel } from './components/GMPersonalityPanel';
import { NarrationPanel, type NarrationItem } from './components/NarrationPanel';
import { MapPlaceholder, npcList, ScenePanel, type SceneSettings } from './components/ScenePanel';
import { downloadFile, fileStem } from './files';
import { Icon } from './icons';
import type { CombatLogEntry } from './log-format';
import { requestNarration } from './narration-client';
import { SAMPLE_CHARACTER } from './sample-character';
import { useAutosave } from './use-autosave';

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

/** A fresh campaign: the sample character, the Chronicler GM, an empty log. */
export function newCampaignState(id: string, name: string, createdAt: string): PlayState {
  return {
    campaign: { id, name, createdAt },
    characters: [SAMPLE_CHARACTER],
    personality: { ...CHRONICLER.personality },
    scene: { location: 'The Misty Mountains', npcs: '' },
    log: [],
    narrations: [],
    dice: [],
  };
}

function isJsonFile(file: File): boolean {
  return file.name.toLowerCase().endsWith('.json') || file.type === 'application/json';
}

/** Import a .json or .sqlite backup as new campaign(s). */
async function importFile(persistence: CampaignPersistence, file: File): Promise<readonly CampaignSummary[]> {
  if (isJsonFile(file)) return [await persistence.importJson(await file.text())];
  return persistence.importSqlite(new Uint8Array(await file.arrayBuffer()));
}

const errorText = (error: unknown): string => (error instanceof Error ? error.message : String(error));

export interface AppProps {
  readonly fetchImpl?: typeof fetch;
  readonly random?: RandomSource;
  readonly now?: () => Date;
  readonly initialView?: ViewMode;
  /** Save storage (the SQLite worker in the browser). Without it the game runs unsaved. */
  readonly persistence?: CampaignPersistence;
  /** Id for a new campaign. Default: a random UUID. */
  readonly newId?: () => string;
}

type Phase =
  | { readonly kind: 'loading' }
  | { readonly kind: 'choosing'; readonly campaigns: readonly CampaignSummary[]; readonly error: string | null; readonly currentId: string | null }
  | { readonly kind: 'playing'; readonly state: PlayState }
  | { readonly kind: 'failed'; readonly message: string };

/**
 * Campaign lifecycle (PLAT-02): on start, load the only campaign, create one if there is none, or show
 * the selector if several are saved. The game itself is <Game>, mounted once per open campaign.
 */
export function App(props: AppProps): React.JSX.Element {
  const { persistence } = props;
  const now = useMemo(() => props.now ?? (() => new Date()), [props.now]);
  const newId = useMemo(() => props.newId ?? (() => globalThis.crypto.randomUUID()), [props.newId]);
  const [view, setView] = useState<ViewMode>(props.initialView ?? 'player');
  const [storage, setStorage] = useState<StorageInfo | null>(null);
  const [phase, setPhase] = useState<Phase>(() => (
    persistence === undefined ? { kind: 'playing', state: newCampaignState('unsaved', 'Unsaved campaign', now().toISOString()) } : { kind: 'loading' }
  ));

  useEffect(() => {
    if (persistence === undefined) return;
    let live = true;
    void (async () => {
      const info = await persistence.info();
      const campaigns = await persistence.list();
      if (!live) return;
      setStorage(info);
      const [only] = campaigns;
      if (only === undefined) {
        // First visit: start a campaign so there is something to save into.
        const state = newCampaignState(newId(), 'My first campaign', now().toISOString());
        await persistence.save(toSnapshot(state, state.campaign.createdAt));
        if (live) setPhase({ kind: 'playing', state });
      } else if (campaigns.length > 1) {
        setPhase({ kind: 'choosing', campaigns, error: null, currentId: null });
      } else {
        const snapshot = await persistence.load(only.id);
        if (live) setPhase({ kind: 'playing', state: fromSnapshot(snapshot) });
      }
    })().catch((error: unknown) => {
      if (live) setPhase({ kind: 'failed', message: errorText(error) });
    });
    return () => {
      live = false;
    };
  }, [persistence, newId, now]);

  const choose = async (currentId: string | null, error: string | null = null): Promise<void> => {
    if (persistence === undefined) return;
    setPhase({ kind: 'choosing', campaigns: await persistence.list(), error, currentId });
  };

  const open = (id: string, currentId: string | null): void => {
    if (persistence === undefined) return;
    persistence.load(id).then(
      (snapshot) => setPhase({ kind: 'playing', state: fromSnapshot(snapshot) }),
      (error: unknown) => void choose(currentId, `Could not open that campaign: ${errorText(error)}`),
    );
  };

  const header = (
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
  );

  switch (phase.kind) {
    case 'loading':
      return <>{header}<main className="selector"><p className="hint">Opening your saved campaigns…</p></main></>;
    case 'failed':
      return <>{header}<main className="selector"><p role="alert" className="error">Saves could not be opened: {phase.message}</p></main></>;
    case 'choosing': {
      const { currentId } = phase;
      return (
        <>
          {header}
          <CampaignSelector
            campaigns={phase.campaigns} currentId={currentId} error={phase.error}
            onOpen={(id) => open(id, currentId)}
            onCreate={(name) => {
              if (persistence === undefined) return;
              const state = newCampaignState(newId(), name, now().toISOString());
              persistence.save(toSnapshot(state, state.campaign.createdAt)).then(
                () => setPhase({ kind: 'playing', state }),
                (error: unknown) => void choose(currentId, `Could not create the campaign: ${errorText(error)}`),
              );
            }}
            onImport={(file) => {
              if (persistence === undefined) return;
              importFile(persistence, file).then(
                (imported) => {
                  const [first] = imported;
                  if (first !== undefined) open(first.id, currentId);
                },
                (error: unknown) => void choose(currentId, `Import failed: ${errorText(error)}`),
              );
            }}
            {...(currentId === null ? {} : { onCancel: () => open(currentId, currentId) })}
          />
        </>
      );
    }
    case 'playing':
      return (
        <>
          {header}
          <Game
            key={phase.state.campaign.id}
            initial={phase.state} view={view} storage={storage} random={props.random ?? cryptoRandomSource} now={now}
            {...(persistence === undefined ? {} : { persistence })}
            {...(props.fetchImpl === undefined ? {} : { fetchImpl: props.fetchImpl })}
            onSwitch={(currentId) => void choose(currentId)}
            onImport={async (file) => {
              if (persistence === undefined) return '';
              const imported = await importFile(persistence, file);
              return `Imported ${imported.map((c) => `“${c.name}”`).join(', ')}. Open it from Campaigns….`;
            }}
          />
        </>
      );
  }
}

/** One open campaign: the play screen, with autosave. */
function Game(props: {
  readonly initial: PlayState;
  readonly view: ViewMode;
  readonly storage: StorageInfo | null;
  readonly random: RandomSource;
  readonly now: () => Date;
  readonly persistence?: CampaignPersistence;
  readonly fetchImpl?: typeof fetch;
  readonly onSwitch: (currentId: string) => void;
  readonly onImport: (file: File) => Promise<string>;
}): React.JSX.Element {
  const { initial, view, random, now, persistence } = props;
  const [campaignName, setCampaignName] = useState(initial.campaign.name);
  const [sheetOpen, setSheetOpen] = useState(true);
  const [characters, setCharacters] = useState<readonly Character[]>(initial.characters);
  const [personality, setPersonality] = useState<PersonalityVector>(initial.personality);
  const [scene, setScene] = useState<SceneSettings>(initial.scene);
  const [log, setLog] = useState<readonly CombatLogEntry[]>(initial.log);
  const [narrations, setNarrations] = useState<readonly NarrationItem[]>(initial.narrations);
  const [dice, setDice] = useState<readonly FreeRoll[]>(initial.dice);
  const [busy, setBusy] = useState(false);
  const [auditOpen, setAuditOpen] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const nextId = useRef(initial.log.length);

  // Each campaign has at least one character (validated on load); the sheet shows the first.
  const character = characters[0] ?? SAMPLE_CHARACTER;
  const setCharacter = (c: Character): void => setCharacters((cs) => [c, ...cs.slice(1)]);
  const actor = character.name.trim();
  const location = scene.location.trim();

  const state = useMemo<PlayState>(() => ({
    campaign: { ...initial.campaign, name: campaignName }, characters, personality, scene, log, narrations, dice,
  }), [initial.campaign, campaignName, characters, personality, scene, log, narrations, dice]);
  const settled = narrations.filter((n) => n.state !== 'pending').length;
  const { status, flush } = useAutosave(
    persistence, (updatedAt) => toSnapshot(state, updatedAt), state, `${log.length}/${settled}/${dice.length}`, now,
  );

  const act = (playerAction: PlayerAction): void => {
    let id: string;
    do id = `action-${String(++nextId.current)}`; while (log.some((e) => e.id === id));
    const { action, result } = resolveAction(playerAction, random);
    const directive = processEngineResult(result, personality, { scene: location, actor });
    setLog((l) => [...l, { id, at: now(), actor, characterId: character.id, action, location, personality, engineResult: result, directive }]);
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
        const text = errorText(error);
        setNarrations((n) => n.map((item) => (item.id === id ? { id, state: 'failed', error: text } : item)));
      })
      .finally(() => setBusy(false));
  };

  const exportJson = (): void => {
    downloadFile(`${fileStem(campaignName)}.json`, exportCampaignJson(toSnapshot(state, now().toISOString())), 'application/json');
  };
  const exportSqlite = (): void => {
    if (persistence === undefined) return;
    void flush()
      .then(() => persistence.exportSqlite(initial.campaign.id))
      .then((bytes) => downloadFile(`${fileStem(campaignName)}.sqlite`, new Uint8Array(bytes), 'application/vnd.sqlite3'))
      .catch((error: unknown) => setMessage(`Export failed: ${errorText(error)}`));
  };

  const layoutClass = `layout${view === 'player' ? ' player' : ''}${sheetOpen ? '' : ' sheet-collapsed'}`;
  return (
    <>
      {persistence !== undefined && (
        <CampaignBar
          name={campaignName} onRename={setCampaignName} status={status} storage={props.storage} message={message}
          auditOpen={auditOpen} onToggleAudit={() => setAuditOpen((o) => !o)}
          onSwitch={() => void flush().then(() => props.onSwitch(initial.campaign.id))}
          onExportJson={exportJson} onExportSqlite={exportSqlite}
          onImport={(file) => {
            setMessage('Importing…');
            props.onImport(file).then(setMessage, (error: unknown) => setMessage(`Import failed: ${errorText(error)}`));
          }}
        />
      )}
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
          {auditOpen && persistence !== undefined && (
            <DiceAuditPanel
              persistence={persistence} view={view} currentCampaignId={initial.campaign.id}
              ownCharacterIds={characters.map((c) => c.id)} refreshKey={status}
            />
          )}
        </div>
        {view === 'gm' && (
          <div className="column" data-testid="gm-panel">
            <DiceRoller history={dice} onRoll={(r) => setDice((d) => [...d, { ...r, at: now().toISOString() }])} random={random} />
            <GMPersonalityPanel value={personality} onChange={setPersonality} />
            <ScenePanel scene={scene} onChange={setScene} />
          </div>
        )}
      </main>
    </>
  );
}
