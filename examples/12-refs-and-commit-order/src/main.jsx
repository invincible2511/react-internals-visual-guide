import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './style.css';

// StrictMode is left out on purpose so each commit prints one set of lines.
createRoot(document.getElementById('root')).render(<App />);
