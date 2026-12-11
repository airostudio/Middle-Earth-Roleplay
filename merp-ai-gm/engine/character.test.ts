import { describe, expect, it } from 'vitest';
import { parseCharacter, type Character } from './character';
import { errorCode } from './test-helpers';

const beren: Character = {
  schemaVersion: 1, id: 'pc-1', name: 'Beren', race: 'Dúnadan', profession: 'Ranger',
  stats: [{ id: 'St', value: 90 }, { id: 'Ag', value: 75 }],
  skills: [{ id: 'climb', name: 'Climb', ranks: 3 }],
  spellListsKnown: ['path-mastery'],
  experiencePoints: 12_000, hitsTaken: 5, maxHits: 40, currentPP: 2, maxPP: 4,
  equipment: [{ name: 'Long sword', notes: 'Family heirloom' }],
};

describe('character record (ENG-16)', () => {
  it('round-trips through JSON', () => {
    expect(parseCharacter(JSON.parse(JSON.stringify(beren)))).toEqual(beren);
  });

  it('rejects malformed saves with the field path', () => {
    const bad: [unknown, RegExp][] = [
      [{ ...beren, schemaVersion: 2 }, /schemaVersion/],
      [{ ...beren, name: '' }, /character\.name: must not be empty/],
      [{ ...beren, hitsTaken: -1 }, /hitsTaken: expected an integer ≥ 0/],
      [{ ...beren, experiencePoints: 1.5 }, /experiencePoints/],
      [{ ...beren, stats: [{ id: 'St', value: 90 }, { id: 'St', value: 80 }] }, /duplicate stat "St"/],
      [{ ...beren, skills: [{ id: 'climb', name: 'Climb', ranks: 'three' }] }, /skills\[0\]\.ranks/],
      [{ ...beren, equipment: [{ name: 'Rope' }] }, /equipment\[0\]\.notes: expected a string/],
      [{ ...beren, currentPP: 5 }, /currentPP: exceeds maxPP \(4\)/],
      [{ ...beren, level: 3 }, /unknown field "level"/],
      [null, /expected an object/],
    ];
    for (const [value, message] of bad) {
      expect(errorCode(() => parseCharacter(value))).toBe('INVALID_INPUT');
      expect(() => parseCharacter(value)).toThrow(message);
    }
  });
});
