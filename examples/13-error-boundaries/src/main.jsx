import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import { log } from './log.js';
import './style.css';

const name = (e) => (e instanceof Error ? e.message : String(e));

createRoot(document.getElementById('root'), {
  onCaughtError(error, info) {
    log(`onCaughtError: "${name(error)}" componentStack=${Boolean(info.componentStack)}`);
  },
  onUncaughtError(error) {
    log(`onUncaughtError: "${name(error)}"`);
  },
  onRecoverableError(error) {
    log(`onRecoverableError: cause="${name(error.cause)}"`);
  },
}).render(<App />);

window.addEventListener('error', (e) => log(`window error event: "${e.message}"`));
