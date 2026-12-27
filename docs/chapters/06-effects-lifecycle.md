---
title: useEffect vs useLayoutEffect - effect timing, cleanup and Strict Mode
description: useEffect vs useLayoutEffect explained - when each effect runs, how cleanup works, and why Strict Mode runs effects twice in development.
---

# useEffect vs useLayoutEffect: effect timing, cleanup and Strict Mode

> [!TIP]
> **In one minute**
>
> - Effects keep a component in sync with things outside React, such as a timer or a subscription. They run after the commit, never during render.
> - `useLayoutEffect` runs after the page is updated but before the browser paints. `useEffect` is the default and usually runs after paint.
> - Before an effect runs again, and when the component goes away, React calls its cleanup with the old values.
> - So write a cleanup that fully undoes the setup. In development, Strict Mode runs setup, cleanup, setup on mount to check exactly that.

Effects let a component synchronize with something outside React: a subscription, a timer, a non-React widget, the document title. They run after React has committed, never during rendering, and never during server rendering.

## Where effects sit in an update

```mermaid
sequenceDiagram
    participant R as Render
    participant C as Commit
    participant L as Layout effects
    participant B as Browser paint
    participant P as Passive effects
    R->>C: new UI description is ready
    C->>C: apply DOM changes
    C->>L: run useLayoutEffect cleanups, then setups
    Note over L: DOM is updated, screen is not painted yet. Blocks paint.
    L->>B: browser paints
    B->>P: run useEffect cleanups, then setups
    Note over P: usually after paint (see the exceptions below)
```

- **`useLayoutEffect`** runs after the DOM has been updated and before the browser paints. Use it when you must measure layout and adjust before the user sees anything, such as positioning a tooltip. It blocks painting, so keep it short.
- **`useEffect`** is the default. If the update was not caused by a discrete interaction such as a click, React generally lets the browser paint first. If it was caused by one, React may run the effect before paint so the result is observable by the event system. Either way, do not rely on `useEffect` to block painting: if you need that, use `useLayoutEffect`.
- **`useInsertionEffect`** fires before layout effects and is meant for CSS-in-JS libraries that inject styles. Application code rarely needs it.

## Dependencies decide when an effect re-runs

| Dependencies | Effect runs |
|---|---|
| none (`useEffect(fn)`) | after every commit of this component |
| `[]` | after the first commit only (plus the Strict Mode check below) |
| `[a, b]` | after the first commit, and after any commit where `a` or `b` changed by `Object.is` |

Objects and functions created during render are new on every render, so listing them as dependencies makes the effect re-run every time.

## Cleanup

The function you return from an effect is its cleanup. React calls it:

- **before re-running the effect**, with the values from the previous render, so the old subscription is removed before the new one is created;
- **on unmount**.

```mermaid
stateDiagram-v2
    [*] --> Mounted: commit, then setup(deps v1)
    Mounted --> Mounted: re-render, deps unchanged, nothing runs
    Mounted --> Updated: deps changed, cleanup(v1), then setup(v2)
    Updated --> Updated: deps changed again, cleanup(old), then setup(new)
    Mounted --> [*]: unmount, cleanup(v1)
    Updated --> [*]: unmount, cleanup(latest)
```

## What Strict Mode adds, in development only

With `<StrictMode>`, React deliberately runs some code an extra time in development to surface bugs. None of this happens in production.

- Component bodies, state initializers and updater functions are called twice. One result is discarded.
- On mount, every effect runs **setup, cleanup, setup** instead of just setup. If your cleanup does not fully undo the setup, this exposes it.
- Since React 19, ref callbacks are also run an extra time on mount, and `useMemo` and `useCallback` reuse the result of the first call during the second render.
- Since React 19.3, the same double invocation of effects also happens when hydrating server-rendered HTML.

This is the console output of the example with React 19.3.1, mounting the same component once without and once inside `<StrictMode>`:

```text
[plain]  render                 topic=news
[strict] render                 topic=news
[strict] render                 topic=news
[plain]  layout effect setup    topic=news
[strict] layout effect setup    topic=news
[plain]  passive effect setup   topic=news
[strict] passive effect setup   topic=news
[strict] layout effect cleanup  topic=news
[strict] passive effect cleanup topic=news
[strict] layout effect setup    topic=news
[strict] passive effect setup   topic=news
```

And after changing the dependency (plain panel only, for brevity):

```text
[plain] render                 topic=sport
[plain] layout effect cleanup  topic=news
[plain] layout effect setup    topic=sport
[plain] passive effect cleanup topic=news
[plain] passive effect setup   topic=sport
```

The cleanup sees `news`, the old value, before the setup sees `sport`.

## Effects you might not need

Many effects only compute something from props or state, or respond to a user action. Those belong in the render (as a calculation) or in an event handler. React 19.2 also added `useEffectEvent`, for reading the latest props and state inside an effect without making them dependencies. See the references for both.

## Run it

Example: [`examples/06-effects-lifecycle`](https://github.com/invincible2511/react-internals-visual-guide/tree/main/examples/06-effects-lifecycle)

```bash
cd examples
npm install
npm run dev -w 06-effects-lifecycle
```

Mount, change the topic, re-render with the same topic, and unmount, with the console open. Strict Mode effects only show up in `npm run dev`.

## Common misconceptions

- **"Effects running twice is a React bug."** It is a development-only check from Strict Mode. If it breaks your app, the cleanup is incomplete.
- **"`useEffect` with `[]` is componentDidMount."** It is "synchronize with nothing that changes". In development it is set up, cleaned up and set up again on mount.
- **"`useEffect` always runs after paint."** Usually, but React may run it before paint for updates caused by discrete interactions such as clicks.
- **"Effects are for reacting to state changes."** Derived values belong in render; reactions to user actions belong in event handlers. Effects are for synchronizing with external systems.

## Check yourself

<details markdown="1">
<summary>1. A tooltip flickers in the wrong spot for one frame before jumping into place. Which hook fixes it, and why?</summary>

`useLayoutEffect`. It runs after the DOM update and before paint, so the measured position is applied before the user sees the frame.
</details>

<details markdown="1">
<summary>2. An effect subscribes to <code>roomId</code>. The prop changes from "a" to "b". What runs, in which order, with which values?</summary>

The cleanup from the previous render runs with "a", then the setup runs with "b".
</details>

<details markdown="1">
<summary>3. Why does a <code>[]</code> effect run its setup twice in development with Strict Mode?</summary>

React runs one extra setup and cleanup cycle on mount to check that the cleanup mirrors the setup. It does not happen in production.
</details>

<details markdown="1">
<summary>4. A component re-renders but its effect dependencies did not change. Does the effect run?</summary>

No. Only effects with no dependency array, or with a changed dependency, run after a commit.
</details>

## References

- react.dev: [Synchronizing with effects](https://react.dev/learn/synchronizing-with-effects)
- react.dev: [`useEffect` reference and caveats](https://react.dev/reference/react/useEffect)
- react.dev: [`useLayoutEffect`](https://react.dev/reference/react/useLayoutEffect)
- react.dev: [`useInsertionEffect`](https://react.dev/reference/react/useInsertionEffect)
- react.dev: [`<StrictMode>`](https://react.dev/reference/react/StrictMode)
- react.dev: [You might not need an effect](https://react.dev/learn/you-might-not-need-an-effect)
- react.dev: [`useEffectEvent`](https://react.dev/reference/react/useEffectEvent)
- React blog: [React 19 upgrade guide, Strict Mode changes](https://react.dev/blog/2024/04/25/react-19-upgrade-guide#strict-mode-improvements)
- React blog: [React 19.3](https://react.dev/blog/2026/09/09/react-19-3)
