import { Suspense, memo, use, useDeferredValue, useState, useTransition } from 'react';

// A tiny cache so each tab's promise is created once and reused across
// renders. `use` needs a stable promise; one created during render would be
// new on every attempt and never settle from React's point of view.
const cache = new Map();

function loadTab(name) {
  if (!cache.has(name)) {
    cache.set(
      name,
      new Promise((resolve) => {
        setTimeout(() => {
          resolve(`"${name}" loaded at ${new Date().toLocaleTimeString()}`);
        }, 1500);
      }),
    );
  }
  return cache.get(name);
}

function TabBody({ name }) {
  const text = use(loadTab(name));
  return <p>{text}</p>;
}

const tabs = ['profile', 'activity', 'settings'];

function Tabs() {
  const [tab, setTab] = useState('profile');
  const [useTransitionForTabs, setUseTransitionForTabs] = useState(false);
  const [isPending, startTransition] = useTransition();

  function select(next) {
    if (useTransitionForTabs) {
      startTransition(() => setTab(next));
    } else {
      setTab(next);
    }
  }

  return (
    <section>
      <h2>1. Suspense with and without a transition</h2>
      <label>
        <input
          type="checkbox"
          checked={useTransitionForTabs}
          onChange={(e) => setUseTransitionForTabs(e.target.checked)}
        />{' '}
        Switch tabs inside startTransition
      </label>{' '}
      <button onClick={() => cache.clear()}>Forget loaded tabs</button>
      <p>
        {tabs.map((name) => (
          <button
            key={name}
            onClick={() => select(name)}
            aria-pressed={name === tab}
          >
            {name}
          </button>
        ))}
        {isPending && <span className="hint"> switching...</span>}
      </p>
      <div style={{ opacity: isPending ? 0.6 : 1 }}>
        <Suspense fallback={<p>Loading tab...</p>}>
          <TabBody name={tab} />
        </Suspense>
      </div>
      <p className="hint">
        Unticked: clicking a tab that has not loaded yet replaces the visible
        content with the fallback. Ticked: React keeps showing the old tab
        (dimmed, with <code>isPending</code>) until the new one is ready.
        Click &quot;Forget loaded tabs&quot; to make every tab slow again.
      </p>
    </section>
  );
}

function busyWait(ms) {
  const end = performance.now() + ms;
  while (performance.now() < end) {
    // Simulates a component that is slow to render.
  }
}

// Each item is its own slow component. React can only pause between
// components, never in the middle of one, so splitting the work is what
// lets a background render be interrupted.
function SlowItem({ text }) {
  busyWait(1);
  return <li>{text}</li>;
}

const SlowList = memo(function SlowList({ query }) {
  const items = [];
  for (let i = 0; i < 150; i += 1) {
    items.push(<SlowItem key={i} text={`${query || '(empty)'} #${i}`} />);
  }
  return <ul style={{ maxHeight: '10rem', overflow: 'auto' }}>{items}</ul>;
});

function DeferredSearch() {
  const [query, setQuery] = useState('');
  const [defer, setDefer] = useState(true);
  const deferredQuery = useDeferredValue(query);
  const listQuery = defer ? deferredQuery : query;
  const isStale = defer && query !== deferredQuery;

  return (
    <section>
      <h2>2. useDeferredValue keeps typing responsive</h2>
      <label>
        <input
          type="checkbox"
          checked={defer}
          onChange={(e) => setDefer(e.target.checked)}
        />{' '}
        Render the list from a deferred value
      </label>
      <p>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="type quickly"
        />
      </p>
      <div style={{ opacity: isStale ? 0.6 : 1 }}>
        <SlowList query={listQuery} />
      </div>
      <p className="hint">
        Each render of the list takes about 150 ms. Unticked, every keystroke
        waits for it and the input lags. Ticked, the input updates first and
        the list re-renders in the background; if you type again before it
        finishes, React abandons that render and starts over with the newer
        value.
      </p>
    </section>
  );
}

export default function App() {
  return (
    <>
      <h1>Suspense, transitions and concurrent rendering</h1>
      <Tabs />
      <DeferredSearch />
    </>
  );
}
