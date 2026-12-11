import { parseCharacter, type Character } from '../../engine';

/**
 * A sample player character so the sheet has something to show until saves exist (PLAT-02).
 * These are a player's sheet entries, not rules data. Six stats, ST AG CO IG IT PR, as quoted from the
 * rulebook in a secondary source (2026-12-11); "Ap" was dropped. Check against the record sheet with DATA-11.
 */
export const SAMPLE_CHARACTER: Character = parseCharacter({
  schemaVersion: 1,
  id: 'sample-beren',
  name: 'Beren',
  race: 'Dúnadan',
  profession: 'Ranger',
  stats: [
    { id: 'ST', value: 90 }, { id: 'AG', value: 77 }, { id: 'CO', value: 85 }, { id: 'IG', value: 60 },
    { id: 'IT', value: 72 }, { id: 'PR', value: 68 },
  ],
  skills: [
    { id: 'climb', name: 'Climb', ranks: 3 }, { id: 'track', name: 'Track', ranks: 4 },
    { id: 'stalk-hide', name: 'Stalk/Hide', ranks: 2 }, { id: 'perception', name: 'Perception', ranks: 3 },
  ],
  spellListsKnown: ['path-mastery'],
  experiencePoints: 12_500,
  hitsTaken: 0,
  maxHits: 52,
  currentPP: 2,
  maxPP: 2,
  equipment: [
    { name: 'Long sword', notes: '' },
    { name: 'Rope (50 ft)', notes: 'Elven make' },
    { name: 'Travel rations', notes: 'Five days' },
  ],
});
