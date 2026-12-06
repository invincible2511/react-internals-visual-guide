import { useEffect, useLayoutEffect, useRef, useState } from 'react';

function Readout({ value }) {
  console.log(`[render] Readout value=${value}`);

  useLayoutEffect(() => {
    console.log(`[commit] layout effect: DOM is updated, not painted yet`);
  });

  useEffect(() => {
    console.log(`[after commit] passive effect`);
  });

  return (
    <p>
      Value: <strong>{value}</strong> ({value % 2 === 0 ? 'even' : 'odd'})
    </p>
  );
}

// Counts real DOM changes inside the watched box. The count is written with
// textContent instead of state so that showing it does not cause a render.
function useDomMutationCounter() {
  const watchedRef = useRef(null);
  const outputRef = useRef(null);

  useEffect(() => {
    let total = 0;
    const observer = new MutationObserver((records) => {
      total += records.length;
      console.log(`[dom] ${records.length} mutation(s) in the watched box`);
      outputRef.current.textContent = String(total);
    });
    observer.observe(watchedRef.current, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
    });
    return () => observer.disconnect();
  }, []);

  return { watchedRef, outputRef };
}

export default function App() {
  const [value, setValue] = useState(1);
  const [unrelated, setUnrelated] = useState(0);
  const { watchedRef, outputRef } = useDomMutationCounter();

  console.log(`[render] App value=${value} unrelated=${unrelated}`);

  return (
    <>
      <h1>Render and commit</h1>
      <p className="hint">
        Open the console, clear it, then press one button at a time.
      </p>

      <section>
        <div ref={watchedRef}>
          <Readout value={value} />
        </div>
        <p className="hint">
          DOM mutations inside the box so far: <strong ref={outputRef}>0</strong>
        </p>
      </section>

      <section>
        <button onClick={() => setValue(value + 1)}>Change value</button>
        <p className="hint">
          Render, then commit: the text nodes change, so mutations are counted.
        </p>

        <button onClick={() => setUnrelated(unrelated + 1)}>
          Re-render with the same output
        </button>
        <p className="hint">
          App and Readout both render again (Readout is not memoized), the
          effects run again, but the output is identical, so React makes no DOM
          changes and the mutation count stays the same.
        </p>

        <button onClick={() => setValue(value)}>Set the same value</button>
        <p className="hint">
          The new state is <code>Object.is</code>-equal to the current one, so
          React bails out. Usually nothing renders; React may occasionally call
          App once before skipping its children.
        </p>
      </section>
    </>
  );
}
