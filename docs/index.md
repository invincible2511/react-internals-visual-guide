---
title: How React works under the hood - a visual guide to React internals
description: How React works under the hood - rendering, reconciliation, keys, Fiber, hooks, effects, memoization, Suspense, context and events, explained with diagrams and examples.
---

# How React works under the hood

A visual guide to React internals for developers who already use React and want an accurate mental model of what happens between `setState` and the pixels on screen. Written for React 19 (checked against 19.3). Every claim about public behaviour links to react.dev; every claim about internals is labelled as such.

New here? Start with [How to read this guide](how-to-read.md).

## Chapters

1. [How React rendering works: elements, render and commit](chapters/01-render-and-commit.md): rendering calculates the UI; committing changes the DOM, often not at all.
2. [How React reconciliation works: diffing, keys and state](chapters/02-reconciliation-and-keys.md): type and key at a position decide whether state is kept or reset.
3. [React Fiber explained: the fiber tree and the work loop](chapters/03-fiber-and-work-loop.md): the linked tree, current vs work-in-progress, and the begin/complete loop.
4. [How React state updates work: batching and the update queue](chapters/04-state-updates-and-batching.md): state as a snapshot, updater functions, automatic batching.
5. [How React hooks work: why the rules of hooks exist](chapters/05-hooks-as-a-list.md): hooks are matched by call order on a per-component list.
6. [useEffect vs useLayoutEffect: effect timing, cleanup and Strict Mode](chapters/06-effects-lifecycle.md): when effects run relative to paint, and what Strict Mode adds.
7. [React memo, useMemo and useCallback: when memoization helps](chapters/07-memoization.md): what `memo` compares, context, and React Compiler.
8. [React Suspense and transitions explained: concurrent rendering](chapters/08-suspense-and-transitions.md): fallbacks, transitions and interruptible rendering.
9. [How React context works: providers, readers and re-renders](chapters/09-context-propagation.md): the nearest provider, which readers re-render, and how React finds them.
10. [How React handles events: root listeners, synthetic events and priorities](chapters/10-event-system.md): listeners at the root, propagation through the React tree, and event priorities.
11. [useSyncExternalStore and tearing: external stores in concurrent React](chapters/11-external-stores-and-tearing.md): why a store read during a transition can tear, and how React prevents it.
12. [Refs and the commit phase order: when refs attach and detach](chapters/12-refs-and-commit-order.md): when refs attach and detach relative to layout and passive effects, and what React 19 changes.
13. [Error boundaries: how errors propagate in React 19](chapters/13-error-boundaries.md): what boundaries catch and do not catch, how React retries and unmounts, and the root error options.
14. [Actions in React 19: async transitions, forms and optimistic updates](chapters/14-actions.md): useActionState, useFormStatus, useOptimistic, and how pending state and ordering work.
15. [Hydration in React 19: hydrateRoot, mismatches and selective hydration](chapters/15-hydration.md): what hydration reuses, how mismatches are reported and recovered, and selective hydration.
16. [StrictMode in React 19: double render, effect remount and ref callbacks](chapters/16-strict-mode.md): what StrictMode adds in development, why, and that production skips it.
17. [Portals in React 19: createPortal, event bubbling, context and the Fiber tree](chapters/17-portals.md): rendering into another DOM node while events and context follow the React tree.
18. [Measuring render performance in React 19: the Profiler API](chapters/18-profiler.md): what onRender reports, actual against base duration, and the profiling build.
19. [Activity in React 19.2: hiding UI without losing state](chapters/19-activity.md): visible and hidden modes, effect cleanup, and how it differs from conditional rendering and CSS hiding.
20. [useEffectEvent in React 19.2: latest values without restarting an Effect](chapters/20-use-effect-event.md): stale closures, over-reconnecting Effects, the rules for Effect Events, and how they differ from useCallback and refs.

## How each chapter works

Each chapter has a short explanation, diagrams, a small runnable example, common misconceptions, a few self-check questions with hidden answers, and references to official sources.

## Running the examples

The examples live in the [`examples/` folder on GitHub](https://github.com/invincible2511/react-internals-visual-guide/tree/main/examples). They are Vite + React 19 apps that share one npm workspace:

```bash
git clone https://github.com/invincible2511/react-internals-visual-guide.git
cd react-internals-visual-guide/examples
npm install
npm run dev -w 01-render-and-commit
```

Open the browser console: most examples log what React is doing.

## License

Text and diagrams are [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); code is MIT. This project is independent and not affiliated with the React team.
