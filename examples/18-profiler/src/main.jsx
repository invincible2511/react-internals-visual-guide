import { Profiler, memo, useLayoutEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';

const records = [];
const logEl = document.getElementById('log');
window.__records = records;

// Timings are machine-dependent; only the relationships between them are stable.
function onRender(id, phase, actualDuration, baseDuration, startTime, commitTime) {
  records.push({ id, phase, actualDuration, baseDuration, startTime, commitTime });
  logEl.textContent = records
    .map((r) => `${r.id} ${r.phase} actual=${r.actualDuration.toFixed(1)}ms base=${r.baseDuration.toFixed(1)}ms`)
    .join('\n');
}

function busy(ms) {
  const end = performance.now() + ms;
  while (performance.now() < end);
}

function Plain({ n }) {
  busy(10);
  return <p>Plain child, n = {n}</p>;
}

const Memoized = memo(function Memoized() {
  busy(10);
  return <p>Memoized child</p>;
});

function Idle() {
  busy(2);
  return <p>Idle child, outside the updating tree</p>;
}

function Panel() {
  const [n, setN] = useState(0);
  const [nested, setNested] = useState(0);
  // A state update inside a layout effect is reported with phase "nested-update".
  useLayoutEffect(() => {
    if (nested === 1) setNested(2);
  }, [nested]);
  return (
    <section>
      <button id="update" onClick={() => setN(n + 1)}>Update parent state</button>
      <button id="nested" onClick={() => setNested(1)}>Update from a layout effect</button>
      <Plain n={n} />
      <Memoized />
    </section>
  );
}

createRoot(document.getElementById('root')).render(
  <>
    <Profiler id="tree" onRender={onRender}>
      <Panel />
    </Profiler>
    <Profiler id="idle" onRender={onRender}>
      <Idle />
    </Profiler>
  </>,
);
