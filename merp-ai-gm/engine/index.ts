/**
 * MERP 2nd Edition deterministic rules engine.
 *
 * Every exported function in this module must be PURE: same inputs -> same outputs,
 * no I/O, no clock, no Math.random. Randomness enters only through an injected
 * RandomSource (crypto-backed in production, seeded/scripted in tests).
 * The engine runs unchanged in the browser and in Vercel Functions.
 *
 * No feature logic is implemented yet. See ../FEATURES.md for the checklist.
 */
export const ENGINE_MODULE = 'merp-engine' as const;
