import { formatRange, type CriticalResult, type CriticalTableRow, type GameData } from '../engine';

/** A critical outcome as presented instead of the engine's (no roll: it was not rolled). */
export type PresentedCritical = Omit<CriticalResult, 'roll'>;

export interface OutcomeAdjustment {
  readonly reason: 'lethality-override';
  /** The engine's result, unchanged. */
  readonly from: CriticalResult;
  /** The nearest non-fatal row of the same critical table. */
  readonly to: PresentedCritical;
}

/** Lethality strictly below this softens fatal criticals (brief: "lethality < 0.4"). */
export const LETHALITY_OVERRIDE_BELOW = 0.4;

export function isFatal(critical: CriticalResult | CriticalTableRow): boolean {
  return critical.deathInRounds !== null;
}

function toPresented(tableId: string, tableName: string, row: CriticalTableRow): PresentedCritical {
  return {
    tableId,
    tableName,
    row: formatRange(row),
    description: row.description,
    extraHits: row.extraHits,
    bleedingPerRound: row.bleedingPerRound,
    stunRounds: row.stunRounds,
    stunNoParryRounds: row.stunNoParryRounds,
    mustParryRounds: row.mustParryRounds,
    activityPenalty: row.activityPenalty,
    attackerBonus: row.attackerBonus,
    incapacitated: row.incapacitated,
    unconscious: row.unconscious,
    deathInRounds: row.deathInRounds,
  };
}

/**
 * Deterministically choose the nearest non-fatal outcome on the same critical table:
 * first the nearest LOWER row that incapacitates (incapacitated or unconscious), then the
 * nearest lower non-fatal row, then the same two searches upward. Returns null if the
 * table has no non-fatal row (no override is possible; the engine result stands).
 */
export function findMercifulCritical(critical: CriticalResult, data: GameData): PresentedCritical | null {
  const table = data.critical.tables.get(critical.tableId);
  if (table === undefined) return null;
  const index = table.rows.findIndex((r) => formatRange(r) === critical.row);
  if (index === -1) return null;
  const below = table.rows.slice(0, index).reverse();
  const above = table.rows.slice(index + 1);
  const incapacitating = (r: CriticalTableRow): boolean => !isFatal(r) && (r.incapacitated || r.unconscious);
  const nonFatal = (r: CriticalTableRow): boolean => !isFatal(r);
  const row = below.find(incapacitating) ?? below.find(nonFatal) ?? above.find(incapacitating) ?? above.find(nonFatal);
  return row === undefined ? null : toPresented(table.id, table.name, row);
}
