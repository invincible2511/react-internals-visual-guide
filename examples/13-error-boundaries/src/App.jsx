import { Component, startTransition, useEffect, useState } from 'react';
import { log } from './log.js';

class Boundary extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidCatch(error) {
    log(`componentDidCatch: "${error.message}"`);
  }
  render() {
    if (this.state.error) {
      return (
        <p role="alert">
          Fallback: {this.state.error.message}{' '}
          <button onClick={() => this.setState({ error: null })}>Reset</button>
        </p>
      );
    }
    return this.props.children;
  }
}

function Child({ label }) {
  useEffect(() => {
    log(`${label} mounted`);
    return () => log(`${label} unmounted`);
  }, [label]);
  return <span>{label} </span>;
}

function RenderBomb() {
  throw new Error('render error');
}

function EffectBomb() {
  useEffect(() => {
    throw new Error('effect error');
  }, []);
  return <span>effect bomb </span>;
}

let flaky = true;
function Flaky() {
  if (flaky) {
    flaky = false;
    throw new Error('first attempt only');
  }
  return <span>Flaky rendered </span>;
}

function Scenario({ title, children }) {
  return (
    <section>
      <h2>{title}</h2>
      {children}
    </section>
  );
}

function Toggle({ id, label, children }) {
  const [on, setOn] = useState(false);
  return (
    <div>
      <button id={id} onClick={() => setOn(true)}>{label}</button>
      {on && children}
    </div>
  );
}

function EventBomb() {
  return (
    <button
      id="event"
      onClick={() => {
        throw new Error('event handler error');
      }}
    >
      Throw in click handler
    </button>
  );
}

function AsyncBomb() {
  return (
    <button id="async" onClick={() => setTimeout(() => { throw new Error('timeout error'); })}>
      Throw in setTimeout
    </button>
  );
}

function FlakyDemo() {
  const [show, setShow] = useState(false);
  return (
    <div>
      <button id="flaky" onClick={() => startTransition(() => setShow(true))}>
        Show Flaky in a transition
      </button>
      {show && <Flaky />}
    </div>
  );
}

function UncaughtDemo() {
  const [go, setGo] = useState(false);
  return (
    <div>
      <button id="uncaught" onClick={() => setGo(true)}>Render error, no boundary</button>
      {go && <RenderBomb />}
    </div>
  );
}

export default function App() {
  const [showUncaught, setShowUncaught] = useState(true);
  return (
    <main>
      <h1>Error boundaries</h1>
      <Scenario title="1. Render error inside a boundary">
        <Boundary>
          <Child label="sibling" />
          <Toggle id="render" label="Throw while rendering"><RenderBomb /></Toggle>
        </Boundary>
      </Scenario>
      <Scenario title="2. Error in an effect">
        <Boundary>
          <Toggle id="effect" label="Mount a component whose effect throws"><EffectBomb /></Toggle>
        </Boundary>
      </Scenario>
      <Scenario title="3. Event handler and async errors (not caught)">
        <Boundary>
          <EventBomb />
          <AsyncBomb />
        </Boundary>
      </Scenario>
      <Scenario title="4. Retry that succeeds">
        <Boundary>
          <FlakyDemo />
        </Boundary>
      </Scenario>
      <Scenario title="5. No boundary: the whole root unmounts">
        {showUncaught && <UncaughtDemo />}
      </Scenario>
      <pre id="log" />
    </main>
  );
}
