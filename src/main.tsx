import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { initI18n } from './i18n';
import { notifyOtaAppReady } from './utils/otaUpdater';
import './index.css';

// Confirm bundle health immediately on native boot to prevent OTA false rollback
void notifyOtaAppReady();
initI18n();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
