import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { startPersistenceWorker, type CampaignPersistence } from '../../campaigns/client';
import { App } from './App';
import './styles.css';

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Root element #root not found');

/** Saves run in a Web Worker (SQLite + OPFS). Without worker support the game still runs, unsaved. */
function startSaves(): CampaignPersistence | undefined {
  try {
    return startPersistenceWorker();
  } catch (error: unknown) {
    console.warn('Saves are unavailable in this browser:', error);
    return undefined;
  }
}

const persistence = startSaves();

createRoot(rootElement).render(
  <StrictMode>
    <App {...(persistence === undefined ? {} : { persistence })} />
  </StrictMode>,
);
