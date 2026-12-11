import type {
  AttackResult, CriticalEffects, EngineResult, FumbleResult, ManeuverResult, RollAuditEntry, RollModifier, SpellCastResult,
  SpellListLearningResult,
} from '../engine';

/**
 * The mechanical log line(s) for an engine result. Every number comes straight from the
 * engine result; nothing here depends on the GM's personality, and nothing is recomputed.
 */

function signed(value: number): string {
  return value < 0 ? `−${Math.abs(value)}` : `+${value}`;
}

function modifiers(mods: readonly RollModifier[]): string {
  return mods.map((m) => ` ${signed(m.value)} (${m.label})`).join('');
}

/** Non-default effects, in a fixed order. */
export function describeEffects(e: CriticalEffects): string[] {
  const parts: string[] = [];
  if (e.extraHits > 0) parts.push(`+${e.extraHits} hits`);
  if (e.bleedingPerRound > 0) parts.push(`bleeds ${e.bleedingPerRound}/round`);
  if (e.stunRounds > 0) parts.push(`stunned ${e.stunRounds} rnd`);
  if (e.stunNoParryRounds > 0) parts.push(`stunned, no parry ${e.stunNoParryRounds} rnd`);
  if (e.mustParryRounds > 0) parts.push(`must parry ${e.mustParryRounds} rnd`);
  if (e.activityPenalty < 0) parts.push(`${signed(e.activityPenalty)} activity`);
  if (e.attackerBonus !== 0) parts.push(`attacker ${signed(e.attackerBonus)}`);
  if (e.unconscious) parts.push('unconscious');
  if (e.incapacitated) parts.push('incapacitated');
  if (e.deathInRounds === 0) parts.push('dies instantly');
  else if (e.deathInRounds !== null) parts.push(`dies in ${e.deathInRounds} rnd`);
  return parts;
}

function effectsSuffix(e: CriticalEffects): string {
  const parts = describeEffects(e);
  return parts.length === 0 ? '' : ` [${parts.join('; ')}]`;
}

const PURPOSE_LABEL: Record<RollAuditEntry['purpose'], string> = {
  attack: 'Attack', critical: 'Critical', fumble: 'Fumble', maneuver: 'Maneuver', 'spell-learning': 'Spell list learning',
};

/** One audit entry as text: "Attack: d100 50 +30 (OB) −10 (DB) = 70 → FX-AT (plate) 61–100: "4"". */
export function auditLine(a: RollAuditEntry): string {
  const lookup = a.table === null ? '' : ` → ${a.table}${a.row === null ? '' : ` ${a.row}`}`;
  return `${PURPOSE_LABEL[a.purpose]}: d100 ${a.roll}${modifiers(a.modifiers)} = ${a.total}${lookup}: "${a.result}"`;
}

function attackLines(r: AttackResult): string[] {
  const lines = r.audit.map(auditLine);
  if (r.fumble !== null) {
    lines.push(`Result (${r.weaponId} vs ${r.armorType}): fumble, 0 hits to the defender${effectsSuffix(r.fumble)}.`);
    return lines;
  }
  const critical = r.critical === null ? '' : `; critical ${r.criticalLetter ?? ''}${effectsSuffix(r.critical)}`;
  lines.push(`Result (${r.weaponId} vs ${r.armorType}): ${r.hits} hits${critical}; total ${r.totalHits} hits.`);
  return lines;
}

function fumbleLines(r: FumbleResult): string[] {
  return [`Fumble: attack d100 ${r.attackRoll}; fumble d100 ${r.roll} → ${r.tableId} ${r.tableName} ${r.row}: "${r.description}"${effectsSuffix(r)}`];
}

function maneuverLines(r: ManeuverResult): string[] {
  const outcome = r.success ? `success (margin ${signed(r.margin)})` : `failure (margin ${signed(r.margin)})`;
  const consequence = r.consequence === null ? '' : `; consequence: ${r.consequence}`;
  return [`${r.kind === 'static' ? 'Static' : 'Moving'} maneuver: d100 ${r.roll}${modifiers(r.modifiers)} = ${r.total} → ${outcome}${consequence}`];
}

function spellCastLines(r: SpellCastResult): string[] {
  return r.cast
    ? [`Spell cast: ${r.listId} level ${r.spellLevel}, ${r.ppCost} PP (PP ${r.ppBefore} → ${r.ppAfter})`]
    : [`Spell refused: ${r.listId} level ${r.spellLevel} (${r.refusal ?? 'unknown'}; cost ${r.ppCost} PP, PP ${r.ppBefore})`];
}

function learningLines(r: SpellListLearningResult): string[] {
  return [`Spell list learning: d100 ${r.roll} vs ${r.chance}% (${r.ranks} ranks) → ${r.learned ? 'learned' : 'not learned'}; ranks ${r.ranks} → ${r.ranksAfter}`];
}

export function mechanicalLines(engineResult: EngineResult): string[] {
  switch (engineResult.kind) {
    case 'attack': return attackLines(engineResult.result);
    case 'fumble': return fumbleLines(engineResult.result);
    case 'maneuver': return maneuverLines(engineResult.result);
    case 'spell-cast': return spellCastLines(engineResult.result);
    case 'spell-learning': return learningLines(engineResult.result);
    default: {
      const unknownResult: never = engineResult;
      return [`Unknown engine result: ${JSON.stringify(unknownResult)}`];
    }
  }
}

/** The exact engine output as text. Identical for every personality. */
export function formatMechanicalText(engineResult: EngineResult): string {
  return mechanicalLines(engineResult).join('\n');
}
