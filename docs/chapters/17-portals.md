---
title: Portals in React 19 - createPortal, event bubbling, context and the Fiber tree
description: How createPortal renders children into another DOM node while keeping them in the React tree, why events and context follow the React tree, what changes for focus and stacking, and how a portal appears as a HostPortal fiber.
---

# Portals: render into another DOM node, stay in the same React tree

> [!TIP]
> **In one minute**
>
> - `createPortal` renders content into a different DOM node, such as `document.body`. Modals, tooltips and menus use it to escape a parent's clipping.
> - Only its place in the page changes. In the React tree it stays where you wrote it, so events and context still go through its React parents.
> - Focus, tab order, clipping and stacking follow the DOM, and React does not move focus into a portal for you.
> - So if clicks inside a modal trigger a parent's `onClick`, stop propagation inside the portal or render the portal from higher up the tree.

`createPortal` renders children into a DOM node that is not where the component sits in the page. Modals, tooltips and menus use it to escape a parent's clipping or stacking. The surprising part is what does not move: the portal's content stays in the React tree, so events and context behave as if it were still inline. This chapter covers what moves, what does not, and how React records it.

## What you can rely on

react.dev documents these points:

- **[`createPortal(children, domNode)`](https://react.dev/reference/react-dom/createPortal)** returns a React node. Rendered, it puts `children` into `domNode`. Only the DOM position changes.
- **Events follow the React tree.** An event from inside a portal [propagates to the React ancestors](https://react.dev/reference/react-dom/createPortal#rendering-react-components-into-non-react-dom-nodes), not to the DOM ancestors of the container.
- **Context works through a portal.** A portal's content reads the providers above the `createPortal` call, because its place in the React tree is unchanged.
- **Focus, tab order and stacking are DOM concerns.** The portal's output is a normal DOM subtree in its container, so keyboard order, `z-index` and `overflow` follow where it is in the DOM. React does not manage focus for you.

```jsx
import { createPortal } from 'react-dom';

function Modal({ children }) {
  return createPortal(
    <div role="dialog">{children}</div>,
    document.body,
  );
}
```

## Two trees, two answers

A portal splits one question into two: where is this node in the DOM, and where is it in the React tree? The DOM structure uses the first answer. Events and context use the second.

```mermaid
flowchart TD
    A["Provider (theme)"] --> B["Card with onClick"]
    B --> C["createPortal(...)"]
    C -. "DOM: appended to #modal-root" .-> D["div#dialog"]
    D --> E["button"]
    E -->|"click: React tree"| B
    E -->|"context: React tree"| A
    E -. "DOM tree: not inside Card" .-> F["document.body"]
```

Solid arrows are what React uses for events and context. The dotted lines are the DOM, where the dialog is a sibling of the root, not a child of the card.

## What the example shows

In the example, a card has `onClick` and sits inside a theme provider. It renders a dialog with `createPortal` into `#modal-root`, a `div` outside `#root`.

- **DOM.** `#dialog` has `#modal-root` as parent, and `closest('#root')` and `closest('#card')` both find nothing.
- **Events.** Clicking a button inside the portal increments the card's counter. A button whose handler calls `e.stopPropagation()` does not. This is the portal case from [chapter 10](10-event-system.md).
- **Context.** A badge inside the portal and a badge inline both show the provider's value, and both change when the provider's state changes.
- **Tab order.** Tabbing follows the DOM. The dialog's buttons come after the card's last button, even though the portal is earlier in the JSX, and before a button placed after `#modal-root`. Nothing moves focus into the dialog for you; a real dialog has to do that and trap focus itself, or use the [`<dialog>` element](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/dialog).
- **Clipping.** A tip positioned inside a card with `overflow: hidden` is cut off, and the point at its bottom edge hits another element. A tip rendered through a portal into `document.body` receives the pointer at its centre.

> [!NOTE]
> A portal does not escape stacking by itself. It gives the content a new DOM parent, so it is no longer inside the old parent's clipping or stacking context. Where it then stacks is decided by its new surroundings and its own `z-index`.

## Under the hood: a portal is a HostPortal fiber

> **This section describes private implementation details**, read in the source at the [`v19.3.1` tag](https://github.com/facebook/react/tree/v19.3.1). Names and structure can change in any release.

**One fiber for the boundary.** `createPortal` builds a plain object with the `REACT_PORTAL_TYPE` symbol in [`ReactPortal.js`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactPortal.js). During reconciliation ([chapter 2](02-reconciliation-and-keys.md)) it becomes a fiber with the `HostPortal` tag, listed in [`ReactWorkTags.js`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactWorkTags.js). Its `stateNode` holds the target as `containerInfo`, and its single child is the portal's content. The fiber's `return` pointer goes to the component that rendered `createPortal`.

**Why events and context follow it.** Both walk `return` pointers ([chapter 3](03-fiber-and-work-loop.md)). The event walk in [chapter 10](10-event-system.md) goes from the target's fiber up through `HostPortal` to the card. Context lookup and propagation ([chapter 9](09-context-propagation.md)) do the same, so the provider above is found.

**Where the DOM node goes.** In [`ReactFiberBeginWork.js`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberBeginWork.js), `updatePortalComponent` pushes the container as the current host container for its children. In [`ReactFiberCommitWork.js`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberCommitWork.js), insertion looks for the nearest host parent, and a `HostPortal` counts as one, so children are appended to `containerInfo` instead of to the DOM node of an ancestor. The portal's container also gets React's event listeners when it mounts, covered in chapter 10.

The example's "Describe fiber path" button reads the private fiber from a DOM node and prints the path `button < div < HostPortal(#modal-root) < section < Provider`. That code is a learning aid and must not be used in applications.

## Run it

Example: [`examples/17-portals`](https://github.com/invincible2511/react-internals-visual-guide/tree/main/examples/17-portals)

```bash
cd examples
npm install
npm run dev -w 17-portals
```

Press Open portal, then click the two buttons inside the dialog and watch the card counter and the log. Switch the theme to see both badges change. Press Tab to see the order. Press Describe fiber path for the fiber chain. The behaviour described here was checked with a headless browser against a production build.

## Common misconceptions

- **"A portal's content is outside my component tree."** Only its DOM position is. Events and context treat it as a child.
- **"Clicks in a modal cannot reach the page behind it."** They reach React ancestors of the portal. Stop propagation or move the portal up the tree if that is a problem.
- **"The portal needs its own provider."** It reads the providers above it.
- **"A portal manages focus."** It does not. Tab order follows DOM order, and focus handling is yours.
- **"A portal always appears on top."** Stacking depends on the new container and `z-index`.

## Check yourself

<details markdown="1">
<summary>1. A button in a portal is clicked. Which handlers run, the React parents' or the DOM parents' of the container?</summary>

The React parents'. The container's DOM ancestors only see the native event, not React's `onClick` props.
</details>

<details markdown="1">
<summary>2. Does a component rendered in a portal need its own context provider?</summary>

No. It reads providers above the `createPortal` call in the React tree.
</details>

<details markdown="1">
<summary>3. Why can a tooltip inside a card with `overflow: hidden` be cut off, and a portalled one not?</summary>

The inline tip is a DOM descendant of the clipping card. The portalled one is appended to another container, so it is not clipped by the card.
</details>

<details markdown="1">
<summary>4. The portal is written before a button in JSX, but Tab reaches the button first. Why?</summary>

Tab order follows the DOM, and the portal's content sits in its container, not between its React siblings.
</details>

<details markdown="1">
<summary>5. Is the `HostPortal` fiber tag a public API?</summary>

No. It is an implementation detail of the reconciler. The behaviour on react.dev is the documented part.
</details>

## References

- react.dev: [`createPortal`](https://react.dev/reference/react-dom/createPortal), [Passing data deeply with context](https://react.dev/learn/passing-data-deeply-with-context)
- React source at v19.3.1: [`ReactPortal.js`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactPortal.js), [`ReactWorkTags.js`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactWorkTags.js), [`ReactFiberBeginWork.js`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberBeginWork.js), [`ReactFiberCommitWork.js`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberCommitWork.js)

Next: [chapter 18](18-profiler.md) covers the Profiler API and how to measure render cost, including why memoization separates actual from base duration.
