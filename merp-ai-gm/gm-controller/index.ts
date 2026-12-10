/**
 * GM controller: maps (engine result + GM personality vector) -> narration directive.
 *
 * It READS engine results and PRODUCES directives/text only. It must never mutate,
 * re-roll, or replace an engine result. See CLAUDE.md "Critical rule".
 *
 * No feature logic is implemented yet. See ../FEATURES.md for the checklist.
 */
export const GM_CONTROLLER_MODULE = 'merp-gm-controller' as const;
