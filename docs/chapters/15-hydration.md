---
title: Hydration in React 19 - hydrateRoot, mismatches, onRecoverableError and selective hydration
description: How hydration works in React 19, including renderToString output, hydrateRoot attaching to existing DOM, hydration mismatches, onRecoverableError, suppressHydrationWarning and selective hydration with Suspense.
---

# Hydration: attaching React to server HTML in React 19

> [!TIP]
> **In one minute**
>
> - Server HTML appears fast but does nothing yet. Hydration is the step where React attaches to that HTML and makes it interactive, without rebuilding it.
> - The client must render exactly what the server sent. If not, React reports a mismatch and redoes that part on the client (the nearest Suspense boundary, or the whole root).
> - Suspense boundaries hydrate on their own, so the rest of the page can work while one part is still loading.
> - So render the same output on both sides: move values such as `Date.now()` or anything read from `window` into an effect.

Server-rendered HTML shows up fast but does nothing: no click handlers, no state. Hydration is the step where React takes that existing HTML and makes it interactive, without throwing it away. This chapter covers what `renderToString` produces, what `hydrateRoot` does with it, what happens when the client disagrees with the server, and how Suspense lets parts of the page hydrate on their own.

## What you can rely on

react.dev documents these points:

- **[`renderToString`](https://react.dev/reference/react-dom/server/renderToString)** turns a tree into an HTML string. It does not wait for Suspense content and it cannot attach handlers, so its output is static.
- **[`hydrateRoot`](https://react.dev/reference/react-dom/client/hydrateRoot)** takes a DOM container that already holds server HTML and a React tree, and attaches React to those existing nodes. It does not create them again.
- **The client tree must produce the same output as the server.** React expects the same text and elements. Differences are [hydration mismatches](https://react.dev/reference/react-dom/client/hydrateRoot#my-server-rendered-html-gets-replaced-with-an-unexpected-error), and the docs warn that React does not guarantee attributes are patched up.
- **React recovers from a mismatch** by rendering on the client where the server HTML cannot be trusted. It reports the problem to the [`onRecoverableError`](https://react.dev/reference/react-dom/client/hydrateRoot#parameters) option, which defaults to `reportError`.
- **[`suppressHydrationWarning`](https://react.dev/reference/react-dom/client/hydrateRoot#suppressing-unavoidable-hydration-mismatch-errors)** on an element silences the warning for that element's text or attributes only, one level deep. React does not patch the text.
- **Suspense boundaries hydrate independently.** The [Suspense reference](https://react.dev/reference/react/Suspense#providing-a-fallback-for-server-errors-and-client-only-content) and the [React 18 working group post](https://github.com/reactwg/react-18/discussions/37) describe this as selective hydration: code for one boundary can still be loading while the rest of the page is interactive.

```jsx
import { hydrateRoot } from 'react-dom/client';

hydrateRoot(document.getElementById('root'), <App />, {
  onRecoverableError(error, info) {
    reportToMyService(error, info.componentStack);
  },
});
```

## What hydration does

```mermaid
flowchart TD
    H["Server HTML in the page,<br/>no handlers, no state"] --> R["hydrateRoot renders<br/>the client tree"]
    R --> C{"Does each node match<br/>the existing DOM?"}
    C -->|"Yes"| A["Reuse the DOM node,<br/>attach handlers and state"]
    C -->|"No"| M["Report to onRecoverableError,<br/>client render this part"]
    A --> I["Interactive"]
    M --> I
```

The client renders the tree as usual, but instead of creating DOM nodes it walks the existing ones and claims them. If a node matches, React keeps it and attaches event handling. If not, React treats that as a recoverable error and falls back to normal client rendering for the affected part. The fallback is correct but costs you the benefit of the server HTML, and the new nodes replace the old ones.

## Mismatches and where recovery stops

Common causes are `Date.now()` or `Math.random()` in render, reading `window` or `localStorage` during render, and HTML that is invalid for its parent, such as a `<div>` inside a `<p>`. The fix is to render the same thing on both sides and move client-only values into an effect, or into `useSyncExternalStore` with a server snapshot.

How much gets thrown away depends on where the nearest Suspense boundary is. With no boundary above the mismatch, the whole root is client rendered. With a boundary, only that boundary is. In the example below, both cases log React error 418 (a text mismatch). The root case replaces the button next to the text, and the boundary case leaves the sibling outside the boundary untouched. In production the message is a minified code with a link, and development builds print the full text and a diff.

`suppressHydrationWarning` is for values that must differ, such as a timestamp. It hides the warning and React keeps the server text until something else re-renders that element.

## Selective hydration

Without Suspense, hydration is one pass over the whole tree, and it needs all the code first. With a Suspense boundary, React hydrates what it can and leaves a boundary as plain server HTML while that boundary's code or data is not ready. Other parts become interactive in the meantime, and the boundary hydrates when it resolves. React also hydrates a boundary sooner if the user interacts with it, as described in the working group post linked above. The server HTML in a pending boundary stays on screen. React does not swap it for the fallback.

## Under the hood: where React does this

> **This section describes private implementation details**, read in the source at the [`v19.3.1` tag](https://github.com/facebook/react/tree/v19.3.1). Names and structure can change in any release. Suspense is introduced in [chapter 8](08-suspense-and-transitions.md) and error handling in [chapter 13](13-error-boundaries.md).

**Claiming nodes.** [`ReactFiberHydrationContext.js`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberHydrationContext.js) keeps a pointer to the next hydratable DOM node while the work loop ([chapter 3](03-fiber-and-work-loop.md)) walks the fibers. Each host component or text fiber tries to claim the next matching node. When it cannot, it records a mismatch and throws a hydration error.

**Recovery.** The reconciler catches that error in the work loop and retries the render of the nearest Suspense boundary, or the root, without hydration. The original error is queued and reported later through the root's `onRecoverableError` callback, the same one described in [chapter 13](13-error-boundaries.md).

**Dehydrated boundaries.** A boundary found in server HTML is represented by a dehydrated Suspense state in [`ReactFiberSuspenseComponent.js`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberSuspenseComponent.js), and the server marks its start and end with comment nodes. React hydrates it as a separate piece of work, which is why it can wait while the rest of the tree is interactive.

**Event gating.** Events on a not-yet-hydrated subtree are handled by [`ReactDOMEventReplaying.js`](https://github.com/facebook/react/blob/v19.3.1/packages/react-dom-bindings/src/events/ReactDOMEventReplaying.js), which can queue some events and raise the boundary's priority.

## Run it

Example: [`examples/15-hydration`](https://github.com/invincible2511/react-internals-visual-guide/tree/main/examples/15-hydration)

```bash
cd examples
npm install
npm run dev -w 15-hydration
```

The page calls `renderToString` in the browser, writes the result into the page as if a server had sent it, then calls `hydrateRoot`. Five sections, each with its own root. **A.** Matching output: the button node is the same node before and after hydration, and it counts clicks. **B.** The server renders "server" and the client "client", with no boundary. The text becomes "client", the button next to it is replaced by a new node, and the log shows error 418. **C.** A different text with `suppressHydrationWarning`: no error, and the text stays "server time". **D.** A Suspense boundary whose code is lazy and held back until you press the button: the counter outside the boundary works at once, while the one inside ignores a click until its code loads, after which it works and is still the original server node. **E.** The same mismatch as B but inside a boundary: error 418 is logged, the boundary's nodes are replaced, and the sibling outside it is the original node. The behaviour described here was checked in a production build, where error messages are minified codes. The example does not claim that an early click in D is replayed after hydration: in this setup it was not.

Next: [chapter 16](16-strict-mode.md) covers StrictMode, the development-only checks that re-run renders, effects and ref callbacks.

## Common misconceptions

- **"Hydration fixes small differences."** React does not patch text or attributes. It either matches, or client renders the part again.
- **"A mismatch breaks the page."** React recovers and the result is correct, but you lose the server HTML for that part and get an error report.
- **"`suppressHydrationWarning` makes the client value appear."** It only silences the warning. The server text stays.
- **"`onRecoverableError` is for crashes."** It reports problems React already recovered from. Uncaught errors are separate ([chapter 13](13-error-boundaries.md)).
- **"A Suspense boundary shows its fallback during hydration."** The server HTML stays visible until the boundary hydrates.

## Check yourself

<details markdown="1">
<summary>1. What does hydrateRoot do with the existing DOM nodes?</summary>

It claims and reuses them when they match the client tree, and attaches event handling and state.
</details>

<details markdown="1">
<summary>2. A text mismatch occurs with no Suspense boundary above it. What is client rendered?</summary>

The whole root. With a boundary above it, only that boundary.
</details>

<details markdown="1">
<summary>3. How do you show a timestamp that cannot match the server?</summary>

Use `suppressHydrationWarning` on that element, or render a placeholder first and set the real value in an effect.
</details>

<details markdown="1">
<summary>4. Where can you collect the errors React recovered from?</summary>

In the `onRecoverableError` option of `hydrateRoot`.
</details>

<details markdown="1">
<summary>5. Is the claiming of DOM nodes a public API?</summary>

No. It lives in `ReactFiberHydrationContext.js` and may change. The matching rules and callback are the documented parts.
</details>

## References

- react.dev: [`hydrateRoot`](https://react.dev/reference/react-dom/client/hydrateRoot), [`renderToString`](https://react.dev/reference/react-dom/server/renderToString), [`Suspense`](https://react.dev/reference/react/Suspense)
- React working group: [New Suspense SSR architecture in React 18](https://github.com/reactwg/react-18/discussions/37)
- React source at v19.3.1: [`ReactFiberHydrationContext.js`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberHydrationContext.js), [`ReactFiberSuspenseComponent.js`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberSuspenseComponent.js), [`ReactDOMEventReplaying.js`](https://github.com/facebook/react/blob/v19.3.1/packages/react-dom-bindings/src/events/ReactDOMEventReplaying.js)
