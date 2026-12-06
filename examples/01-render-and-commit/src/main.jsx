import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './style.css';

// StrictMode is left out on purpose so each render prints one log line.
// Chapter 06 shows what StrictMode adds in development.
createRoot(document.getElementById('root')).render(<App />);
