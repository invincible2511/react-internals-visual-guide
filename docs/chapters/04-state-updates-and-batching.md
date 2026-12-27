---
title: How React state updates work - batching and the update queue
description: How React state updates work - why setState does not change the value right away, how automatic batching works, and how updater functions are queued.
---

# How React state updates work: batching and the update queue

> [!TIP]
> **In one minute**
>
> - Calling a `set` function does not change your variable. It queues an update and asks React to render again.
> - Inside one render, state is a fixed snapshot. Reading it right after calling the setter still gives the old value.
> - React collects all the updates from one event and handles them in a single render. This is called batching.
> - So when the next value depends on the last one, pass a function: `setCount(c => c + 1)`. And create new objects instead of changing old ones.

Calling a `set` function does not change any variable. It puts an update in a queue and asks React to render again. Once that clicks, most "my state is one behind" bugs explain themselves.

## State is a snapshot

During a render, `count` is a constant. Event handlers created in that render close over that value. Calling `setCount(count + 1)` three times in one handler queues three updates that all say "set it to 1", so the result is 1, not 3. Reading `count` right after calling the setter still gives the old value, because the handler is still running inside the old render's snapshot.

## Updates go into a queue

Each `useState` hook has a queue. During the next render, React starts from the current state and applies the queued updates in order:

- a **value** (`setCount(5)`) replaces the state,
- an **updater function** (`setCount(c => c + 1)`) is called with the result so far.

```mermaid
flowchart LR
    S0["state: 0"] --> U1["setCount(5)<br/>replace"] --> S1["5"]
    S1 --> U2["setCount(c => c + 1)<br/>updater"] --> S2["6"]
    S2 --> U3["setCount(42)<br/>replace"] --> S3["42"]
    S3 --> U4["setCount(c => c * 2)<br/>updater"] --> S4["84: value used for the next render"]
```

Updater functions run during rendering, so they must be pure. In Strict Mode, React calls them twice in development to help you notice impure ones.

Under the hood (an implementation detail, checked against React 19.3), each hook object on the fiber has a `queue`, and pending updates are kept as a linked list of update objects, each carrying the action and a priority lane. You never touch these directly.

## Batching

React waits until the event handler has finished before rendering, and processes all the updates queued during it in one render. This is batching, and it is why three `set` calls cause one render, not three.

Since React 18 (with `createRoot`), batching is automatic in more places: updates inside promises, `setTimeout`, native event handlers and any other callback are batched too. Before React 18 only updates inside React event handlers were batched.

React does not batch across separate user actions. Two clicks are two events, and each is handled on its own.

```mermaid
sequenceDiagram
    participant U as User
    participant H as Event handler
    participant Q as Update queues
    participant R as React
    U->>H: click
    H->>Q: setCount(c => c + 1)
    H->>Q: setFlag(true)
    H->>Q: setCount(c => c + 1)
    H-->>R: handler returns
    R->>Q: process all queued updates
    R->>R: one render
    R->>R: one commit
```

## Opting out: flushSync

`flushSync(() => setCount(...))` from `react-dom` forces React to render and commit the updates inside the callback before `flushSync` returns. It is occasionally needed when you must read the updated DOM right away (for example, to scroll to a newly added item). It is a performance cost and should be rare.

## Skipping a render

If the new state is the same as the current one by `Object.is`, React skips re-rendering the component and its children. This is why mutating an object or array and passing the same reference back does nothing: `Object.is(sameArray, sameArray)` is true. Create a new object or array instead.

## Run it

Example: [`examples/04-state-updates-and-batching`](https://github.com/invincible2511/react-internals-visual-guide/tree/main/examples/04-state-updates-and-batching)

```bash
cd examples
npm install
npm run dev -w 04-state-updates-and-batching
```

Every render logs a numbered line to the console. Compare values vs updater functions, batching inside `setTimeout` and after `await`, and `flushSync` producing two renders.

## Common misconceptions

- **"setState is asynchronous, like a promise."** It is not a promise and there is nothing to `await`. It queues an update; the value changes in the next render.
- **"Each set call causes a render."** Updates queued during one event are batched into one render.
- **"Batching only works in React event handlers."** That was true before React 18. With `createRoot`, updates in timeouts, promises and native handlers are batched too.
- **"Mutating state and calling set with it will re-render."** Same reference, `Object.is` equal, so React can skip the render.

## Check yourself

<details markdown="1">
<summary>1. A handler calls <code>setCount(count + 1)</code> twice, then <code>console.log(count)</code>. Count was 0. What is logged and what renders next?</summary>

It logs `0`. The next render shows `1`, because both updates said "set it to 0 + 1".
</details>

<details markdown="1">
<summary>2. What is the result of <code>setN(1); setN(n =&gt; n + 10); setN(n =&gt; n * 3)</code> starting from 0?</summary>

33: replace with 1, add 10, multiply by 3.
</details>

<details markdown="1">
<summary>3. A <code>setTimeout</code> callback calls two different setters. How many renders happen in React 19 with <code>createRoot</code>?</summary>

One. Automatic batching covers timeouts and promises as well as React event handlers.
</details>

<details markdown="1">
<summary>4. Why should updater functions be pure?</summary>

React calls them during rendering, and may call them more than once (twice in Strict Mode in development). A side effect inside would run an unpredictable number of times.
</details>

## References

- react.dev: [State as a snapshot](https://react.dev/learn/state-as-a-snapshot)
- react.dev: [Queueing a series of state updates](https://react.dev/learn/queueing-a-series-of-state-updates)
- react.dev: [`useState` reference and caveats](https://react.dev/reference/react/useState)
- react.dev: [`flushSync`](https://react.dev/reference/react-dom/flushSync)
- React blog: [React v18.0, automatic batching](https://react.dev/blog/2022/03/29/react-v18#new-feature-automatic-batching)
