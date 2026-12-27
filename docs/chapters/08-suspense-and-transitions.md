---
title: React Suspense and transitions explained - concurrent rendering
description: React Suspense, useTransition and useDeferredValue explained - how concurrent rendering keeps the UI responsive and when a fallback is shown.
---

# React Suspense and transitions explained: concurrent rendering

> [!TIP]
> **In one minute**
>
> - Some updates are urgent, like typing. Others can wait, like filtering a long list. Transitions mark the second kind so typing stays responsive.
> - `<Suspense>` shows a fallback while something inside is still loading, but only for sources React knows about, such as `lazy` or `use`.
> - Inside a transition, React keeps the old content on screen while the new content loads, instead of flashing a spinner.
> - So wrap a slow tab switch in `startTransition`. And remember that a fetch inside `useEffect` never triggers a Suspense fallback.

Some updates are urgent (a keystroke should appear immediately) and some are not (a list filtered by that keystroke can wait a moment). Some parts of the UI are ready now and some are still loading. Concurrent rendering, Suspense and transitions are React's tools for both situations.

## Concurrent rendering in one paragraph

Since React 18, with `createRoot`, rendering can be interruptible. React can start rendering an update, pause between components to let the browser handle input, and then continue, restart with newer data, or abandon the render. Because rendering does not touch the screen until the commit ([chapter 1](01-render-and-commit.md)), an abandoned render leaves no trace. In practice you opt into it by marking updates as non-urgent (transitions and deferred values); an ordinary urgent update, such as typing into an input, is rendered without yielding. In [chapter 3](03-fiber-and-work-loop.md) terms: the concurrent work loop checks whether it should yield between fibers.

## Suspense: declaring what to show while something is not ready

`<Suspense fallback={<Spinner />}>` shows the fallback while any component inside it is *suspended*, that is, cannot finish rendering yet. Per react.dev, Suspense is activated by Suspense-enabled sources, such as:

- code loaded with `lazy`,
- reading a promise with `use`, including data from a Suspense-enabled framework or streamed from Server Components,
- stylesheets rendered with `<link rel="stylesheet">` and a `precedence` prop,
- waiting for HTML during streaming server rendering.

Suspense does **not** detect data fetched inside an effect or an event handler. A `fetch` in `useEffect` is invisible to it.

```mermaid
stateDiagram-v2
    [*] --> Fallback: first render, a child suspends
    Fallback --> Content: data ready, React retries and commits
    Content --> Fallback: urgent update suspends again
    Content --> KeepOld: update inside a transition suspends
    KeepOld --> Content: new data ready, commit
    note right of KeepOld
        old content stays visible,
        isPending is true
    end note
```

A few documented details:

- If a tree suspends before it has ever mounted, React keeps no state for it and retries from scratch when ready.
- In React 19, when a component suspends, React commits the nearest fallback right away and then renders the suspended siblings afterwards to start their loading early ("pre-warming").
- React reveals suspended content at most once every 300 ms, so boundaries that become ready close together appear together.
- The promise passed to `use` must be stable across renders, for example cached. A promise created during render is new on every attempt.

## Transitions: keeping what is already on screen

Without a transition, if an update makes visible content suspend, React replaces that content with the nearest fallback. A tab switch then flashes a spinner over content the user was looking at.

Wrapping the update in `startTransition` (or using `useTransition`) marks it as non-urgent. React then:

- keeps showing the already revealed content instead of the fallback while the new content loads,
- renders the transition in the background, interruptibly, so urgent updates such as typing stay responsive,
- exposes `isPending` from `useTransition` so you can show a subtle pending state.

A transition does not wait for everything: newly appearing `<Suspense>` boundaries inside the new content still show their own fallbacks. If you *want* a fallback, for example when navigating to a different profile, put a different `key` on the boundary or a parent.

```mermaid
sequenceDiagram
    participant U as User
    participant R as React
    participant S as Screen
    U->>R: click tab (inside startTransition)
    R->>R: render new tab in the background
    R-->>S: keep old tab visible, isPending = true
    Note over R: new tab suspends on data
    U->>R: types in a search box (urgent)
    R->>S: commit the keystroke right away
    Note over R: data arrives
    R->>R: finish the transition render
    R->>S: commit new tab, isPending = false
```

In React 19 the function passed to `startTransition` can be async; such transitions are called Actions. react.dev also notes that a transition cannot be used to control a text input: the input's own state must update urgently.

## useDeferredValue: the same idea for a value

`const deferred = useDeferredValue(query)` returns the previous value at first, then re-renders in the background with the new one. Pass `deferred` to an expensive child (memoized, so it can skip the urgent render) and the input stays responsive while the list catches up. The background render is interruptible: if `query` changes again, React abandons it and starts over with the latest value.

## Run it

Example: [`examples/08-suspense-and-transitions`](https://github.com/invincible2511/react-internals-visual-guide/tree/main/examples/08-suspense-and-transitions)

```bash
cd examples
npm install
npm run dev -w 08-suspense-and-transitions
```

Two demos: tabs that read slow data with `use`, switched with and without `startTransition`; and a slow list driven by a plain value or by `useDeferredValue`. The list is split into many small slow components on purpose, because React can only yield between components.

## Common misconceptions

- **"Suspense is a data-fetching library."** It is a way to declare loading states. The data has to come from a Suspense-enabled source.
- **"Wrapping a component that fetches in useEffect with Suspense shows the fallback."** It does not; Suspense cannot see effect-based fetching.
- **"Transitions make rendering faster."** They make it interruptible and lower priority. The total work is the same.
- **"Concurrent rendering runs components in parallel threads."** It all happens on the main thread, in small pieces.
- **"startTransition delays the update by a fixed time."** There is no timer. React renders it as soon as urgent work allows.

## Check yourself

<details markdown="1">
<summary>1. A component fetches in <code>useEffect</code> and is wrapped in <code>&lt;Suspense&gt;</code>. When is the fallback shown?</summary>

Never, because of that fetch. Suspense only reacts to Suspense-enabled sources such as `lazy` or `use` with a cached promise.
</details>

<details markdown="1">
<summary>2. Switching tabs replaces the current tab with a spinner. What one change keeps the old tab visible instead?</summary>

Make the tab switch a transition: wrap the state update in `startTransition`, or use `useTransition` to also get `isPending`.
</details>

<details markdown="1">
<summary>3. Why might <code>useDeferredValue</code> fail to keep typing smooth if the slow work is in one big component?</summary>

React can only pause between components. One component that takes 150 ms to render blocks the main thread for 150 ms, deferred or not.
</details>

<details markdown="1">
<summary>4. During a transition, you navigate to a different user's profile and want the fallback to show. How?</summary>

Give the Suspense boundary, or a component above it, a key based on the user, such as `key={userId}`. React then treats it as new content.
</details>

## References

- react.dev: [`<Suspense>`](https://react.dev/reference/react/Suspense)
- react.dev: [`useTransition`](https://react.dev/reference/react/useTransition)
- react.dev: [`startTransition`](https://react.dev/reference/react/startTransition)
- react.dev: [`useDeferredValue`](https://react.dev/reference/react/useDeferredValue)
- react.dev: [`use`](https://react.dev/reference/react/use)
- React blog: [React v18.0, concurrent rendering](https://react.dev/blog/2022/03/29/react-v18#what-is-concurrent-react)
- React blog: [React v19, Actions](https://react.dev/blog/2024/12/05/react-19#actions)
- React blog: [React 19 upgrade guide, Suspense pre-warming](https://react.dev/blog/2024/04/25/react-19-upgrade-guide)
