---
title: Error boundaries and error propagation - what React catches and what it reports
description: Which errors an error boundary catches in React 19, how render, effect and event handler errors differ, how React retries and unmounts a subtree, and what onCaughtError, onUncaughtError and onRecoverableError receive.
---

# Error boundaries: how errors propagate in React 19

> [!TIP]
> **In one minute**
>
> - An error boundary is a class component that shows a fallback when something below it throws while rendering or in an effect.
> - It does not catch errors in event handlers, `setTimeout`, promises or server rendering. Those show up as ordinary errors on `window`.
> - When a boundary catches an error, React unmounts everything inside it, siblings included, and their state is lost.
> - So wrap boundaries tightly around the parts that may fail, and report errors with the root options such as `onCaughtError`.

A component that throws should not take down the whole page, and React gives you one tool for that: the error boundary. It does not catch everything, though. Which errors reach a boundary depends on where in the lifecycle they are thrown, and in React 19 you can observe all of them from the root. This chapter covers what boundaries catch, what they leave alone, what React does to the tree when one fires, and the three root options that report errors.

## What you can rely on

react.dev documents these points:

- **A boundary is a class component** that defines [`static getDerivedStateFromError`](https://react.dev/reference/react/Component#static-getderivedstatefromerror) (to render a fallback) and optionally [`componentDidCatch`](https://react.dev/reference/react/Component#componentdidcatch) (to log). There is no hook version.
- **Boundaries catch errors thrown while rendering** their descendants, including in lifecycle methods and constructors. The [`Component` reference](https://react.dev/reference/react/Component#catching-rendering-errors-with-an-error-boundary) describes this.
- **Boundaries do not catch** errors in event handlers, in asynchronous code such as `setTimeout` or promises, in server-side rendering, or in the boundary itself. An event handler error does not affect rendering, so React has nothing to recover.
- **Errors in effects reach the nearest boundary**, like render errors, whether they come from the effect body or its cleanup.
- **The nearest boundary above the thrower wins.** If none exists, the error is uncaught and React unmounts the whole root.
- **React 19 changed reporting.** The [React 19 upgrade guide](https://react.dev/blog/2024/04/25/react-19-upgrade-guide#errors-in-render-are-not-re-thrown) says errors are no longer re-thrown. Caught errors go to `onCaughtError`, uncaught ones to `onUncaughtError`, and errors React recovers from by itself to `onRecoverableError`. All three are [`createRoot` options](https://react.dev/reference/react-dom/client/createRoot#parameters) and also exist on `hydrateRoot`. Without them, uncaught errors go to `window.reportError` and caught ones to `console.error`.

```jsx
createRoot(container, {
  onCaughtError(error, info) {
    // a boundary handled this; info.componentStack is available
  },
  onUncaughtError(error, info) {
    // no boundary: the root was unmounted
  },
  onRecoverableError(error, info) {
    // React retried and succeeded; error.cause holds the original
  },
}).render(<App />);
```

## Where errors go

```mermaid
flowchart TD
    T["Something throws"] --> W{"Where?"}
    W -->|"Event handler,<br/>setTimeout, promise"| G["Not React's concern:<br/>window error event"]
    W -->|"Render, or effect<br/>body or cleanup"| B{"Boundary above<br/>the thrower?"}
    B -->|"Yes"| C["Subtree unmounted,<br/>fallback rendered,<br/>onCaughtError"]
    B -->|"No"| U["Whole root unmounted,<br/>onUncaughtError"]
```

## Render errors, retries and unmounting

When a component throws during render, React stops that attempt and looks for the nearest boundary above it. Before it gives up, it may try again:

1. If the render was concurrent (a transition or other non-urgent update), React first re-renders the whole root once, synchronously. If that succeeds, the user sees the correct UI and `onRecoverableError` is called with a generic message and the original error as `error.cause`.
2. If the retry also throws, or the render was already synchronous, the error is handled. The boundary's `getDerivedStateFromError` result becomes its state, the boundary re-renders with its fallback, and the failed children are unmounted. Their effect cleanups run and their state is gone.
3. `componentDidCatch` runs in the commit, and `onCaughtError` is called.

The boundary keeps the error in its own state, so the fallback stays until you clear it. Setting that state back to `null` re-renders the children from scratch, and a changed `key` on the boundary does the same.

An uncaught render error takes the same path with the root as the target. React unmounts everything under the root and calls `onUncaughtError`. The container is left empty.

## Event handler and async errors

React calls your handler directly, so there is no render to abandon. The error is not routed to any boundary. In the browser it surfaces as an ordinary uncaught error on `window`, the same as a throw inside `setTimeout`, and nothing is unmounted. If you want a fallback UI for these, catch the error yourself, put it in state, and throw it during render:

```jsx
const [error, setError] = useState(null);
if (error) throw error;
// in a handler: try { await save(); } catch (e) { setError(e); }
```

## Under the hood: where React does this

> **This section describes private implementation details**, checked against `react-dom` 19.3.1 by reading the source at the [`v19.3.1` tag](https://github.com/facebook/react/tree/v19.3.1). Names and structure can change in any release. The work loop is introduced in [chapter 3](03-fiber-and-work-loop.md).

**Throwing.** [`throwException`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberThrow.js#L364) is called when a render throws. It walks up the fiber's return path looking for a class component with `getDerivedStateFromError` or `componentDidCatch`, or the root. It queues an update there: [`createClassErrorUpdate`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberThrow.js#L114) for a boundary and [`createRootErrorUpdate`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberThrow.js#L93) for the root. The normal render and commit machinery then handles it like any other state update, which is why the fallback is just a re-render of the boundary.

**Retry.** [`recoverFromConcurrentError`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberWorkLoop.js#L1327) re-renders the root with [`renderRootSync`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberWorkLoop.js#L2623) after a concurrent render errored. Errors from the first attempt are reported through `root.onRecoverableError` at commit time ([L4269](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberWorkLoop.js#L4269)). The generic message seen in production builds is React error 520.

**Commit-phase errors.** Effects run after render, so a thrown error cannot use the render path. [`captureCommitPhaseError`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberWorkLoop.js#L4913) walks up to the nearest boundary and schedules the same kind of update, or a root update if there is none.

**Reporting.** [`logCaughtError`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberErrorLogger.js#L163) and [`logUncaughtError`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberErrorLogger.js#L130) call the `onCaughtError` and `onUncaughtError` options, or the defaults when you pass none.

## Run it

Example: [`examples/13-error-boundaries`](https://github.com/invincible2511/react-internals-visual-guide/tree/main/examples/13-error-boundaries)

```bash
cd examples
npm install
npm run dev -w 13-error-boundaries
```

Five buttons, each in its own section, with the three root callbacks and `componentDidCatch` logging to the page and the console. A render error inside a boundary unmounts its sibling (the log shows `sibling unmounted`), shows the fallback, and calls `onCaughtError` with a component stack. An effect that throws does the same. A throw in a click handler or in `setTimeout` produces only a `window` error event and no fallback. A component that throws on its first render only, shown inside a transition, shows no fallback and calls `onRecoverableError` with the original error as `cause`. The last button throws with no boundary: `onUncaughtError` fires and the page content disappears, so use it last. In development React may render twice and print extra errors. The behaviour described here was checked in a production build.

## Common misconceptions

- **"Error boundaries catch every error."** Not event handlers, async code, server rendering, or errors in the boundary itself.
- **"A try/catch around JSX catches render errors."** Rendering happens later, inside React, so the `try` has already exited. Use a boundary.
- **"A boundary only hides the broken component."** React unmounts everything the boundary rendered, so siblings lose their state too. Place boundaries as tightly as you want that blast radius.
- **"onRecoverableError means something is broken."** It means React retried and succeeded. It is worth logging, but the user saw a correct UI.
- **"React 19 still re-throws render errors."** It does not. Use the root options to report them.

## Check yourself

<details markdown="1">
<summary>1. An error is thrown in a click handler inside a boundary. What does the user see?</summary>

Nothing changes in the UI. The error is reported as an uncaught error on `window`, the boundary is not involved, and no component is unmounted.
</details>

<details markdown="1">
<summary>2. A child throws while rendering and no boundary exists above it. What happens?</summary>

React unmounts the whole root and calls `onUncaughtError`. The container is left empty.
</details>

<details markdown="1">
<summary>3. When is <code>onRecoverableError</code> called for a render error?</summary>

When a concurrent render threw and React's synchronous re-render of the root succeeded. The original error is available as `error.cause`.
</details>

<details markdown="1">
<summary>4. How do you clear a boundary's fallback?</summary>

Reset the boundary's error state, or change its `key`. Either re-renders the children from scratch.
</details>

<details markdown="1">
<summary>5. Which function in the reconciler finds the boundary for a render error? Is it public API?</summary>

`throwException` in `ReactFiberThrow.js`. It is an implementation detail and may change.
</details>

## References

- react.dev: [`Component`, catching rendering errors](https://react.dev/reference/react/Component#catching-rendering-errors-with-an-error-boundary), [`createRoot` options](https://react.dev/reference/react-dom/client/createRoot#parameters)
- React blog: [React 19 upgrade guide, error handling changes](https://react.dev/blog/2024/04/25/react-19-upgrade-guide#errors-in-render-are-not-re-thrown)
- React source at v19.3.1: [`ReactFiberThrow.js`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberThrow.js), [`ReactFiberErrorLogger.js`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberErrorLogger.js), [`ReactFiberWorkLoop.js`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberWorkLoop.js)

Next: [chapter 14](14-actions.md) covers Actions, the async transitions behind forms, useActionState and useOptimistic.
