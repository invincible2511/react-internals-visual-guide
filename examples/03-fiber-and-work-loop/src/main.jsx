import { createRoot } from 'react-dom/client';
import DemoApp from './DemoApp.jsx';
import Inspector from './Inspector.jsx';
import './style.css';

// Two separate roots: the inspector reads the demo root's fiber tree without
// adding its own components to it.
const demoContainer = document.getElementById('demo');
createRoot(demoContainer).render(<DemoApp />);
createRoot(document.getElementById('inspector')).render(
  <Inspector container={demoContainer} />,
);
