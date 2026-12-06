import { memo, useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';

// Shows how many times the calling component has rendered and committed.
// The number is written straight to the DOM in a layout effect, so showing
// it never causes another render.
function useRenderCount() {
  const count = useRef(0);
  const output = useRef(null);
  useLayoutEffect(() => {
    count.current += 1;
    output.current.textContent = String(count.current);
  });
  return output;
}

function Row({ name, note }) {
  const output = useRenderCount();
  return (
    <tr>
      <td>
        <code>{name}</code>
      </td>
      <td>{note}</td>
      <td>
        <strong ref={output} />
      </td>
    </tr>
  );
}

function Plain() {
  return <Row name="Plain" note="no memo" />;
}

const MemoPrimitive = memo(function MemoPrimitive({ size }) {
  return <Row name="MemoPrimitive" note={`memo, size=${size} (a number)`} />;
});

const MemoInlineObject = memo(function MemoInlineObject({ options }) {
  return (
    <Row name="MemoInlineObject" note={`memo, options={{...}} inline (${options.theme})`} />
  );
});

const MemoStableObject = memo(function MemoStableObject({ options }) {
  return (
    <Row name="MemoStableObject" note={`memo, options from useMemo (${options.theme})`} />
  );
});

// The two function-prop children never call onPick: only its identity
// matters for memo's comparison.
const MemoInlineFunction = memo(function MemoInlineFunction({ onPick }) {
  return <Row name="MemoInlineFunction" note="memo, onPick={() => ...} inline" />;
});

const MemoStableFunction = memo(function MemoStableFunction({ onPick }) {
  return <Row name="MemoStableFunction" note="memo, onPick from useCallback" />;
});

function Comparison() {
  const [text, setText] = useState('');
  const [theme, setTheme] = useState('light');

  const options = useMemo(() => ({ theme }), [theme]);
  const pick = useCallback(() => console.log('picked'), []);

  return (
    <section>
      <h2>1. What memo compares</h2>
      <p>
        Type in the box (re-renders the parent only), then toggle the theme
        (changes a value some children depend on).
      </p>
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="type here"
      />{' '}
      <button onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>
        Theme: {theme}
      </button>
      <table>
        <thead>
          <tr>
            <th align="left">Child</th>
            <th align="left">Props it receives</th>
            <th align="left">Renders</th>
          </tr>
        </thead>
        <tbody>
          <Plain />
          <MemoPrimitive size={12} />
          <MemoInlineObject options={{ theme }} />
          <MemoStableObject options={options} />
          <MemoInlineFunction onPick={() => console.log('picked')} />
          <MemoStableFunction onPick={pick} />
        </tbody>
      </table>
      <p className="hint">
        <code>memo</code> compares each prop with <code>Object.is</code>. An
        inline object or function is a new value on every parent render, so the
        comparison fails and the memo does nothing. Toggling the theme
        re-renders the stable-object child too, because its{' '}
        <code>useMemo</code> dependency changed.
      </p>
    </section>
  );
}

function slowSum(n) {
  const start = performance.now();
  let total = 0;
  for (let i = 0; i < n; i += 1) total += Math.sqrt(i);
  const ms = (performance.now() - start).toFixed(1);
  console.log(`[compute] slowSum(${n}) took ${ms} ms`);
  return Math.round(total);
}

function ExpensiveValue() {
  const [n, setN] = useState(5_000_000);
  const [text, setText] = useState('');
  const [cache, setCache] = useState(true);

  const cached = useMemo(() => (cache ? slowSum(n) : null), [n, cache]);
  const value = cache ? cached : slowSum(n);

  return (
    <section>
      <h2>2. useMemo for an expensive calculation</h2>
      <label>
        <input
          type="checkbox"
          checked={cache}
          onChange={(e) => setCache(e.target.checked)}
        />{' '}
        Cache with useMemo
      </label>
      <p>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="type here"
        />{' '}
        <button onClick={() => setN(n + 1_000_000)}>Make n bigger</button>
      </p>
      <p>
        sum of sqrt(0..{n.toLocaleString()}) = {value}
      </p>
      <p className="hint">
        Watch the <code>[compute]</code> lines in the console while typing.
        Cached: the sum is only recomputed when <code>n</code> changes.
        Uncached: it is recomputed on every keystroke.
      </p>
    </section>
  );
}

function SlowSibling() {
  const output = useRenderCount();
  return (
    <p>
      Sibling renders: <strong ref={output} />
    </p>
  );
}

function OwnInput() {
  const [text, setText] = useState('');
  return (
    <input
      value={text}
      onChange={(e) => setText(e.target.value)}
      placeholder="type here"
    />
  );
}

function StateDown() {
  return (
    <section>
      <h2>3. Often you do not need memo: move state down</h2>
      <OwnInput />
      <SlowSibling />
      <p className="hint">
        The text state lives inside <code>OwnInput</code>, so typing only
        re-renders <code>OwnInput</code>. The sibling is not memoized and still
        does not re-render.
      </p>
    </section>
  );
}

export default function App() {
  return (
    <>
      <h1>Memoization</h1>
      <Comparison />
      <ExpensiveValue />
      <StateDown />
    </>
  );
}
