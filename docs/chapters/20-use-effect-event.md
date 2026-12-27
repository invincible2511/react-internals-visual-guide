---
title: useEffectEvent in React 19.2 - stale closures, over-reconnecting effects, Effect Events and how they differ from useCallback and refs
description: Why an Effect that reads props or state either goes stale or reconnects too often, how useEffectEvent lets an Effect read the latest values without depending on them, the rules for using it, and how it differs from useCallback and refs.
---

# useEffectEvent: read the latest values without re-running the Effect

> [!TIP]
> **In one minute**
>
> - Some values in an Effect should restart it when they change, like a chat room. Others should only be read when something happens, like the theme.
> - Leave the theme out of the dependencies and it goes stale. Put it in and the chat reconnects every time the theme changes.
> - `useEffectEvent` wraps that second kind of logic. It always sees the latest props and state, and calling it never restarts the Effect.
> - So call it only from inside Effects, keep it out of dependency arrays, and do not pass it to other components or hooks.

An Effect often needs two kinds of values. Some should restart it when they change, such as the room a chat connection joins. Others should only be read when something happens, such as the theme used to style a notification. The dependency array cannot tell them apart. React 19.2 added `useEffectEvent` to split the second kind out of the Effect. This chapter covers the two problems it solves, how it behaves, and how it differs from `useCallback` and refs.

## What you can rely on

react.dev documents these points:

- **[`useEffectEvent`](https://react.dev/reference/react/useEffectEvent)** takes a function and returns an Effect Event. The function can read the latest props and state.
- **An Effect Event is not reactive.** It is not a dependency of the Effect that calls it, and calling it does not restart that Effect.
- **Always the latest values.** When it is called, it sees the props and state from the most recent render.
- **Call it only from Effects.** Call it inside `useEffect`, `useLayoutEffect` or `useInsertionEffect`, or inside another Effect Event. Do not call it during rendering.
- **Do not pass it down.** Do not pass an Effect Event to other components or hooks, and do not put it in a dependency array. Declare it next to the Effect that uses it.
- **Reactive values stay dependencies.** A value that should restart the Effect, such as `room`, still belongs in the dependency array. See [Removing Effect dependencies](https://react.dev/learn/removing-effect-dependencies).

```jsx
import { useEffect, useEffectEvent } from 'react';

function ChatRoom({ room, theme }) {
  const onMessage = useEffectEvent(() => {
    showNotification('New message', theme);
  });

  useEffect(() => {
    const connection = connect(room);
    connection.on('message', onMessage);
    return () => connection.disconnect();
  }, [room]);
}
```

> [!NOTE]
> `useEffectEvent` was added in React 19.2. This guide's examples use React 19.3.1. Older versions of eslint-plugin-react-hooks do not know about it, so use a current one.

## The two problems

An Effect that reads `theme` has two options, and both are wrong in this case.

```mermaid
flowchart TD
    A["Effect reads room and theme"] --> B["theme left out of dependencies"]
    A --> C["theme added to dependencies"]
    A --> D["theme read through an Effect Event"]
    B --> B1["Stale closure: handler keeps the theme from when the Effect last ran"]
    C --> C1["Over-reconnecting: changing theme disconnects and reconnects"]
    D --> D1["No reconnect, handler sees the current theme"]
```

**Stale closure.** Every render creates new functions. The handler inside the Effect closes over the `theme` of the render that created the Effect. If `theme` is not a dependency, the Effect does not re-run, and the old handler keeps the old value. React's lint rule reports this because it is almost always a bug.

**Over-reconnecting.** Adding `theme` to the dependencies makes the handler correct, but now every theme change runs the cleanup and then the Effect again. For a chat connection that means a disconnect and a new connection that the user did not ask for.

An Effect Event is the third option: the handler is current, and the connection only restarts when `room` changes.

## How it differs from useCallback and refs

| | Identity | Sees latest values | Dependency of the Effect | Where it can be called |
|---|---|---|---|---|
| `useCallback(fn, deps)` | stable until `deps` change | only as of its last `deps` change | must be listed | anywhere |
| ref holding the latest function | the ref object is stable | yes, if you update it | not needed | anywhere, including render, which is unsafe |
| `useEffectEvent(fn)` | changes every render, and must not be a dependency | yes | must not be listed | only from Effects and other Effect Events |

- **`useCallback`** keeps a function the same between renders, but only while its dependencies are unchanged. A `useCallback` function that reads `theme` has `theme` in its dependencies, and when it changes, the function changes, so an Effect that depends on it re-runs. It solves a different problem: avoiding needless re-renders of memoized children (see [chapter 7](07-memoization.md)).
- **A ref** can hold the latest function and be updated on each render, and many codebases did this by hand before. React cautions against reading or writing `ref.current` during rendering, and the pattern has nothing that stops it being called from the wrong place.
- **An Effect Event** packages that pattern: the latest function is the one called, and React restricts where it can be called.

## What happens on each render

```mermaid
flowchart TD
    A["Render: new function passed to useEffectEvent"] --> B["React remembers it for this render"]
    B --> C["Commit: the stored implementation is replaced"]
    C --> D["Effect keeps running, not restarted"]
    D --> E["Event fires: Effect calls the Effect Event"]
    E --> F["It runs the implementation from the latest commit"]
```

## What the example shows

The example runs three chat connections side by side. A room select and a theme select change props. A button delivers a message to every open connection, and each handler logs the theme it sees. The three panels differ only in how the Effect is written. It was checked in a headless browser against a production build.

- **Stale Effect, dependencies `[room]`.** Changing the theme to dark and receiving a message logs "message shown in light". The handler is stale, and the log shows no reconnect.
- **Plain Effect, dependencies `[room, theme]`.** The same change logs a disconnect and a new connect, then "message shown in dark". The handler is correct, but the connection restarted.
- **Effect Event, dependencies `[room]`.** The same change logs no reconnect, and the message shows "dark".
- **Changing the room.** All three panels disconnect and reconnect, as they should. A message afterwards shows "dark" in all three, because the stale panel's Effect re-ran and captured the current theme.

Calling an Effect Event during rendering throws "A function wrapped in useEffectEvent can't be called during rendering." That message was read in the `react-dom` development build source. It was not triggered in the browser.

## Under the hood: how the latest function is found

> **This section describes private implementation details**, read in the source at the [`v19.3.1` tag](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src). Names and structure can change in any release.

**A ref inside the hook.** In [`ReactFiberHooks.js`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberHooks.js), the mount path of `useEffectEvent` stores your function as `ref.impl` and returns a wrapper. The wrapper throws if it is called while React is rendering, and otherwise calls `ref.impl`. This is the by-hand ref pattern, with the guard built in.

**Updating on commit.** On each update, the hook records the new function as a pending payload on the component's update queue and flags the fiber. During the commit, React copies each pending function into its `ref.impl`. Calls made after that commit see the new function. This is why an Effect that has not re-run still reaches the latest values. The commit side is in [`ReactFiberCommitWork.js`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberCommitWork.js). Commit phases are covered in [chapter 1](01-render-and-commit.md) and the Effect schedule in [chapter 6](06-effects-lifecycle.md).

**A new wrapper each render.** The wrapper returned from an update is a new function each time. That is why an Effect Event must stay out of dependency arrays: listing it would restart the Effect on every render.

## Run it

Example: [`examples/20-use-effect-event`](https://github.com/invincible2511/react-internals-visual-guide/tree/main/examples/20-use-effect-event)

```bash
cd examples
npm install
npm run dev -w 20-use-effect-event
```

Switch the theme, press Receive a message, then switch the room and press it again, and read the three logs.

## Common misconceptions

- **"It is a stable useCallback."** Its identity changes every render, and it must not be a dependency.
- **"I can use it to silence the dependency lint rule."** Use it only for logic that is an event coming from the Effect, such as a message arriving. If a value should restart the Effect, keep it as a dependency.
- **"I can pass it to a child or a custom hook."** React documents that you should not. Declare it next to the Effect that calls it.
- **"It reads the value from when the Effect ran."** It reads the value from the latest committed render.

## Check yourself

<details markdown="1">
<summary>1. An Effect connects to a room and shows a toast in the current theme on each message. Which values go in the dependency array?</summary>

Only `room`. The theme is read inside an Effect Event, so changing it does not reconnect.
</details>

<details markdown="1">
<summary>2. Why does leaving `theme` out of the dependencies, without an Effect Event, give a wrong result?</summary>

The handler closes over `theme` from the render that created the Effect, and the Effect does not re-run, so the handler keeps the old value.
</details>

<details markdown="1">
<summary>3. Why is wrapping the handler in `useCallback` with `[theme]` not the same fix?</summary>

The function changes when `theme` changes, so an Effect that depends on it re-runs and reconnects.
</details>

<details markdown="1">
<summary>4. Can you call an Effect Event while rendering?</summary>

No. React documents it as Effects only, and the development build throws if you do.
</details>

<details markdown="1">
<summary>5. Is `ref.impl` a public API?</summary>

No. It is an implementation detail. The documented interface is the Effect Event returned by `useEffectEvent`.
</details>

## References

- react.dev: [`useEffectEvent`](https://react.dev/reference/react/useEffectEvent), [Separating events from Effects](https://react.dev/learn/separating-events-from-effects), [Removing Effect dependencies](https://react.dev/learn/removing-effect-dependencies), [`useEffect`](https://react.dev/reference/react/useEffect), [`useCallback`](https://react.dev/reference/react/useCallback)
- React source at v19.3.1: [`ReactFiberHooks.js`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberHooks.js), [`ReactFiberCommitWork.js`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberCommitWork.js)
