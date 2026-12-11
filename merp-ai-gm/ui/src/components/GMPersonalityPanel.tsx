import {
  CHRONICLER, PERSONALITY_TRAITS, PHYSICS_BENDER, RULES_LAWYER,
  type PersonalityPreset, type PersonalityTrait, type PersonalityVector,
} from '../../../gm-controller';
import { Icon } from '../icons';

const TRAIT_LABEL: Record<PersonalityTrait, string> = {
  strictness: 'Strictness', patience: 'Patience', humor: 'Humor', lethality: 'Lethality', improvisation: 'Improvisation', fairness: 'Fairness',
};

export const PRESET_BUTTONS: readonly { readonly label: string; readonly preset: PersonalityPreset }[] = [
  { label: 'Hardnosed', preset: RULES_LAWYER },
  { label: 'Jovial', preset: PHYSICS_BENDER },
  { label: 'Chronicler', preset: CHRONICLER },
];

/** The preset this vector matches exactly, or null for a custom vector. */
export function matchingPreset(p: PersonalityVector): PersonalityPreset | null {
  return PRESET_BUTTONS.find(({ preset }) => PERSONALITY_TRAITS.every((t) => preset.personality[t] === p[t]))?.preset ?? null;
}

/** UI-04: three presets and six sliders. The vector set here is what the controller uses for every action. */
export function GMPersonalityPanel(props: { readonly value: PersonalityVector; readonly onChange: (p: PersonalityVector) => void }): React.JSX.Element {
  const { value, onChange } = props;
  const current = matchingPreset(value);
  return (
    <section className="panel" aria-labelledby="gm-heading">
      <h2 id="gm-heading"><Icon name="sliders" />GM personality</h2>
      <div className="preset-buttons" role="group" aria-label="GM presets">
        {PRESET_BUTTONS.map(({ label, preset }) => (
          <button key={preset.id} type="button" aria-pressed={current?.id === preset.id} onClick={() => onChange({ ...preset.personality })}>
            {label}
          </button>
        ))}
      </div>
      <p data-testid="current-preset">Current: {current?.name ?? 'Custom'}</p>
      <div className="stack">
        {PERSONALITY_TRAITS.map((trait) => (
          <label key={trait} className="slider">
            <span>{TRAIT_LABEL[trait]}</span>
            <input
              type="range" min={0} max={1} step={0.05} aria-label={TRAIT_LABEL[trait]} value={value[trait]}
              onChange={(e) => onChange({ ...value, [trait]: Number(e.target.value) })}
            />
            <output>{value[trait].toFixed(2)}</output>
          </label>
        ))}
      </div>
      <p className="hint">
        {value.fairness > 0.8 ? 'Fairness above 0.8: players see every roll.' : 'Fairness 0.8 or below: players see outcomes only.'}
      </p>
    </section>
  );
}
