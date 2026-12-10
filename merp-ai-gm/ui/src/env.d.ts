import type { MerpApi } from '../../electron/preload';

declare global {
  interface Window {
    /** Present when running inside Electron; undefined in a plain browser (e.g. `npm run dev:ui`). */
    merp?: MerpApi;
  }
}

export {};
