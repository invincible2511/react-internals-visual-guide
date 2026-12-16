import { Suspense, lazy, useState } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import './style.css';

function Counter({ id }) {
  const [n, setN] = useState(0);
  return (
    <button id={id} onClick={() => setN(n + 1)}>
      clicks: {n}
    </button>
  );
}

const log = [];
function print(line) {
  log.push(line);
  document.getElementById('log').textContent = log.join('\n');
}

// Each section is rendered to a string, written into the page as if the server
// had sent it, then hydrated with the client tree.
const before = {};
window.__same = (id) => before[id] === document.getElementById(id);

function mount(name, serverTree, clientTree) {
  const container = document.getElementById(name);
  container.innerHTML = renderToString(serverTree);
  for (const el of container.querySelectorAll('[id]')) before[el.id] = el;
  hydrateRoot(container, clientTree, {
    onRecoverableError(error) {
      print(`${name}: recoverable error: ${String(error.message).split('\n')[0].slice(0, 90)}`);
    },
  });
}

// A. Matching output: React attaches to the existing nodes.
const A = () => (
  <>
    <p id="a-text">Rendered on the server</p>
    <Counter id="a-btn" />
  </>
);

// B. Mismatch with no Suspense boundary above it.
const B = ({ value }) => (
  <>
    <p id="b-text">{value}</p>
    <Counter id="b-btn" />
  </>
);

// C. A known, intended difference, silenced for one element.
const C = ({ value }) => (
  <p id="c-text" suppressHydrationWarning>
    {value}
  </p>
);

// D. Selective hydration: the boundary's code is not loaded yet.
let release;
const gate = new Promise((resolve) => (release = resolve));
document.getElementById("release").onclick = () => release();
const Widget = () => <Counter id="d-btn" />;
const LazyWidget = lazy(() => gate.then(() => ({ default: Widget })));
const D = ({ Inner }) => (
  <>
    <Counter id="d-outside" />
    <Suspense fallback={<p>loading</p>}>
      <Inner />
    </Suspense>
  </>
);

// E. Mismatch inside a Suspense boundary.
const E = ({ value }) => (
  <>
    <Counter id="e-outside" />
    <Suspense fallback={<p>loading</p>}>
      <p id="e-text">{value}</p>
      <Counter id="e-btn" />
    </Suspense>
  </>
);

mount('a', <A />, <A />);
mount('b', <B value="server" />, <B value="client" />);
mount('c', <C value="server time" />, <C value="client time" />);
mount('d', <D Inner={Widget} />, <D Inner={LazyWidget} />);
mount('e', <E value="server" />, <E value="client" />);
document.body.dataset.ready = 'true';
