import type { Character } from '../../engine';
import { processEngineResult, type PersonalityVector } from '../../gm-controller';
import type { CampaignSnapshot, FreeRoll, StoredNarration } from '../../campaigns/snapshot';
import type { SceneSettings } from './components/ScenePanel';
import type { NarrationItem } from './components/NarrationPanel';
import type { CombatLogEntry } from './log-format';

/** Identity of the open campaign. */
export interface CampaignMeta {
  readonly id: string;
  readonly name: string;
  readonly createdAt: string;
}

/** Everything the app holds for one campaign. Persistence wraps exactly this. */
export interface PlayState {
  readonly campaign: CampaignMeta;
  /** The first is the character on the sheet. */
  readonly characters: readonly Character[];
  readonly personality: PersonalityVector;
  readonly scene: SceneSettings;
  readonly log: readonly CombatLogEntry[];
  readonly narrations: readonly NarrationItem[];
  readonly dice: readonly FreeRoll[];
}

/** The saveable form of the app state. Pending narrations are not saved: they finish (and save) or are lost. */
export function toSnapshot(state: PlayState, updatedAt: string): CampaignSnapshot {
  return {
    id: state.campaign.id,
    name: state.campaign.name,
    createdAt: state.campaign.createdAt,
    updatedAt,
    personality: state.personality,
    characters: state.characters,
    scene: state.scene,
    combatLog: state.log.map((e) => ({
      id: e.id, at: e.at.toISOString(), actor: e.actor, characterId: e.characterId, action: e.action,
      location: e.location, personality: e.personality, engineResult: e.engineResult,
    })),
    narrations: state.narrations.flatMap((n): StoredNarration[] => (n.state === 'pending' ? [] : [n])),
    freeRolls: state.dice,
  };
}

/**
 * Rebuild the app state from a save. Directives come from the same controller call the app makes
 * when an action is taken (engine result + the personality and scene at the time), so a loaded log
 * shows exactly what it showed when it was written.
 */
export function fromSnapshot(s: CampaignSnapshot): PlayState {
  return {
    campaign: { id: s.id, name: s.name, createdAt: s.createdAt },
    characters: s.characters,
    personality: s.personality,
    scene: s.scene,
    log: s.combatLog.map((e) => ({
      id: e.id, at: new Date(e.at), actor: e.actor, characterId: e.characterId, action: e.action,
      location: e.location, personality: e.personality, engineResult: e.engineResult,
      directive: processEngineResult(e.engineResult, e.personality, { scene: e.location, actor: e.actor }),
    })),
    narrations: s.narrations,
    dice: s.freeRolls,
  };
}
