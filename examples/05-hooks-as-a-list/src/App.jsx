import { Component, useEffect, useMemo, useRef, useState } from 'react';
import { runToyDemo } from './toyHooks.js';
import { readHookList } from './hookInternals.js';

function ToyModel() {
  return (
    <section>
      <h2>1. A toy model: hooks are matched by position</h2>
      <p>
        <code>brokenProfile</code> in <code>toyHooks.js</code> calls a hook
        inside an <code>if</code>. It renders once with the nickname hook and
        once without:
      </p>
      <pre>{runToyDemo()}</pre>
      <p className="hint">
        On the second render, <code>city</code> is the second call, so it reads
        slot #1, which holds the nickname. No error, just wrong data.
      </p>
    </section>
  );
}

function Profile() {
  const [name, setName] = useState('Ada');
  const renders = useRef(0);
  const shout = useMemo(() => name.toUpperCase(), [name]);
  useEffect(() => {
    renders.current += 1;
  }, [name]);
  return (
    <p>
      <input value={name} onChange={(e) => setName(e.target.value)} />{' '}
      {shout}
    </p>
  );
}

function RealHookList() {
  const [dump, setDump] = useState('');

  return (
    <section>
      <h2>2. The real list on a fiber</h2>
      <p>
        <code>Profile</code> calls <code>useState</code>, <code>useRef</code>,{' '}
        <code>useMemo</code>, <code>useEffect</code>, in that order.
      </p>
      <Profile />
      <button
        onClick={() =>
          setDump(readHookList(document.getElementById('root'), Profile))
        }
      >
        Read Profile&apos;s hook list
      </button>
      <pre>{dump}</pre>
      <p className="hint">
        Reads private internals (<code>hookInternals.js</code>): the fiber&apos;s{' '}
        <code>memoizedState</code> points at the first hook, and each hook
        points at the <code>next</code>. Learning aid only, tested against
        react-dom 19.3.
      </p>
    </section>
  );
}

function ConditionalHook({ showNickname }) {
  const [name] = useState('Ada');
  let nickname = '-';
  if (showNickname) {
    // Breaks the Rules of Hooks on purpose. The linter would flag this.
    [nickname] = useState('Ace');
  }
  const [city] = useState('Pune');
  return (
    <p>
      name={name} nickname={nickname} city={city}
    </p>
  );
}

class ErrorBoundary extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) {
    return { error };
  }
  render() {
    if (this.state.error) {
      return (
        <p role="alert">
          React threw: <strong>{this.state.error.message}</strong>
        </p>
      );
    }
    return this.props.children;
  }
}

function RealReaction() {
  const [showNickname, setShowNickname] = useState(false);
  const [attempt, setAttempt] = useState(0);
  return (
    <section>
      <h2>3. What React does when the count changes</h2>
      <label>
        <input
          type="checkbox"
          checked={showNickname}
          onChange={(e) => setShowNickname(e.target.checked)}
        />{' '}
        Call the nickname hook
      </label>{' '}
      <button onClick={() => setAttempt(attempt + 1)}>Remount</button>
      <ErrorBoundary key={attempt}>
        <ConditionalHook showNickname={showNickname} />
      </ErrorBoundary>
      <p className="hint">
        Tick the box: React notices more hooks than last time and throws (the
        console also shows the hook order diff). Remount with the box ticked,
        then untick it: React throws because fewer hooks ran. React can detect
        a changed count, but not every wrong order, which is why the rule
        exists and why the linter enforces it.
      </p>
    </section>
  );
}

export default function App() {
  return (
    <>
      <h1>Hooks as an ordered list</h1>
      <ToyModel />
      <RealHookList />
      <RealReaction />
    </>
  );
}
