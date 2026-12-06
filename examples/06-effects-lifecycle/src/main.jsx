import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './style.css';

// No StrictMode around the whole app: App.jsx wraps only one of the two
// panels in StrictMode so you can compare them side by side.
createRoot(document.getElementById('root')).render(<App />);
