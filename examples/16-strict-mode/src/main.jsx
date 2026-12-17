import { StrictMode, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';

const lines = [];
const logEl = document.getElementById('log');
function note(text) {
  lines.push(text);
  logEl.textContent = lines.join('\n');
}
window.__lines = lines;

document.getElementById('mode').textContent = import.meta.env.DEV
  ? 'Development build'
  : 'Production build';

function Probe() {
  // Impure on purpose: Strict Mode is what makes these extra calls visible.
  note('render');
  const [n, setN] = useState(() => {
    note('useState initializer');
    return 0;
  });
  useMemo(() => {
    note('useMemo callback');
    return n;
  }, []);

  useEffect(() => {
    note('effect setup');
    return () => note('effect cleanup');
  }, []);

  return (
    <div>
      <p>Count: {n}</p>
      <button id="inc" onClick={() => setN((v) => v + 1)}>Increment</button>
      <button
        id="box"
        ref={(node) => {
          note(node ? 'ref callback attach' : 'ref callback detach');
          return () => note('ref cleanup');
        }}
      >
        Ref target
      </button>
      <button id="clear" onClick={() => { lines.length = 0; logEl.textContent = ''; }}>
        Clear log
      </button>
    </div>
  );
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Probe />
  </StrictMode>,
);
