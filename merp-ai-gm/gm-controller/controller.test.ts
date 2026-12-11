import { describe, expect, it } from 'vitest';
import { buildGameData, resolveAttackWithRolls, type EngineResult } from '../engine';
import { fixtureRaw } from '../engine/test-fixtures';
import { FUMBLE_COMEDIC_INSTRUCTION, FUMBLE_PLAIN_INSTRUCTION, processEngineResult, type NarrationDirective } from './controller';
import { GmControllerError } from './errors';
import { formatMechanicalText } from './mechanical-text';
import { CHRONICLER, PHYSICS_BENDER, PRESETS, RULES_LAWYER, type PersonalityVector } from './personality';
import { ALL_RESULTS, context, criticalHit, data, failedManeuver, fatalCritical, fumble, miss, spellCast, spellLearning, successfulAttack } from './test-fixtures';

const run = (r: EngineResult, p: PersonalityVector): NarrationDirective => processEngineResult(r, p, context);

type Expect = Pick<NarrationDirective, 'tone' | 'verbosity' | 'intervention' | 'playerVisibleAudit'>;

/** The same engine results fed to each preset (GM-05). */
const MATRIX: readonly { preset: string; personality: PersonalityVector; hit: Expect; crit: Expect; fumble: Expect; fatal: Expect }[] = [
  {
    preset: RULES_LAWYER.name,
    personality: RULES_LAWYER.personality,
    hit: { tone: 'clinical', verbosity: 'terse', intervention: 'none', playerVisibleAudit: true },
    crit: { tone: 'clinical', verbosity: 'terse', intervention: 'none', playerVisibleAudit: true },
    fumble: { tone: 'clinical', verbosity: 'terse', intervention: 'none', playerVisibleAudit: true },
    fatal: { tone: 'ominous', verbosity: 'terse', intervention: 'none', playerVisibleAudit: true },
  },
  {
    preset: PHYSICS_BENDER.name,
    personality: PHYSICS_BENDER.personality,
    hit: { tone: 'comedic', verbosity: 'flourished', intervention: 'none', playerVisibleAudit: false },
    crit: { tone: 'comedic', verbosity: 'flourished', intervention: 'exaggerate', playerVisibleAudit: false },
    fumble: { tone: 'comedic', verbosity: 'flourished', intervention: 'exaggerate', playerVisibleAudit: false },
    fatal: { tone: 'comedic', verbosity: 'flourished', intervention: 'soften', playerVisibleAudit: false },
  },
  {
    preset: CHRONICLER.name,
    personality: CHRONICLER.personality,
    // fairness is exactly 0.8, and the rule is "> 0.8", so the Chronicler's audit is GM-only.
    hit: { tone: 'matter-of-fact', verbosity: 'normal', intervention: 'none', playerVisibleAudit: false },
    crit: { tone: 'dramatic', verbosity: 'normal', intervention: 'none', playerVisibleAudit: false },
    fumble: { tone: 'matter-of-fact', verbosity: 'normal', intervention: 'none', playerVisibleAudit: false },
    fatal: { tone: 'ominous', verbosity: 'normal', intervention: 'none', playerVisibleAudit: false },
  },
];

describe('processEngineResult: same results, three presets (GM-05)', () => {
  for (const row of MATRIX) {
    describe(row.preset, () => {
      it('successful attack', () => expect(run(successfulAttack, row.personality)).toMatchObject(row.hit));
      it('critical hit', () => expect(run(criticalHit, row.personality)).toMatchObject(row.crit));
      it('fumble', () => expect(run(fumble, row.personality)).toMatchObject(row.fumble));
      it('fatal critical', () => expect(run(fatalCritical, row.personality)).toMatchObject(row.fatal));
    });
  }

  it('is deterministic', () => {
    for (const r of ALL_RESULTS) for (const p of PRESETS) expect(run(r, p.personality)).toEqual(run(r, p.personality));
  });

  it('handles every engine result kind', () => {
    expect(run(failedManeuver, CHRONICLER.personality).mechanicalText).toBe(
      'Moving maneuver: d100 20 +15 (skill bonus) −10 (Hard) = 25 → failure (margin −75); consequence: slips into the river',
    );
    expect(run(spellCast, CHRONICLER.personality).mechanicalText).toBe('Spell cast: fx-list level 3, 3 PP (PP 6 → 3)');
    expect(run(spellLearning, CHRONICLER.personality).mechanicalText).toBe('Spell list learning: d100 40 vs 40% (2 ranks) → learned; ranks 2 → 0');
  });

  it('redirects failures for an improvising, lenient GM only', () => {
    expect(run(miss, PHYSICS_BENDER.personality).intervention).toBe('redirect');
    expect(run(failedManeuver, PHYSICS_BENDER.personality).intervention).toBe('redirect');
    expect(run(miss, RULES_LAWYER.personality).intervention).toBe('none');
    expect(run(miss, CHRONICLER.personality).intervention).toBe('none');
  });
});

describe('mechanicalText', () => {
  it('is the exact engine output for every preset', () => {
    expect(formatMechanicalText(criticalHit)).toBe([
      'Attack: d100 50 +30 (OB) −10 (DB) = 70 → FX-AT (none) 61–100: "9A"',
      'Critical: d100 50 −20 (severity A) = 30 → FX-CT Fixture Critical 1–50: "Solid hit."',
      'Result (fx-sword vs none): 9 hits; critical A [+3 hits]; total 12 hits.',
    ].join('\n'));
    for (const r of ALL_RESULTS) {
      const texts = new Set(PRESETS.map((p) => run(r, p.personality).mechanicalText));
      expect([...texts]).toEqual([formatMechanicalText(r)]);
    }
  });

  it('still shows the engine death when the GM softens it', () => {
    const d = run(fatalCritical, PHYSICS_BENDER.personality);
    expect(d.mechanicalText).toBe(formatMechanicalText(fatalCritical));
    expect(d.mechanicalText).toContain('FX-CT Fixture Critical 111+: "Slain outright."');
    expect(d.mechanicalText).toContain('critical E [+15 hits; dies instantly]; total 35 hits.');
  });
});

describe('fumble humor (brief rule 6)', () => {
  it('asks for an embarrassing or absurd fumble when humor > 0.6', () => {
    expect(run(fumble, PHYSICS_BENDER.personality).instruction).toContain(FUMBLE_COMEDIC_INSTRUCTION);
    expect(run(fumble, { ...CHRONICLER.personality, humor: 0.61 }).instruction).toContain(FUMBLE_COMEDIC_INSTRUCTION);
  });

  it('asks for a matter-of-fact fumble otherwise', () => {
    for (const p of [RULES_LAWYER.personality, CHRONICLER.personality, { ...PHYSICS_BENDER.personality, humor: 0.6 }]) {
      const instruction = run(fumble, p).instruction;
      expect(instruction).toContain(FUMBLE_PLAIN_INSTRUCTION);
      expect(instruction).not.toContain(FUMBLE_COMEDIC_INSTRUCTION);
    }
  });

  it('adds no fumble wording to non-fumbles', () => {
    expect(run(successfulAttack, PHYSICS_BENDER.personality).instruction).not.toMatch(/fumble/i);
  });
});

describe('lethality override (GM-06)', () => {
  it('softens a fatal critical to the nearest non-fatal, incapacitating row of the same table', () => {
    const d = run(fatalCritical, PHYSICS_BENDER.personality);
    expect(d.intervention).toBe('soften');
    expect(d.outcomeAdjustment?.reason).toBe('lethality-override');
    expect(d.outcomeAdjustment?.from).toBe(fatalCritical.kind === 'attack' ? fatalCritical.result.critical : null);
    expect(d.outcomeAdjustment?.to).toMatchObject({ tableId: 'FX-CT', row: '101–110', description: 'Knocked out.', deathInRounds: null, unconscious: true, incapacitated: true });
    expect(d.instruction).toContain('"Knocked out."');
    expect(d.instruction).toContain('The character survives.');
  });

  it('logs the intervention with the original and presented results', () => {
    const d = run(fatalCritical, PHYSICS_BENDER.personality);
    expect([...d.log.gmOnly, ...d.log.player]).toContain(
      'GM intervention: lethality override. Original result: FX-CT Fixture Critical 111+: "Slain outright." [+15 hits; dies instantly]. ' +
      'Presented result: FX-CT Fixture Critical 101–110: "Knocked out." [+9 hits; unconscious; incapacitated].',
    );
  });

  it('applies only below 0.4', () => {
    expect(run(fatalCritical, { ...PHYSICS_BENDER.personality, lethality: 0.39 }).outcomeAdjustment).not.toBeNull();
    expect(run(fatalCritical, { ...PHYSICS_BENDER.personality, lethality: 0.4 }).outcomeAdjustment).toBeNull();
  });

  it('presents the engine result exactly for high lethality', () => {
    for (const p of [RULES_LAWYER.personality, CHRONICLER.personality, { ...PHYSICS_BENDER.personality, lethality: 0.81 }]) {
      const d = run(fatalCritical, p);
      expect(d.outcomeAdjustment).toBeNull();
      expect(d.intervention).not.toBe('soften');
      expect(d.tone).toBe('ominous');
      expect([...d.log.player, ...d.log.gmOnly].join('\n')).not.toContain('GM intervention');
    }
  });

  it('never touches non-fatal results', () => {
    for (const r of [successfulAttack, criticalHit, miss, fumble]) expect(run(r, PHYSICS_BENDER.personality).outcomeAdjustment).toBeNull();
  });

  it('falls back to the nearest lower non-fatal row when no row incapacitates', () => {
    const raw = fixtureRaw();
    const rows = raw.criticalTables.tables[0]?.['rows'] as { effects: Record<string, unknown> }[];
    const knockedOut = rows[3];
    if (knockedOut) knockedOut.effects = { extraHits: 9 };
    const d = processEngineResult(fatalCritical, PHYSICS_BENDER.personality, { ...context, gameData: buildGameData(raw) });
    expect(d.outcomeAdjustment?.to).toMatchObject({ row: '101–110', incapacitated: false });
  });

  it('keeps the engine result when the table has no non-fatal row', () => {
    const raw = fixtureRaw();
    const table = raw.criticalTables.tables[0];
    if (table) table['rows'] = [{ min: null, max: null, description: 'Always fatal.', effects: { deathInRounds: 0 } }];
    const allFatal = buildGameData(raw);
    const result: EngineResult = fatalCritical.kind === 'attack'
      ? { kind: 'attack', result: { ...fatalCritical.result, critical: fatalCritical.result.critical === null ? null : { ...fatalCritical.result.critical, row: 'any' } } }
      : fatalCritical;
    const d = processEngineResult(result, PHYSICS_BENDER.personality, { ...context, gameData: allFatal });
    expect(d.outcomeAdjustment).toBeNull();
    expect(d.tone).toBe('ominous');
  });
});

describe('fairness and audit visibility (GM-07)', () => {
  it('shows the audit to the player only when fairness > 0.8', () => {
    expect(run(criticalHit, { ...CHRONICLER.personality, fairness: 0.81 }).playerVisibleAudit).toBe(true);
    expect(run(criticalHit, { ...CHRONICLER.personality, fairness: 0.8 }).playerVisibleAudit).toBe(false);
  });

  it('puts every roll, modifier and table lookup in the player log when visible', () => {
    const d = run(criticalHit, RULES_LAWYER.personality);
    expect(d.log.player).toEqual(d.mechanicalText.split('\n'));
    expect(d.log.gmOnly).toEqual([]);
    expect(d.instruction).toContain('The players can see the dice');
  });

  it('keeps the same entries in a GM-only log when hidden', () => {
    const d = run(criticalHit, PHYSICS_BENDER.personality);
    expect(d.log.player).toEqual([]);
    expect(d.log.gmOnly).toEqual(d.mechanicalText.split('\n'));
    expect(d.instruction).toContain('Do not mention dice, rolls or numbers.');
  });

  it('shows the lethality override to the player when the GM is fair', () => {
    const d = run(fatalCritical, { ...PHYSICS_BENDER.personality, fairness: 0.9 });
    expect(d.log.player.at(-1)).toMatch(/^GM intervention: lethality override\./);
  });
});

describe('instruction and context', () => {
  it('always forbids changing outcomes and includes the scene', () => {
    for (const r of ALL_RESULTS) for (const p of PRESETS) {
      const instruction = run(r, p.personality).instruction;
      expect(instruction).toContain('Never change, add or remove hits, effects or outcomes.');
      expect(instruction).toContain('A rain-soaked ford at dusk.');
    }
  });

  it('includes the mechanical text verbatim when there is no override', () => {
    expect(run(criticalHit, CHRONICLER.personality).instruction.endsWith(formatMechanicalText(criticalHit))).toBe(true);
  });

  it('rejects an invalid personality or context', () => {
    const code = (fn: () => unknown): string | undefined => {
      try { fn(); } catch (e: unknown) { return e instanceof GmControllerError ? e.code : 'OTHER'; }
      return undefined;
    };
    expect(code(() => processEngineResult(successfulAttack, { ...CHRONICLER.personality, humor: 2 }, context))).toBe('INVALID_PERSONALITY');
    expect(code(() => processEngineResult(successfulAttack, CHRONICLER.personality, { ...context, scene: '  ' }))).toBe('INVALID_CONTEXT');
    expect(code(() => processEngineResult(successfulAttack, CHRONICLER.personality, { ...context, actor: '' }))).toBe('INVALID_CONTEXT');
  });

  it('uses only the data passed in context', () => {
    expect(data.critical.tables.has('FX-CT')).toBe(true);
  });
});

describe('fumbles reported inside an attack result', () => {
  const attackFumble: EngineResult = {
    kind: 'attack',
    result: resolveAttackWithRolls({ weaponId: 'fx-axe', ob: 30, db: 10, armorType: 'none', attackRoll: 2, fumbleRoll: 95 }, data),
  };

  it('get the fumble humor rule and exaggeration like stand-alone fumbles', () => {
    expect(run(attackFumble, PHYSICS_BENDER.personality)).toMatchObject({ tone: 'comedic', intervention: 'exaggerate' });
    expect(run(attackFumble, PHYSICS_BENDER.personality).instruction).toContain(FUMBLE_COMEDIC_INSTRUCTION);
    expect(run(attackFumble, CHRONICLER.personality).instruction).toContain(FUMBLE_PLAIN_INSTRUCTION);
  });

  it('render the fumble in the mechanical text', () => {
    expect(formatMechanicalText(attackFumble)).toBe([
      'Attack: d100 2 +30 (OB) −10 (DB) = 22: "fumble (unmodified 2 ≤ 3)"',
      'Fumble: d100 95 = 95 → FX-FT Fixture Fumble 91+: "Strikes own foot."',
      'Result (fx-axe vs none): fumble, 0 hits to the defender [+4 hits; stunned 1 rnd].',
    ].join('\n'));
  });
});
