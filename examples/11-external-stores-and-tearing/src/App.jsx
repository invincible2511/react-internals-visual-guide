import {
  startTransition,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { flushSync } from 'react-dom';

// A minimal external store: a mutable value and a set of listeners.
// React knows nothing about it until a component subscribes.
function createStore(initial) {
  let value = initial;
  const listeners = new Set();
  return {
    get: () => value,
    set(next) {
      value = next;
      listeners.forEach((listener) => listener());
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

// A log written straight to a <pre>, not kept in state, so logging never
// causes a render and cannot change the order being observed.
function useLog() {
  const output = useRef(null);
  const log = useCallback((line) => {
    console.log(line);
    output.current.textContent += line + '\n';
  }, []);
  const clear = useCallback(() => {
    output.current.textContent = '';
  }, []);
  return [output, log, clear];
}

function busyWait(ms) {
  const end = performance.now() + ms;
  while (performance.now() < end) {
    // Simulates a component that is slow to render.
  }
}

// 1. Tearing during a transition

const ITEMS = 6;

// Each panel gets its own store, so one panel's mutations never reach the
// other panel's subscribed components.
const plainStore = createStore(0);
const syncedStore = createStore(0);

// Each item is slow, so a transition render yields between items and the
// interval below gets to change the store in the middle of the render.
function PlainItem({ index, store, log }) {
  const value = store.get();
  busyWait(15);
  log(`  item ${index} rendered with ${value}`);
  return <span className="cell">{value}</span>;
}

function SyncedItem({ index, store, log }) {
  const value = useSyncExternalStore(store.subscribe, store.get);
  busyWait(15);
  log(`  item ${index} rendered with ${value}`);
  return <span className="cell">{value}</span>;
}

function Items({ Item, store, log, onCommit }) {
  const row = useRef(null);
  useLayoutEffect(() => {
    onCommit(row.current);
  }, [onCommit]);
  const items = [];
  for (let i = 0; i < ITEMS; i += 1) {
    items.push(<Item key={i} index={i} store={store} log={log} />);
  }
  return (
    <div ref={row} className="cells">
      {items}
    </div>
  );
}

function TearingPanel({ title, Item, store }) {
  const [output, log, clear] = useLog();
  const [shown, setShown] = useState(false);
  const ticker = useRef(null);

  const onCommit = useCallback(
    (row) => {
      clearInterval(ticker.current);
      const values = [...row.children].map((cell) => cell.textContent);
      const torn = new Set(values).size > 1;
      log(
        `[commit] the screen shows ${values.join(' ')}: ` +
          (torn ? 'torn' : 'consistent') +
          `, store is ${store.get()}`,
      );
    },
    [log, store],
  );

  function run() {
    // Unmount the previous items first, so no subscribed component from the
    // last run reacts to the mutations below.
    flushSync(() => setShown(false));
    clear();
    log(`store is ${store.get()}; rendering ${ITEMS} slow items in a transition`);
    clearInterval(ticker.current);
    ticker.current = setInterval(() => store.set(store.get() + 1), 2);
    startTransition(() => setShown(true));
  }

  return (
    <div>
      <h3>{title}</h3>
      <button onClick={run}>Render in a transition</button>
      {shown && <Items Item={Item} store={store} log={log} onCommit={onCommit} />}
      <pre ref={output} />
    </div>
  );
}

function TearingDemo() {
  return (
    <section>
      <h2>1. Tearing during a transition</h2>
      <div className="row">
        <TearingPanel
          title="store.get() during render"
          Item={PlainItem}
          store={plainStore}
        />
        <TearingPanel
          title="useSyncExternalStore"
          Item={SyncedItem}
          store={syncedStore}
        />
      </div>
      <p className="hint">
        Each button mounts six slow items in a transition while a timer adds 1
        to the store every few milliseconds. The timer stops when React commits.
        On the left, each item reads the store when it renders, so items
        rendered after a pause show a newer value: one screen, several versions
        of the store. On the right, React checks every snapshot again before
        committing, finds that the store changed, and renders all items again
        synchronously. That is why the log shows twelve item renders and one
        value on screen.
      </p>
    </section>
  );
}

// 2. Store updates are never transitions

const counterStore = createStore(0);

function TransitionDemo() {
  const [output, log, clear] = useLog();
  const [stateCount, setStateCount] = useState(0);
  const storeCount = useSyncExternalStore(counterStore.subscribe, counterStore.get);
  const stateShown = useRef(null);
  const storeShown = useRef(null);

  useLayoutEffect(() => {
    if (stateCount > 0) log('  [commit] the DOM now shows ' + stateCount);
  }, [stateCount, log]);
  useLayoutEffect(() => {
    if (storeCount > 0) log('  [commit] the DOM now shows ' + storeCount);
  }, [storeCount, log]);

  function check(shown) {
    log('  right after the call: the DOM shows ' + shown.current.textContent);
    queueMicrotask(() =>
      log('  in a microtask queued after it: the DOM shows ' + shown.current.textContent),
    );
  }

  return (
    <section>
      <h2>2. A store update inside startTransition is still blocking</h2>
      <p>
        useState: <strong ref={stateShown}>{stateCount}</strong>, store:{' '}
        <strong ref={storeShown}>{storeCount}</strong>
      </p>
      <button
        onClick={() => {
          clear();
          log('startTransition(() => setCount(c => c + 1))');
          startTransition(() => setStateCount((c) => c + 1));
          check(stateShown);
        }}
      >
        setState in startTransition
      </button>
      <button
        onClick={() => {
          clear();
          log('startTransition(() => store.set(store.get() + 1))');
          startTransition(() => counterStore.set(counterStore.get() + 1));
          check(storeShown);
        }}
      >
        store.set in startTransition
      </button>
      <pre ref={output} />
      <p className="hint">
        The state update is a transition: it is rendered later, in its own
        task, so the commit line comes last. The store update notifies
        useSyncExternalStore, which schedules a synchronous re-render whether
        or not the mutation happened inside <code>startTransition</code>, so a
        microtask queued after the call already sees the new DOM. The
        microtask timing is a React 19.3 implementation detail, shown here only
        to make the priority visible.
      </p>
    </section>
  );
}

export default function App() {
  return (
    <>
      <h1>External stores and tearing</h1>
      <TearingDemo />
      <TransitionDemo />
    </>
  );
}
