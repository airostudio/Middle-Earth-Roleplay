import { useEffect, useRef, useState } from 'react';
import { cryptoRandomSource, rollD100WithModifier, type RandomSource } from '../../../engine';
import { Icon } from '../icons';

export interface DiceRoll {
  readonly id: string;
  readonly roll: number;
  readonly modifier: number;
  readonly total: number;
}

const signed = (v: number): string => (v < 0 ? `−${Math.abs(v)}` : `+${v}`);

export function rollAuditText(r: DiceRoll): string {
  return `Roll: ${r.roll}. Modifier: ${signed(r.modifier)}. Total: ${r.total}.`;
}

export const ROLL_ANIMATION_MS = 300;

/**
 * UI-03: a free d100 roll for the GM. The number comes from the engine's rollD100 (crypto source);
 * the UI never generates one. The animation tumbles the die face for 300 ms without showing
 * made-up numbers, then reveals the engine's result. The history lives for the session (App state).
 */
export function DiceRoller(props: {
  readonly history: readonly DiceRoll[];
  readonly onRoll: (r: DiceRoll) => void;
  readonly random?: RandomSource;
}): React.JSX.Element {
  const [modifier, setModifier] = useState('0');
  const [rolling, setRolling] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const nextId = useRef(props.history.length);
  useEffect(() => () => clearTimeout(timer.current), []);

  const latest = props.history.at(-1);
  const roll = (): void => {
    const mod = Math.trunc(Number(modifier)) || 0;
    const result = rollD100WithModifier(mod, props.random ?? cryptoRandomSource);
    setRolling(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setRolling(false);
      props.onRoll({ id: `die-${String(++nextId.current)}`, roll: result.roll, modifier: mod, total: result.modified });
    }, ROLL_ANIMATION_MS);
  };

  return (
    <section className="panel" aria-labelledby="dice-heading">
      <h2 id="dice-heading"><Icon name="die" />Dice</h2>
      <div className={`die${rolling ? ' rolling' : ''}`} data-testid="die-face" aria-live="polite" aria-busy={rolling}>
        {rolling ? '' : latest?.total ?? '—'}
      </div>
      <div className="dice-controls">
        <label>Modifier <input type="number" value={modifier} onChange={(e) => setModifier(e.target.value)} /></label>
        <button type="button" onClick={roll} disabled={rolling}><Icon name="die" />Roll d100</button>
      </div>
      {props.history.length > 0 && (
        <ol className="roll-history" aria-label="Roll history" reversed>
          {[...props.history].reverse().map((r) => <li key={r.id}>{rollAuditText(r)}</li>)}
        </ol>
      )}
    </section>
  );
}
