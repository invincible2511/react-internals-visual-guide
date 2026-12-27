---
title: Measuring render performance in React 19 - the Profiler API, actualDuration and baseDuration
description: How the Profiler component reports render timings through onRender, what phase, actualDuration, baseDuration, startTime and commitTime mean, how memoization separates actual from base duration, why profiling is off in the default production build, and how React DevTools uses the same timings.
---

# The Profiler: measure what a render costs

> [!TIP]
> **In one minute**
>
> - The `<Profiler>` component calls your `onRender` function after each commit that updated its part of the tree, with timing numbers.
> - `actualDuration` is the time spent rendering for this commit. `baseDuration` estimates the cost of rendering the whole subtree with no memoization.
> - A big gap between the two is the work memoization saved. Compare numbers taken on the same machine, never across machines.
> - The default production build reports nothing, so use the profiling build when you want to measure real production costs.

React can tell you how long a part of your tree took to render. The `<Profiler>` component wraps a subtree and calls a function after each commit that updated it, with a handful of timings. The React DevTools profiler shows the same kind of numbers. This chapter covers what each argument means, how memoization shows up in them, and why none of it runs in a default production build.

## What you can rely on

react.dev documents these points:

- **[`<Profiler id onRender>`](https://react.dev/reference/react/Profiler)** wraps a subtree. `onRender` is called each time a component inside it commits an update.
- **Arguments.** `onRender(id, phase, actualDuration, baseDuration, startTime, commitTime)`:
    - `id` is the prop of the Profiler that fired.
    - `phase` is `"mount"`, `"update"` or `"nested-update"`. The last one means the update was scheduled from a layout effect or a similar commit-time callback.
    - `actualDuration` is the time spent rendering the Profiler and its descendants for this commit.
    - `baseDuration` is the estimated time to render the whole subtree again with no memoization at all.
    - `startTime` and `commitTime` are timestamps for when React began rendering this update and when it committed it.
- **Memoization lowers `actualDuration`.** Components skipped with [`memo`](https://react.dev/reference/react/memo) add nothing to it. `baseDuration` does not drop, so a gap between the two is the work memoization saved.
- **Profiling is disabled in production by default.** Profiling adds overhead, so the default production build [does not report](https://react.dev/reference/react/Profiler#caveats). You need the profiling build to measure a production bundle.
- **DevTools.** The [React Developer Tools](https://react.dev/learn/react-developer-tools) profiler records per-commit timings without wrapping anything in code.

```jsx
import { Profiler } from 'react';

function onRender(id, phase, actualDuration, baseDuration, startTime, commitTime) {
  console.log(id, phase, actualDuration, baseDuration);
}

<Profiler id="panel" onRender={onRender}>
  <Panel />
</Profiler>
```

> [!NOTE]
> All durations are in milliseconds and depend on the machine, the browser and what else is running. Compare numbers taken on the same machine, and read the relationships (smaller, larger, roughly equal) rather than the values.

## Actual against base

Take a parent that re-renders on a state change. One child depends on the changed value. A second child is wrapped in `memo` and its props did not change.

```mermaid
flowchart TD
    P["Profiler id=tree"] --> A["Panel (state changed)"]
    A --> B["Plain child (re-renders)"]
    A --> C["Memoized child (skipped)"]
    B --> D["actualDuration counts Panel + Plain"]
    C --> E["baseDuration also counts Memoized from its last render"]
    D --> F["actualDuration is less than baseDuration"]
    E --> F
```

On mount everything renders, so the two are close. On an update, `actualDuration` covers the components that rendered. `baseDuration` is built from each component's most recent render time, including the ones skipped this time. That is why it answers "what would this subtree cost without memoization".

The Profiler only fires for commits that touched its subtree. A second Profiler around an unrelated component stays quiet while the first one updates.

```mermaid
flowchart TD
    A["Commit finishes"] --> B{"Did the Profiler's subtree update?"}
    B -->|"yes"| C{"Profiling enabled in this build?"}
    B -->|"no"| D["No call"]
    C -->|"yes"| E["onRender(id, phase, actual, base, start, commit)"]
    C -->|"no (default production)"| F["No call, children render as usual"]
```

## What the example shows

The example has a `tree` Profiler around a panel with a plain child and a memoized child, each doing about 10 ms of busy work, and an `idle` Profiler around a separate component. Every `onRender` call is appended to a log. It was checked in a headless browser against the development server, a default production build and a profiling build. The numbers below are from one machine and will differ on yours.

- **Mount.** `tree` reports `phase: "mount"` with `actualDuration` close to `baseDuration`, since both children rendered. `idle` reports a mount too.
- **Update.** Clicking the state button reports `phase: "update"` with `actualDuration` around 10 ms and `baseDuration` around 21 ms in the profiling build. Only the plain child ran, but the base includes the memoized one. The `idle` Profiler is not called.
- **Nested update.** The layout-effect button produces an `update` for the click, then a `nested-update` for the state set inside the layout effect.
- **Timestamps.** In every call, `startTime` is not later than `commitTime`.
- **Development build.** Timings are higher and noisier because development mode does extra checking. Use it for relationships, not absolute numbers.
- **Default production build.** `onRender` is never called. The log stays empty and the page works.
- **Profiling build.** `onRender` is called as in development, with timings close to the production cost.

## Profiling in production

The default `react-dom` production bundle leaves out the profiling support. React ships a separate `react-dom/profiling` entry for this. The example aliases `react-dom/client` to it when built with `--mode profiling`:

```js
resolve: {
  alias: mode === 'profiling' ? { 'react-dom/client': 'react-dom/profiling' } : {},
},
```

Use a profiling build to find real production costs, and ship the normal build. React DevTools also needs a profiling build to record a production page.

## Under the hood: where the timings come from

> **This section describes private implementation details**, read in the source at the [`v19.3.1` tag](https://github.com/facebook/react/tree/v19.3.1). Names and structure can change in any release.

**One flag gates the work.** The reconciler checks `enableProfilerTimer` from [`ReactFeatureFlags.js`](https://github.com/facebook/react/blob/v19.3.1/packages/shared/ReactFeatureFlags.js), which is on for development and profiling builds. When it is off, the code that records durations is skipped and the Profiler never reports.

**Timers on the fiber.** [`ReactProfilerTimer.js`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactProfilerTimer.js) times each component's work. The elapsed time is added to the fiber's `actualDuration` during the render phase. A component that bails out ([chapter 7](07-memoization.md)) does no work, so it adds nothing, but its stored duration from the previous render still feeds `treeBaseDuration`, the source of `baseDuration`.

**Calling `onRender`.** A Profiler fiber is flagged during render when timings are on. In [`ReactFiberCommitWork.js`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberCommitWork.js), the commit calls into a profiler helper that picks `"mount"`, `"update"` or `"nested-update"` and invokes your callback with the fiber's durations, the render start time and the commit time. This is why the call happens in the commit phase ([chapter 1](01-render-and-commit.md)), and why a Profiler outside the updated subtree is not called.

**DevTools.** The DevTools profiler reads the same fiber timings after each commit through the renderer hook, so it and `onRender` rest on one measurement.

## Run it

Example: [`examples/18-profiler`](https://github.com/invincible2511/react-internals-visual-guide/tree/main/examples/18-profiler)

```bash
cd examples
npm install
npm run dev -w 18-profiler
```

Click Update parent state and read the log. Then compare builds:

```bash
npm run build -w 18-profiler
npm run build:profiling -w 18-profiler
```

Serve each with `npx vite preview` (default build) and `npx vite preview --outDir dist-profiling` (profiling build) inside `examples/18-profiler`. The default build's log stays empty.

## Common misconceptions

- **"actualDuration is the time the user waited."** It is render time only, not layout, paint or effects.
- **"baseDuration is the time of the last render."** It is the estimate for rendering everything without memoization, from each component's last render.
- **"I can leave Profiler in and it costs nothing."** It adds overhead where enabled, and in the default production build it reports nothing.
- **"onRender fires on every render."** It fires on commits that updated its subtree.
- **"Timings are comparable across machines."** They are not. Compare on one machine.

## Check yourself

<details markdown="1">
<summary>1. After a parent state change, why can actualDuration be much smaller than baseDuration?</summary>

Memoized children were skipped, so they did not add to `actualDuration`, but their last render time still counts toward `baseDuration`.
</details>

<details markdown="1">
<summary>2. Your Profiler logs nothing in production. What is the likely cause?</summary>

The default production build disables profiling. Use the profiling build.
</details>

<details markdown="1">
<summary>3. What does phase "nested-update" mean?</summary>

The update was scheduled during the commit, for example by `setState` in a layout effect.
</details>

<details markdown="1">
<summary>4. A Profiler wraps component A. Component B, outside it, re-renders. Is onRender called?</summary>

No. It fires only when something inside its subtree commits an update.
</details>

<details markdown="1">
<summary>5. Is the fiber's treeBaseDuration field a public API?</summary>

No. It is an implementation detail. `baseDuration` as passed to `onRender` is the documented part.
</details>

Next: [chapter 19](19-activity.md) covers `<Activity>`, which hides UI while keeping its state.

## References

- react.dev: [`<Profiler>`](https://react.dev/reference/react/Profiler), [`memo`](https://react.dev/reference/react/memo), [React Developer Tools](https://react.dev/learn/react-developer-tools)
- React source at v19.3.1: [`ReactFeatureFlags.js`](https://github.com/facebook/react/blob/v19.3.1/packages/shared/ReactFeatureFlags.js), [`ReactProfilerTimer.js`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactProfilerTimer.js), [`ReactFiberCommitWork.js`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberCommitWork.js)
