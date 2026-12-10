import { contextBridge } from 'electron';

// The ONLY bridge between the renderer and the main process.
// Add narrowly-typed IPC calls here (engine actions, campaign save/load); never expose ipcRenderer directly.
const merpApi = {
  versions: {
    electron: process.versions.electron ?? 'unknown',
    node: process.versions.node,
    chrome: process.versions.chrome ?? 'unknown',
  },
} as const;

export type MerpApi = typeof merpApi;

contextBridge.exposeInMainWorld('merp', merpApi);
