# Examples

One small Vite + React 19 app per chapter. They share one npm workspace, so a single install covers all of them. Node.js 20.19 or newer is required.

```bash
npm install
npm run dev -w 01-render-and-commit
npm run build   # builds every example
```

| Folder | Chapter | What it shows |
|---|---|---|
| `01-render-and-commit` | [1](../docs/chapters/01-render-and-commit.md) | Renders vs actual DOM mutations, counted with a `MutationObserver` |
| `02-reconciliation-and-keys` | [2](../docs/chapters/02-reconciliation-and-keys.md) | Index keys vs id keys, type changes resetting state, a key used as a reset |
| `03-fiber-and-work-loop` | [3](../docs/chapters/03-fiber-and-work-loop.md) | A live fiber tree, its alternate, and the begin/complete visit order |
| `04-state-updates-and-batching` | [4](../docs/chapters/04-state-updates-and-batching.md) | Values vs updater functions, automatic batching, `flushSync` |
| `05-hooks-as-a-list` | [5](../docs/chapters/05-hooks-as-a-list.md) | A toy hook list, the real one on a fiber, and React's errors for conditional hooks |
| `06-effects-lifecycle` | [6](../docs/chapters/06-effects-lifecycle.md) | Effect and cleanup order, with and without Strict Mode |
| `07-memoization` | [7](../docs/chapters/07-memoization.md) | When `memo`, `useMemo` and `useCallback` skip work and when they cannot |
| `08-suspense-and-transitions` | [8](../docs/chapters/08-suspense-and-transitions.md) | Suspense with and without `startTransition`, and `useDeferredValue` |
| `09-context-propagation` | [9](../docs/chapters/09-context-propagation.md) | Which components re-render on a context change, inline vs memoized values, one context vs two |
| `10-event-system` | [10](../docs/chapters/10-event-system.md) | Native vs React handler order, `stopPropagation`, portal events, and when click and pointer-move updates are committed |
| `11-external-stores-and-tearing` | [11](../docs/chapters/11-external-stores-and-tearing.md) | A torn screen from reading a store during a transition, the synchronous retry with `useSyncExternalStore`, and store updates inside `startTransition` |
| `12-refs-and-commit-order` | [12](../docs/chapters/12-refs-and-commit-order.md) | Ref attach and cleanup order against layout and passive effects, a stable vs inline ref callback, and `ref` as a prop |
| `13-error-boundaries` | [13](../docs/chapters/13-error-boundaries.md) | Render, effect, event handler and async errors against a boundary, a retry that succeeds, an uncaught error, and the three root error callbacks |
| `14-actions` | [14](../docs/chapters/14-actions.md) | Actions running one at a time with `prev` state, a form with `useFormStatus` and field reset, an optimistic list that reverts, and an async transition's pending state |
| `15-hydration` | [15](../docs/chapters/15-hydration.md) | A matching hydration, a mismatch with and without a Suspense boundary, `suppressHydrationWarning`, and a lazy boundary hydrating after the rest of the page |
| `16-strict-mode` | [16](../docs/chapters/16-strict-mode.md) | The development build double render, double initializers and simulated unmount and remount of effects and ref callbacks, against the production build where none of it runs |
| `17-portals` | [17](../docs/chapters/17-portals.md) | A portal into a node outside the root: DOM position, click bubbling to React parents, context, tab order, clipping, and the HostPortal fiber path |
| `18-profiler` | [18](../docs/chapters/18-profiler.md) | `<Profiler>` onRender calls for mount, update and nested update, actual against base duration with a memoized child, and the default production build against the profiling build |
| `19-activity` | [19](../docs/chapters/19-activity.md) | The same panel under `<Activity>`, conditional rendering and CSS hiding, with an effect log showing which keep state and which clean up effects |
| `20-use-effect-event` | [20](../docs/chapters/20-use-effect-event.md) | The same chat Effect written three ways: a stale closure, a reconnect on every theme change, and an Effect Event that reads the latest theme without reconnecting |

Use `npm run dev`. Several examples show development-only behaviour or print component names, which production builds minify.

Examples 03 and 05 read private React internals to make them visible. That code is a learning aid tested against react-dom 19.3 and must not be used in applications.
