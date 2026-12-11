import {
  DEFAULT_GAME_DATA, EngineError, levelForExperience, lookupStatBonus, type Character, type GameData,
} from '../../../engine';

type Derived = { readonly ok: true; readonly value: number } | { readonly ok: false; readonly reason: string };

/** A stat bonus from BT-1 via the engine; a missing table row is shown as missing, never guessed. */
function statBonus(value: number, data: GameData): Derived {
  try {
    return { ok: true, value: lookupStatBonus(value, data).bonus };
  } catch (error: unknown) {
    if (error instanceof EngineError) return { ok: false, reason: 'BT-1 rows are not transcribed yet (DATA-04).' };
    throw error;
  }
}

const SKILL_BONUS_REASON = 'Skill bonuses need the skill rank bonus progression (DATA-11) and derived values (ENG-17).';
const COMBAT_REASON = 'OB and DB are derived values (ENG-17), not built yet.';

const signed = (v: number): string => (v < 0 ? `−${Math.abs(v)}` : `+${v}`);

function Missing(props: { readonly reason: string; readonly mark: string }): React.JSX.Element {
  return <span className="missing" title={props.reason}>n/a<sup>{props.mark}</sup></span>;
}

/**
 * UI-01: the character sheet. Name and equipment notes are editable; everything derived is read-only
 * and computed by the engine. Values the engine can't compute yet are marked, with the reason.
 */
export function CharacterSheet(props: {
  readonly character: Character;
  readonly onChange: (c: Character) => void;
  readonly gameData?: GameData;
}): React.JSX.Element {
  const { character: c, onChange } = props;
  const data = props.gameData ?? DEFAULT_GAME_DATA;
  const standing = levelForExperience(c.experiencePoints);
  const bonuses = c.stats.map((s) => ({ ...s, bonus: statBonus(s.value, data) }));
  const missingStat = bonuses.find((b) => !b.bonus.ok)?.bonus;
  const statReason = missingStat !== undefined && !missingStat.ok ? missingStat.reason : null;

  return (
    <div className="character-sheet">
      <dl className="sheet-grid">
        <dt><label htmlFor="character-name">Name</label></dt>
        <dd>
          <input
            id="character-name" value={c.name} maxLength={60}
            onChange={(e) => onChange({ ...c, name: e.target.value })}
          />
        </dd>
        <dt>Race</dt><dd>{c.race}</dd>
        <dt>Profession</dt><dd>{c.profession}</dd>
        <dt>Level</dt>
        <dd data-testid="level">
          {standing.level}{standing.beyondKnownThresholds ? '+' : ''}
        </dd>
        <dt>Experience</dt>
        <dd>{c.experiencePoints.toLocaleString('en-GB')} EP{standing.nextLevelAt === null ? '' : ` (next level at ${standing.nextLevelAt.toLocaleString('en-GB')})`}</dd>
        <dt>Hits</dt><dd data-testid="hits">{c.hitsTaken} taken of {c.maxHits}</dd>
        <dt>Power points</dt><dd data-testid="pp">{c.currentPP} of {c.maxPP}</dd>
        <dt>OB / DB</dt><dd><Missing reason={COMBAT_REASON} mark="c" /></dd>
      </dl>

      <h3>Stats</h3>
      <table aria-label="Stats">
        <thead><tr><th>Stat</th><th>Value</th><th>Bonus (BT-1)</th></tr></thead>
        <tbody>
          {bonuses.map((s) => (
            <tr key={s.id}>
              <td>{s.id}</td>
              <td className="num">{s.value}</td>
              <td className="num">{s.bonus.ok ? signed(s.bonus.value) : <Missing reason={s.bonus.reason} mark="a" />}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h3>Skills</h3>
      <table aria-label="Skills">
        <thead><tr><th>Skill</th><th>Ranks</th><th>Bonus</th></tr></thead>
        <tbody>
          {c.skills.map((s) => (
            <tr key={s.id}>
              <td>{s.name}</td>
              <td className="num">{s.ranks}</td>
              <td className="num"><Missing reason={SKILL_BONUS_REASON} mark="b" /></td>
            </tr>
          ))}
        </tbody>
      </table>

      <h3>Spell lists known</h3>
      {c.spellListsKnown.length === 0 ? <p className="hint">None.</p> : (
        <ul>{c.spellListsKnown.map((id) => <li key={id}>{data.spellLists.lists.get(id)?.name ?? id}</li>)}</ul>
      )}

      <h3>Equipment</h3>
      <ul className="equipment">
        {c.equipment.map((item, i) => (
          <li key={`${item.name}-${String(i)}`}>
            <label className="stack">
              {item.name}
              <textarea
                aria-label={`Notes: ${item.name}`} value={item.notes} maxLength={500}
                onChange={(e) => onChange({ ...c, equipment: c.equipment.map((it, j) => (j === i ? { ...it, notes: e.target.value } : it)) })}
              />
            </label>
          </li>
        ))}
      </ul>

      <ol className="footnotes hint" type="a">
        {statReason !== null && <li>{statReason}</li>}
        <li value={2}>{SKILL_BONUS_REASON}</li>
        <li value={3}>{COMBAT_REASON} Maximum hits and PP are as recorded on the sheet until then.</li>
      </ol>
    </div>
  );
}
