import { PERSONALITY_TRAITS, PRESETS, type PersonalityTrait, type PersonalityVector } from '../../../gm-controller';

const TRAIT_LABEL: Record<PersonalityTrait, string> = {
  strictness: 'Strictness', patience: 'Patience', humor: 'Humor', lethality: 'Lethality', improvisation: 'Improvisation', fairness: 'Fairness',
};

/** The preset whose vector equals this one, if any. */
export function presetIdOf(p: PersonalityVector): string {
  return PRESETS.find((preset) => PERSONALITY_TRAITS.every((t) => preset.personality[t] === p[t]))?.id ?? 'custom';
}

/** UI-04: pick a preset or set the six traits directly. */
export function PersonalityPanel(props: { readonly value: PersonalityVector; readonly onChange: (p: PersonalityVector) => void }): React.JSX.Element {
  const { value, onChange } = props;
  return (
    <section className="panel" aria-labelledby="gm-heading">
      <h2 id="gm-heading">Gamemaster</h2>
      <label>
        Preset{' '}
        <select
          aria-label="GM preset"
          value={presetIdOf(value)}
          onChange={(e) => {
            const preset = PRESETS.find((p) => p.id === e.target.value);
            if (preset !== undefined) onChange({ ...preset.personality });
          }}
        >
          {PRESETS.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          <option value="custom" disabled>Custom</option>
        </select>
      </label>
      <div className="sliders">
        {PERSONALITY_TRAITS.map((trait) => (
          <label key={trait} className="slider">
            <span>{TRAIT_LABEL[trait]}</span>
            <input
              type="range" min={0} max={1} step={0.05} aria-label={TRAIT_LABEL[trait]}
              value={value[trait]}
              onChange={(e) => onChange({ ...value, [trait]: Number(e.target.value) })}
            />
            <output>{value[trait].toFixed(2)}</output>
          </label>
        ))}
      </div>
      <p className="hint">
        {value.fairness > 0.8 ? 'Fairness above 0.8: every roll is shown in the mechanical log.' : 'Fairness 0.8 or below: rolls go to the GM-only log.'}
      </p>
    </section>
  );
}
