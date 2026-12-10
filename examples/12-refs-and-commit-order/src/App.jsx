import { useEffect, useLayoutEffect, useState } from 'react';

// Logging writes straight to the DOM so it does not schedule renders inside the commit.
function log(message) {
  console.log(message);
  const out = document.getElementById('log');
  if (out) out.textContent += message + '\n';
}

function Probe({ label, stableRef }) {
  const [, setTick] = useState(0);

  // A new function every render, so React detaches the old ref and attaches this one.
  const inlineRef = (node) => {
    log(`  ref attach (${label}) node=${node.tagName}`);
    return () => log(`  ref cleanup (${label})`);
  };

  useLayoutEffect(() => {
    log('  layout effect');
    return () => log('  layout cleanup');
  });

  useEffect(() => {
    log('  passive effect');
    return () => log('  passive cleanup');
  });

  return (
    <div>
      <span ref={stableRef ?? inlineRef}>{label}</span>{' '}
      <button onClick={() => { log('re-render:'); setTick((t) => t + 1); }}>
        Re-render Probe
      </button>
    </div>
  );
}

// React 19: ref is an ordinary prop on a function component, no forwardRef.
function FancyInput({ ref, ...props }) {
  return <input ref={ref} {...props} />;
}

// Declared once at module level, so its identity never changes.
const stableRef = (node) => {
  log(`  stable ref attach node=${node.tagName}`);
  return () => log('  stable ref cleanup');
};

export default function App() {
  const [show, setShow] = useState(false);
  const [stable, setStable] = useState(false);
  return (
    <>
      <h1>Refs and commit order</h1>
      <button onClick={() => { log(show ? 'unmount:' : 'mount:'); setShow(!show); }}>
        {show ? 'Unmount Probe' : 'Mount Probe'}
      </button>
      <button onClick={() => { log('switch ref kind:'); setStable(!stable); }}>
        Ref: {stable ? 'same function' : 'new function each render'}
      </button>
      {show && <Probe label="probe" stableRef={stable ? stableRef : undefined} />}
      <p>
        <FancyInput
          placeholder="ref as a prop"
          ref={(node) => {
            log('  FancyInput ref attach (ref is a prop)');
            return () => log('  FancyInput ref cleanup');
          }}
        />
      </p>
      <pre id="log"></pre>
    </>
  );
}
