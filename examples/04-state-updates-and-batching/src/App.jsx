import { useState } from 'react';
import { flushSync } from 'react-dom';

let renderCount = 0;

export default function App() {
  const [count, setCount] = useState(0);
  const [flag, setFlag] = useState(false);

  // Logging from render is fine for a demo; the counter is only read in logs.
  renderCount += 1;
  console.log(`[render #${renderCount}] count=${count} flag=${flag}`);

  function threeValues() {
    console.log('--- setCount(count + 1) three times');
    setCount(count + 1);
    setCount(count + 1);
    setCount(count + 1);
    console.log(`    count read inside the handler is still ${count}`);
  }

  function threeUpdaters() {
    console.log('--- setCount(c => c + 1) three times');
    setCount((c) => c + 1);
    setCount((c) => c + 1);
    setCount((c) => c + 1);
  }

  function mixed() {
    console.log('--- setCount(5), then c => c + 1, then 42, then c => c * 2');
    setCount(5);
    setCount((c) => c + 1);
    setCount(42);
    setCount((c) => c * 2);
  }

  function twoStatesInTimeout() {
    console.log('--- two different setters inside setTimeout');
    setTimeout(() => {
      setCount((c) => c + 1);
      setFlag((f) => !f);
    }, 0);
  }

  function twoStatesAfterAwait() {
    console.log('--- two different setters after an await');
    Promise.resolve().then(() => {
      setCount((c) => c + 1);
      setFlag((f) => !f);
    });
  }

  function withFlushSync() {
    console.log('--- flushSync around the first setter');
    flushSync(() => {
      setCount((c) => c + 1);
    });
    console.log('    flushSync returned: the first render has already happened');
    setFlag((f) => !f);
  }

  return (
    <>
      <h1>State updates and batching</h1>
      <p className="hint">
        Open the console and watch how many <code>[render]</code> lines each
        button produces.
      </p>
      <section>
        <p>
          count = <strong>{count}</strong>, flag ={' '}
          <strong>{String(flag)}</strong>
        </p>
        <button onClick={() => setCount(0)}>Reset count</button>
      </section>

      <section>
        <h2>1. Values vs updater functions</h2>
        <button onClick={threeValues}>setCount(count + 1) x3</button>
        <button onClick={threeUpdaters}>setCount(c =&gt; c + 1) x3</button>
        <button onClick={mixed}>Mixed queue</button>
        <p className="hint">
          The first adds 1, the second adds 3. "Mixed" ends at 84: the queue is
          replace 5, add 1, replace 42, double. Each button causes one render.
        </p>
      </section>

      <section>
        <h2>2. Automatic batching outside event handlers</h2>
        <button onClick={twoStatesInTimeout}>Two setters in setTimeout</button>
        <button onClick={twoStatesAfterAwait}>Two setters after await</button>
        <p className="hint">
          Since React 18, both cases produce a single render.
        </p>
      </section>

      <section>
        <h2>3. Opting out with flushSync</h2>
        <button onClick={withFlushSync}>flushSync, then another setter</button>
        <p className="hint">
          Two renders: one forced synchronously by flushSync, one for the
          remaining update. Use it rarely, for example when you must read the
          updated DOM right away.
        </p>
      </section>
    </>
  );
}
