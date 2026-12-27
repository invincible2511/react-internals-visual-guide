# How React works under the hood: a visual guide to React internals

How React rendering, reconciliation, keys, Fiber, hooks, effects, memoization, Suspense, transitions, context, the event system and external stores actually work, explained with diagrams and small runnable examples. Written for React 19 (checked against React 19.3), with every claim tied to react.dev or, for internals, to the React source.

Read it as a website: **https://invincible2511.github.io/react-internals-visual-guide/**

## Who this is for

Developers who already build things with React and want an accurate mental model of what happens between `setState` and pixels on the screen: why a component re-rendered, why state ended up on the wrong list item, why an effect ran twice, why `memo` did nothing. It is not a tutorial for beginners and not a list of interview questions.

## Chapters

New here? Start with [How to read this guide](docs/how-to-read.md).

| # | Chapter | In one line |
|---|---|---|
| 1 | [How React rendering works: elements, render and commit](docs/chapters/01-render-and-commit.md) | Rendering calculates the UI; committing changes the DOM, often not at all. |
| 2 | [How React reconciliation works: diffing, keys and state](docs/chapters/02-reconciliation-and-keys.md) | Type and key at a position decide whether state and DOM nodes are kept or reset. |
| 3 | [React Fiber explained: the fiber tree and the work loop](docs/chapters/03-fiber-and-work-loop.md) | The linked tree, current vs work-in-progress, and the begin/complete loop. Internals, clearly labelled. |
| 4 | [How React state updates work: batching and the update queue](docs/chapters/04-state-updates-and-batching.md) | Why state is a snapshot, how updater functions queue, and what automatic batching covers. |
| 5 | [How React hooks work: why the rules of hooks exist](docs/chapters/05-hooks-as-a-list.md) | Hooks are matched by call order on a per-component list. |
| 6 | [useEffect vs useLayoutEffect: effect timing, cleanup and Strict Mode](docs/chapters/06-effects-lifecycle.md) | When each effect runs relative to paint, how cleanup works, and what Strict Mode adds. |
| 7 | [React memo, useMemo and useCallback: when memoization helps](docs/chapters/07-memoization.md) | What `memo` compares, why inline objects defeat it, context, and React Compiler. |
| 8 | [React Suspense and transitions explained: concurrent rendering](docs/chapters/08-suspense-and-transitions.md) | Fallbacks, keeping old content during a transition, and interruptible rendering. |
| 9 | [How React context works: providers, readers and re-renders](docs/chapters/09-context-propagation.md) | The nearest provider, why every reader re-renders on a new value, and how React finds readers past `memo`. |
| 10 | [How React handles events: root listeners, synthetic events and priorities](docs/chapters/10-event-system.md) | One listener per event at the root, propagation through the React tree, and why a click's update renders sooner than a pointer move's. |
| 11 | [useSyncExternalStore and tearing: external stores in concurrent React](docs/chapters/11-external-stores-and-tearing.md) | Why a store read during a transition can tear the screen, and how React checks snapshots and re-renders synchronously to prevent it. |
| 12 | [Refs and the commit phase order: when refs attach and detach](docs/chapters/12-refs-and-commit-order.md) | When refs attach and detach relative to layout and passive effects, ref cleanup functions, and ref as a prop in React 19. |
| 13 | [Error boundaries: how errors propagate in React 19](docs/chapters/13-error-boundaries.md) | What boundaries catch and do not catch, render vs event handler vs effect errors, retries, and the three root error options. |
| 14 | [Actions in React 19: async transitions, forms and optimistic updates](docs/chapters/14-actions.md) | Async transitions, the form action prop, useActionState, useFormStatus, useOptimistic, pending state and action ordering. |
| 15 | [Hydration in React 19: hydrateRoot, mismatches and selective hydration](docs/chapters/15-hydration.md) | renderToString output, hydrateRoot, hydration mismatches, onRecoverableError, suppressHydrationWarning and Suspense. |
| 16 | [StrictMode in React 19: double render, effect remount and ref callbacks](docs/chapters/16-strict-mode.md) | What StrictMode runs twice in development, why, and that production builds do none of it. |
| 17 | [Portals in React 19: createPortal, event bubbling, context and the Fiber tree](docs/chapters/17-portals.md) | Rendering into another DOM node while events and context follow the React tree, focus and stacking, and the HostPortal fiber. |
| 18 | [Measuring render performance in React 19: the Profiler API, actualDuration and baseDuration](docs/chapters/18-profiler.md) | What onRender reports, how memoization separates actual from base duration, why profiling is off in default production builds, and how DevTools uses the same timings. |
| 19 | [Activity in React 19.2: hidden subtrees that keep state, clean up effects and render at low priority](docs/chapters/19-activity.md) | How mode visible and hidden differ from conditional rendering and CSS hiding, using one panel built all three ways. |
| 20 | [useEffectEvent in React 19.2: reading the latest props and state in an Effect without restarting it](docs/chapters/20-use-effect-event.md) | Stale closures and over-reconnecting Effects, how an Effect Event sees the latest values, its rules, and how it differs from useCallback and refs. |

Each chapter has a short explanation, Mermaid diagrams (rendered by GitHub and by the site), a runnable example, common misconceptions, self-check questions and references.

Not covered yet: React Server Components and the React DOM server renderers. The react.dev docs are the best place for those today.

## Running the examples

The examples are small Vite + React 19 apps in [`examples/`](examples/), one per chapter, sharing a single npm workspace. You need Node.js 20.19 or newer.

```bash
cd examples
npm install
npm run dev -w 01-render-and-commit   # or any other example folder name
npm run build                         # builds every example
```

Most examples log to the browser console, so open the developer tools. Run them with `npm run dev`: several demonstrate development-only behaviour, such as Strict Mode, or read component names that production builds minify.

Chapters 3 and 5 include small inspectors that read React's private fiber fields. They exist only to make the internals visible, are tested against `react-dom` 19.3, and should never be copied into an application.

## Building the site locally

The site is built with [Astro Starlight](https://starlight.astro.build/) from the `docs/` directory, which is also what GitHub shows, so there is one copy of every chapter. It needs Node.js 22.23 or later.

```bash
cd website
npm ci
npx playwright install chromium   # draws the diagrams at build time
npm run dev                       # http://localhost:4321/react-internals-visual-guide/
npm run build                     # what CI runs; also checks every link
```

## Accuracy

The aim is to be correct, not exhaustive. Anything about public behaviour links to react.dev or the React blog. Anything about internals (fibers, lanes, the hook list) is marked as an implementation detail and names the React version it was checked against. If you find a statement that is wrong, outdated or not backed by a source, please open an issue; corrections are the most valuable contribution.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

- Text and diagrams: [CC BY 4.0](LICENSE-DOCS)
- Code in `examples/` and code snippets: [MIT](LICENSE-CODE)
- React logo on the website: shown only to name the topic, belongs to its owners and is not covered by the licenses above

React is a trademark of Meta Platforms, Inc. This project is independent and not affiliated with the React team.
