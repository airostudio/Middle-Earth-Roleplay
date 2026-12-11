import { EngineError } from './errors';

/** Returns the EngineError code thrown by fn, 'NOT_AN_ENGINE_ERROR' for other throws, undefined if it returns. */
export function errorCode(fn: () => unknown): string | undefined {
  try {
    fn();
  } catch (e: unknown) {
    return e instanceof EngineError ? e.code : 'NOT_AN_ENGINE_ERROR';
  }
  return undefined;
}
