---
title: StrictMode in React 19 - double render, effect remount and ref callbacks in development
description: What StrictMode does in React 19 development builds, including double-invoked render and initializers, the simulated unmount and remount of effects, ref callbacks running twice, why it exists and why none of it happens in production.
---

# StrictMode: extra work in development to expose impure code in React 19

> [!TIP]
> **In one minute**
>
> - `<StrictMode>` makes React do extra work in development only, so some bugs show up early. Production builds do none of it.
> - It calls your components and hook initializers twice, and on mount runs effects and ref callbacks an extra time: setup, cleanup, setup.
> - State is kept through all of this, and only one of the two render results is committed to the page.
> - So if something doubles or breaks under StrictMode, look for side effects in render or a cleanup that does not fully undo its setup.

`<StrictMode>` wraps part of your tree and makes React do extra work in development builds so that certain bugs show up early. It renders no UI and has no effect in production. This chapter lists exactly what the extra work is, why it exists, and how to see it for yourself.

## What you can rely on

react.dev documents these points:

- **[`StrictMode`](https://react.dev/reference/react/StrictMode)** enables additional development-only behaviours and warnings for the tree inside it. Wrapping the root in it is the normal setup.
- **Components re-render an extra time.** React calls your component function, and functions you pass to hooks such as the `useState` initializer, `useMemo` and `useReducer`, [an extra time](https://react.dev/reference/react/StrictMode#fixing-bugs-found-by-double-rendering-in-development) to find impure calculations. One of the two results is used and the other is discarded.
- **Effects run an extra setup and cleanup cycle.** After a component mounts, React [simulates unmounting and remounting it](https://react.dev/reference/react/StrictMode#fixing-bugs-found-by-re-running-effects-in-development): setup, cleanup, setup. A missing or wrong cleanup then shows up as a visible bug.
- **Ref callbacks run an extra cycle too.** React 19 [re-runs ref callbacks](https://react.dev/reference/react/StrictMode#fixing-bugs-found-by-re-running-ref-callbacks-in-development) once more on mount in development, so a callback that does not clean up after itself is exposed.
- **None of this happens in production.** The reference states these checks are development only.

```jsx
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
```

## Why it exists

React's model is that rendering is a pure calculation of the UI from props, state and context ([chapter 1](01-render-and-commit.md)), and that an effect can be started and stopped without harm ([chapter 6](06-effects-lifecycle.md)). Later features rely on both: React may start a render and throw it away, or hide and re-show a subtree that keeps its state. StrictMode does not detect impurity directly. It makes an impure component produce a visibly wrong result now, instead of in a rare concurrent case later.

```mermaid
flowchart TD
    M["Component mounts<br/>in a StrictMode tree"] --> D{"Development build?"}
    D -->|"No (production)"| P["One render, one setup.<br/>Nothing extra runs"]
    D -->|"Yes"| R["Render and hook initializers<br/>called twice, one result kept"]
    R --> C["Commit: refs attached,<br/>effects set up"]
    C --> S["Simulated unmount:<br/>ref and effect cleanups run"]
    S --> N["Simulated remount:<br/>refs attached, effects set up again"]
```

## What the extra work looks like

In the example, one component logs from its render, a `useState` initializer, a `useMemo` callback, an effect and a ref callback. In a development build on mount, the log reads in this order:

1. `render`, then the `useState` initializer twice, then the `useMemo` callback twice, then `render` again.
2. `ref callback attach` and `effect setup`: the real commit.
3. `ref cleanup` and `effect cleanup`: the simulated unmount.
4. `ref callback attach` and `effect setup` again: the simulated remount.

The component function ran twice, and each initializer function ran twice. On a later state update, the component renders twice in development and once in production. The simulated remount happens only on mount, not on updates. The state is not reset by the simulated remount, so effects see the same state they had before.

In a production build the same page logs `render`, `useState initializer`, `useMemo callback`, `ref callback attach` and `effect setup`, once each.

Two things follow from this. A component that mutates something outside itself in render, such as pushing to a shared array, will do it twice, and the second call is the bug the double render is there to show. And an effect that subscribes without unsubscribing will leave two subscriptions after mount.

> [!NOTE]
> The log in the example shows a ref cleanup and attach again after each state update, in both builds. That is not StrictMode. The ref callback is an inline function, which is a new function every render, so React detaches and attaches it. This is the behaviour covered in [chapter 12](12-refs-and-commit-order.md).

## Under the hood: where React does this

> **This section describes private implementation details**, read in the source at the [`v19.3.1` tag](https://github.com/facebook/react/tree/v19.3.1). Names and structure can change in any release.

**Strict modes on the fiber.** The `StrictMode` component sets mode flags on its fibers, `StrictLegacyMode` and `StrictEffectsMode`, defined in [`ReactTypeOfMode.js`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactTypeOfMode.js). Child fibers inherit them ([chapter 3](03-fiber-and-work-loop.md)).

**Double render and initializers.** In [`ReactFiberHooks.js`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberHooks.js), `renderWithHooks` checks the fiber's `StrictLegacyMode` flag in a `__DEV__` block, sets a module flag so that hook initializers and memo callbacks are called twice, and calls the component a second time. These branches are removed from production builds.

**Effect remount.** In [`ReactFiberWorkLoop.js`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberWorkLoop.js), after a mount commit `commitDoubleInvokeEffectsInDEV` walks the fibers with `StrictEffectsMode` and calls `doubleInvokeEffectsOnFiber`, which disappears the layout and passive effects and then reappears them, running cleanup and setup again ([chapter 6](06-effects-lifecycle.md)).

## Run it

Example: [`examples/16-strict-mode`](https://github.com/invincible2511/react-internals-visual-guide/tree/main/examples/16-strict-mode)

```bash
cd examples
npm install
npm run dev -w 16-strict-mode
```

The dev server serves the development build, and the log under the page shows the order above. Press Increment to see two renders for one update, and Clear log to start over. For the comparison, build and preview the production bundle:

```bash
npm run build -w 16-strict-mode
npm run preview -w 16-strict-mode
```

The same page, still wrapped in `<StrictMode>`, logs each line once and runs no simulated unmount. The behaviour described here was checked in both builds with a headless browser.

## Common misconceptions

- **"My effect runs twice in production."** It does not. The extra cycle exists only in development. If production runs it twice, something else is remounting the component.
- **"StrictMode fixes impure code."** It only makes it fail louder. You still have to fix the component.
- **"The double render means the DOM is updated twice."** One of the two render results is discarded. Only one commit happens.
- **"Remember to remove StrictMode before shipping."** There is no need to. It does nothing in production.
- **"The simulated remount resets state."** State is kept. Only effects and ref callbacks are cleaned up and set up again.

## Check yourself

<details markdown="1">
<summary>1. A component pushes an item to a module-level array during render. What do you see in development?</summary>

Two items per render, because React calls the component twice. The render is not pure.
</details>

<details markdown="1">
<summary>2. An effect opens a connection and has no cleanup. What does StrictMode show?</summary>

Two connections after mount, because setup runs, cleanup does nothing, and setup runs again.
</details>

<details markdown="1">
<summary>3. Does the simulated remount reset `useState` values?</summary>

No. Only effects and ref callbacks are cleaned up and set up again.
</details>

<details markdown="1">
<summary>4. Does any of this run in a production build?</summary>

No. All of it is development only.
</details>

<details markdown="1">
<summary>5. Is `commitDoubleInvokeEffectsInDEV` a public API?</summary>

No. It is an implementation detail of the reconciler. The behaviour on react.dev is the documented part.
</details>

## References

- react.dev: [`StrictMode`](https://react.dev/reference/react/StrictMode), [Keeping components pure](https://react.dev/learn/keeping-components-pure), [Synchronizing with effects](https://react.dev/learn/synchronizing-with-effects)
- React source at v19.3.1: [`ReactTypeOfMode.js`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactTypeOfMode.js), [`ReactFiberHooks.js`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberHooks.js), [`ReactFiberWorkLoop.js`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberWorkLoop.js)

Next: [chapter 17](17-portals.md) covers portals, which render children into another DOM node while events and context keep following the React tree.
