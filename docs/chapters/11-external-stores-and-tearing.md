---
title: useSyncExternalStore and tearing - external stores in concurrent React
description: Why reading a mutable store during a concurrent render can tear the UI, and how useSyncExternalStore checks snapshots and re-renders to prevent it.
---

# useSyncExternalStore and tearing: external stores in concurrent React

> [!TIP]
> **In one minute**
>
> - Data kept outside React, such as a state library's store, can change in the middle of a render that pauses between components.
> - Then one screen can show two versions of the same data at once. This is called tearing.
> - `useSyncExternalStore` prevents it: before committing, React checks the store again and, if it changed, redoes the render without pausing.
> - So read external stores through that hook (your state library usually does), and make `getSnapshot` return the same value until the data changes.

Not all state lives in React. A state library keeps its own store, a module can hold a mutable object, and the browser has values such as `navigator.onLine`. React cannot see when these change, so components have to subscribe to them. In a render that runs to completion without pausing, reading such a value during render gives every component the same answer. Once a render can pause between components ([chapter 8](08-suspense-and-transitions.md)), the value can change in the middle of a render, and one screen can end up showing two versions of the same data. This chapter shows how that happens, what `useSyncExternalStore` promises, and how React 19.3 keeps that promise.

## How tearing happens

React state cannot change in the middle of a render. Each render works from a snapshot ([chapter 4](04-state-updates-and-batching.md)): updates are queued and applied by React, so every component rendered in one pass sees the same version of the state. An external store gives no such guarantee. Reading `store.get()` during render returns whatever the store holds at that instant.

In a synchronous render that is fine, because nothing else runs between one component and the next. A transition render is different: React yields to the browser between components, and anything can run in those gaps, including a timer, a WebSocket message or an event handler that writes to the store.

```mermaid
flowchart TD
    S["startTransition: render a list of items<br/>that read store.get() during render"] --> A["Item 0 renders, reads 1"]
    A --> B["Item 1 renders, reads 1"]
    B --> Y["React yields to the browser"]
    Y --> T["A timer runs: store.set(2)"]
    T --> C["Item 2 renders, reads 2"]
    C --> D["Item 3 renders, reads 2"]
    D --> K["Commit"]
    K --> X["The screen shows 1 1 2 2:<br/>one store, two versions"]
```

The React 18 working group calls this **tearing**, a term borrowed from graphics for a visual inconsistency. Nothing crashes and every component rendered "correctly" for the value it saw. The problem is that the values come from different moments.

## useSyncExternalStore

`useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot?)` is the hook React provides for reading an external store. react.dev's [You might not need an Effect](https://react.dev/learn/you-might-not-need-an-effect#subscribing-to-an-external-store) recommends it over subscribing in an Effect and copying the value into state.

```js
let items = [];
const listeners = new Set();

export const cart = {
  add(item) {
    items = [...items, item]; // a new array, so the snapshot changes
    listeners.forEach((listener) => listener());
  },
  subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  getSnapshot() {
    return items;
  },
};

function CartBadge() {
  const items = useSyncExternalStore(cart.subscribe, cart.getSnapshot);
  return <span>{items.length}</span>;
}
```

The rules come from react.dev:

- **`subscribe(callback)`** registers `callback`, calls it whenever the store changes, and returns a function that unsubscribes. If a different `subscribe` function is passed on a re-render, React subscribes again, so declare it outside the component (or wrap it in `useCallback` if it depends on props).
- **`getSnapshot()`** returns the data the component needs. While the store has not changed, repeated calls must return the same value, compared with `Object.is`. If the data is mutable, return an immutable snapshot and cache it: return the same snapshot until the data changes. Returning a new object on every call, such as `{ todos: store.todos }` or `store.items.filter(...)`, makes React think the store always changed; react.dev's troubleshooting section describes the resulting error, "The result of `getSnapshot` should be cached".
- **`getServerSnapshot()`** is used only during server rendering and hydration, and must return the same value on the server and the client. Without it, rendering the component on the server throws.

The React 18 release post adds that the hook is intended for libraries rather than application code. Most applications use it indirectly, through the state library that provides their store.

### What React promises about transitions

react.dev's [caveats](https://react.dev/reference/react/useSyncExternalStore#caveats) for the hook state two rules that follow from avoiding tearing:

- **If the store changes during a transition render, React falls back to a blocking render.** For every transition update, React calls `getSnapshot` again just before it applies changes to the DOM. If any value differs from what was rendered, React restarts the update as a blocking one, "to ensure that every component on screen is reflecting the same version of the store."
- **Store mutations cannot be transitions.** Wrapping `store.set(...)` in `startTransition` does not make the resulting re-render a transition. That is why react.dev advises against suspending on a value from `useSyncExternalStore`, for example passing it to `use` or using it to pick a lazy component: a change will show the nearest Suspense fallback instead of keeping the old content on screen ([chapter 8](08-suspense-and-transitions.md)).

The trade is deliberate. A transition render that read a store can be thrown away and redone without yielding, and updates that come from the store are always urgent. In return, the screen never mixes versions of the store.

## Under the hood: how React detects a changed store

> **This section describes private implementation details**, checked against `react-dom` 19.3.1 by reading the source at the [`v19.3.1` tag](https://github.com/facebook/react/tree/v19.3.1). Function names, flags and the strategy can change in any release. The public rules above are what your code should rely on. Fibers, lanes and the work loop are introduced in [chapter 3](03-fiber-and-work-loop.md).

```mermaid
flowchart TD
    R["Render a component that calls<br/>useSyncExternalStore"] --> G["Call getSnapshot, return the value"]
    G --> L{"Is this render on a blocking lane?"}
    L -- "yes: sync, continuous or default" --> N["No check needed: the render<br/>does not yield"]
    L -- "no: transition, retry, idle ..." --> P["Record { getSnapshot, value }<br/>on the fiber, set StoreConsistency"]
    P --> Done["Concurrent render completes"]
    Done --> W["Walk the finished tree:<br/>call each recorded getSnapshot,<br/>compare with Object.is"]
    W -- "all equal" --> C["Commit"]
    W -- "any differ" --> SR["Throw the render away and render again<br/>synchronously, with no yielding"]
    SR --> C
    N --> C
    C --> E["Passive effect: subscribe, then<br/>compare the snapshot once more"]
```

### During render: read and record

On mount, [`mountSyncExternalStore`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberHooks.js#L1648-L1737) calls `getSnapshot` and returns its value. In development it calls `getSnapshot` a second time and logs "The result of getSnapshot should be cached" if the two results differ ([L1677-L1688](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberHooks.js#L1677-L1688)).

If the lanes being rendered are not blocking, it records a consistency check ([L1689-L1707](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberHooks.js#L1689-L1707)). [`pushStoreConsistencyCheck`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberHooks.js#L1835-L1859) appends `{ getSnapshot, value }` to a `stores` array on the component's update queue and sets the `StoreConsistency` flag on the fiber. Blocking lanes include the sync, continuous and default lanes ([`includesBlockingLane`, `ReactFiberLane.js` L684-L694](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberLane.js#L684-L694)). Those are rendered with the synchronous work loop ([`ReactFiberWorkLoop.js` L1168-L1181](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberWorkLoop.js#L1168-L1181)), which never yields, so nothing can write to the store in the middle of them.

On re-render, [`updateSyncExternalStore`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberHooks.js#L1739-L1833) reads the snapshot again and compares it with the previous one. It records a consistency check only if the snapshot changed or a different `getSnapshot` or `subscribe` was passed ([L1786-L1830](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberHooks.js#L1786-L1830)). A component that is already subscribed does not need the check for the other case: if the store changes, its subscription schedules an update, described below.

### Before commit: check, and re-render if needed

When a render finishes, [`performWorkOnRoot`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberWorkLoop.js#L1217-L1244) checks whether the render was concurrent and, if so, calls [`isRenderConsistentWithExternalStores`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberWorkLoop.js#L1703-L1760). That function walks only the parts of the finished tree whose `subtreeFlags` contain `StoreConsistency`, calls every recorded `getSnapshot` and compares the result with the rendered value using `Object.is`. A `getSnapshot` that throws also counts as a mismatch.

On a mismatch, React calls `renderRootSync` for the same lanes. The concurrent result is discarded and every component renders again. Because the synchronous loop does not yield, no other code can change the store during this second pass, and React commits it without checking again. This is the "restart as a blocking update" from react.dev, and it is the second set of item renders that the example logs.

### After commit: subscribe and look once more

The hook subscribes in a passive effect ([L1721](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberHooks.js#L1721), [`subscribeToStore`, L1884-L1900](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberHooks.js#L1884-L1900)), so a store change between render and that effect would otherwise be missed. Another passive effect, [`updateStoreInstance`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberHooks.js#L1861-L1882), stores the rendered value and compares it with `getSnapshot()` once more; a layout effect or an event that changed the store in that window causes a re-render.

### When the store changes: a SyncLane update

The callback React passes to `subscribe` calls `getSnapshot` and compares the result with the last rendered value ([`checkIfSnapshotChanged`, L1902-L1911](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberHooks.js#L1902-L1911)). If it differs, [`forceStoreRerender`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberHooks.js#L1913-L1918) schedules an update on `SyncLane`, the lane a click gets ([chapter 10](10-event-system.md)). The lane is fixed: it does not depend on whether the store was changed inside `startTransition`. That is why store mutations cannot be transitions, and the second demo in the example shows the update committed in a microtask, like a click.

Two practical consequences. `getSnapshot` is called on every render, on every store notification for every subscribed component, and again in the checks above, so it should be cheap: return stored data, not data computed on each call. And because every store change re-renders the subscribed components synchronously, a store that changes very often is cheaper to read in small pieces: subscribe each component to the smallest part of the store it needs.

## Run it

Example: [`examples/11-external-stores-and-tearing`](https://github.com/invincible2511/react-internals-visual-guide/tree/main/examples/11-external-stores-and-tearing)

```bash
cd examples
npm install
npm run dev -w 11-external-stores-and-tearing
```

Two demos, each with a log on the page and in the console. In the first, each button mounts six slow items in a transition while a timer adds 1 to a store every few milliseconds, and stops when React commits. The left panel reads `store.get()` during render: the log shows the items reading different values, and the committed row is torn, for example `1 1 2 2 3 3`. The right panel uses `useSyncExternalStore`: the log shows the six items rendered twice, first with different values, then all with the latest one, and the committed row is consistent. The second demo calls `setState` and `store.set` inside `startTransition` and prints what the DOM shows right after the call, in a microtask and at commit: the state update waits for its own task, the store update is committed in the microtask.

## Common misconceptions

- **"Tearing is a React bug."** It is a consequence of reading mutable data during a render that can pause. React state cannot tear because React controls when it changes; an external store needs `useSyncExternalStore` to get the same guarantee.
- **"Subscribing in useEffect and copying the value into state is the same thing."** react.dev calls `useSyncExternalStore` the purpose-built hook and less error-prone than manually syncing mutable data to state with an Effect. The Effect version has no check before commit and only notices changes after it has subscribed.
- **"getSnapshot can return a derived object or a filtered array."** If it returns a new value on every call, React treats the store as always changed and you get the "should be cached" error. Return stored data, or cache the derived value until the data changes.
- **"startTransition(() => store.set(x)) makes the update a transition."** Store updates always re-render synchronously. Use React state for updates that should be transitions.
- **"useSyncExternalStore turns off concurrent rendering."** A transition that reads a store stays concurrent. React only redoes it synchronously if a store it read actually changed during the render.

## Check yourself

<details markdown="1">
<summary>1. Two components read the same <code>useState</code> value in one transition render. Can they show different values? What if they read a module-level variable instead?</summary>

They cannot with state: React applies state updates itself, and every component in one render sees the same version. With a module-level variable they can, because each component reads it at a different moment and a transition render can yield between them, letting other code change it.
</details>

<details markdown="1">
<summary>2. A list rendered in a transition reads a store with <code>useSyncExternalStore</code>, and a WebSocket message updates the store halfway through. What ends up on screen?</summary>

Every item shows the same value. Before committing, React calls each `getSnapshot` again, sees that the store changed, and renders the update again as a blocking render, which nothing can interrupt.
</details>

<details markdown="1">
<summary>3. <code>getSnapshot</code> returns <code>store.todos.filter((t) =&gt; !t.done)</code>. What happens, and how do you fix it?</summary>

Each call returns a new array, so `Object.is` never matches and React reports that the result of `getSnapshot` should be cached. Return `store.todos` and filter in the component (with `useMemo` if it is expensive), or cache the filtered array and return the same one until `store.todos` changes.
</details>

<details markdown="1">
<summary>4. A component suspends with <code>use(fetchProduct(id))</code>, where <code>id</code> comes from <code>useSyncExternalStore</code>. The store's <code>setId</code> is called inside <code>startTransition</code>. Does the old product stay on screen while the new one loads?</summary>

No. Store updates cannot be transitions, so the suspended render shows the nearest Suspense fallback. Keep values that drive suspending in React state, or avoid suspending on store values, as react.dev advises.
</details>

<details markdown="1">
<summary>5. In React 19.3, how does React find out that a store changed during a concurrent render?</summary>

While rendering on a non-blocking lane, each `useSyncExternalStore` call records its `getSnapshot` and the value it returned on the fiber and flags it. When the render completes, React walks the flagged parts of the tree, calls each `getSnapshot` again and compares with `Object.is`. On any mismatch it renders again synchronously. This is an implementation detail.
</details>

## References

- react.dev: [`useSyncExternalStore`](https://react.dev/reference/react/useSyncExternalStore), its [caveats](https://react.dev/reference/react/useSyncExternalStore#caveats), [adding support for server rendering](https://react.dev/reference/react/useSyncExternalStore#adding-support-for-server-rendering) and [the "should be cached" error](https://react.dev/reference/react/useSyncExternalStore#im-getting-an-error-the-result-of-getsnapshot-should-be-cached)
- react.dev: [You might not need an Effect, subscribing to an external store](https://react.dev/learn/you-might-not-need-an-effect#subscribing-to-an-external-store)
- react.dev: [`useTransition`](https://react.dev/reference/react/useTransition)
- React blog: [React v18.0, `useSyncExternalStore`](https://react.dev/blog/2022/03/29/react-v18#usesyncexternalstore)
- React 18 working group: [What is tearing?](https://github.com/reactwg/react-18/discussions/69)
- React source at v19.3.1: [`ReactFiberHooks.js`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberHooks.js) (the hook, consistency checks, subscription), [`ReactFiberWorkLoop.js`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberWorkLoop.js) (the check before commit and the synchronous retry), [`ReactFiberLane.js`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberLane.js) (blocking lanes)

## Next

[Chapter 12](12-refs-and-commit-order.md) looks at the commit phase more closely: when refs attach and detach, and how that orders against layout and passive effects.
