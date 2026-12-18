import { createContext, useContext, useState } from 'react';
import { createPortal } from 'react-dom';
import { createRoot } from 'react-dom/client';
import './style.css';

const lines = [];
const logEl = document.getElementById('log');
function note(text) {
  lines.push(text);
  logEl.textContent = lines.join('\n');
}
window.__lines = lines;

const Theme = createContext('light');

function Badge({ id }) {
  return <b id={id}>theme: {useContext(Theme)}</b>;
}

function fiberOf(node) {
  const key = Object.keys(node).find((k) => k.startsWith('__reactFiber$'));
  return node[key];
}

// Learning aid: reads private fiber fields (HostPortal is tag 4). Not for applications.
function describeFiber(node) {
  const path = [];
  for (let f = fiberOf(node); f; f = f.return) {
    path.push(f.tag === 4 ? `HostPortal(#${f.stateNode.containerInfo.id})` : f.tag === 5 ? f.type : f.tag === 10 ? 'Provider' : null);
  }
  return path.filter(Boolean).join(' < ');
}

function App() {
  const [open, setOpen] = useState(false);
  const [theme, setTheme] = useState('dark');
  const [parentClicks, setParentClicks] = useState(0);

  return (
    <Theme value={theme}>
      <section id="card" onClick={() => { setParentClicks((n) => n + 1); note('card onClick'); }}>
        <button id="toggle" onClick={() => setOpen((o) => !o)}>{open ? 'Close' : 'Open'} portal</button>
        <button id="theme" onClick={(e) => { e.stopPropagation(); setTheme((t) => (t === 'dark' ? 'light' : 'dark')); }}>Switch theme</button>
        <p>Card clicks: <span id="count">{parentClicks}</span> <Badge id="inline-badge" /></p>
        {open && createPortal(
          <div id="dialog">
            <Badge id="portal-badge" />
            <button id="inside">Click inside portal</button>
            <button id="inside-stop" onClick={(e) => e.stopPropagation()}>Click, stop propagation</button>
            <input id="field" aria-label="Field" />
          </div>,
          document.getElementById('modal-root'),
        )}
        <div className="clip"><div id="inline-tip" className="tip">inline tip</div></div>
        {createPortal(
          <div id="portal-tip" className="tip floating">portal tip</div>,
          document.body,
        )}
        <button id="describe" onClick={(e) => { e.stopPropagation(); note(describeFiber(document.getElementById('inside'))); }}>Describe fiber path</button>
      </section>
    </Theme>
  );
}

createRoot(document.getElementById('root')).render(<App />);
