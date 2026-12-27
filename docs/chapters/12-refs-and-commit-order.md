---
title: Refs and the commit phase order - when refs attach, detach and clean up
description: When React attaches and detaches refs, how that orders against layout and passive effects, and what ref cleanup functions and ref as a prop change in React 19.
---

# Refs and the commit phase order: when refs attach and detach

> [!TIP]
> **In one minute**
>
> - Refs are set during the commit, not during render. Reading `ref.current` while rendering gives the old value, or `null` the first time.
> - During the commit, old refs are detached and new ones attached, so by the time your effects run, refs to the elements you render are set.
> - In React 19 a ref callback can return a cleanup function, and function components get `ref` as a normal prop, so `forwardRef` is no longer needed.
> - So declare ref callbacks outside the component or wrap them in `useCallback`. An inline one is detached and attached again on every commit.

A ref gives you a DOM node or a component instance, and effects give you a place to use it. Both happen at commit time ([chapter 1](01-render-and-commit.md)), so their order matters: an effect can only use `ref.current` if React has already set it, and cleanup code should not see a node that React has already cleared. This chapter covers the order in which React attaches refs, detaches them and runs layout and passive effects, plus two React 19 changes: ref callbacks can return a cleanup function, and function components receive `ref` as an ordinary prop.

## What you can rely on

react.dev documents these points:

- **Refs are set during commit, not render.** [`useRef`](https://react.dev/reference/react/useRef) says not to read or write `ref.current` during rendering, except to initialise it. React sets `ref.current` when it commits the DOM node.
- **Layout effects can read the ref.** By the time a [`useLayoutEffect`](https://react.dev/reference/react/useLayoutEffect) runs, the DOM is updated and the ref points at the new node. [`useEffect`](https://react.dev/reference/react/useEffect) runs later, after paint in most cases ([chapter 6](06-effects-lifecycle.md)), so the ref is set there as well.
- **A ref callback receives the node, and in React 19 may return a cleanup function.** The [React 19 post](https://react.dev/blog/2024/12/05/react-19#cleanup-functions-for-refs) says React calls that cleanup when the ref is detached. If the callback returns a cleanup, React no longer calls the callback with `null`; without one, it still does, as before.
- **A new callback function on each render is a new ref.** React detaches the old one and attaches the new one on every commit where the function identity changed. Declare the callback outside the component, or wrap it in `useCallback`, to attach only once.
- **`ref` is a prop in React 19.** The [React 19 post](https://react.dev/blog/2024/12/05/react-19#ref-as-a-prop) says function components can read `ref` as a prop, so [`forwardRef`](https://react.dev/reference/react/forwardRef) is no longer needed and will be deprecated.

```jsx
function FancyInput({ ref, ...props }) {
  return <input ref={ref} {...props} />;
}

<FancyInput
  ref={(node) => {
    node.focus();
    return () => console.log('detached');
  }}
/>
```

## The order within one commit

The commit has three synchronous steps, then a separate passive step. Refs are handled in the first two.

```mermaid
flowchart TD
    R["Render finishes: a tree of fibers with<br/>Ref, Update and Passive flags"] --> M["Mutation phase: DOM changes applied.<br/>Layout effect cleanups run.<br/>Old refs detach: cleanup function called,<br/>or old callback called with null, or current = null"]
    M --> S["Tree pointer switches: the finished tree is now current"]
    S --> L["Layout phase: new refs attach,<br/>layout effects run, children before parents"]
    L --> P["Browser may paint"]
    P --> E["Passive effects: cleanups of the last render,<br/>then effects of this render"]
```

Two consequences follow:

1. **Detach before attach.** In an update where the ref changed, the old ref is cleared in the mutation phase and the new one is set in the layout phase. Between them the DOM has already been changed, and during that window an object ref's `current` is `null`.
2. **Refs are ready for layout effects.** A child's ref is attached when React visits the child in the layout phase, and children are visited before their parents. So a parent's `useLayoutEffect` can read a child's ref, and a component's own layout effect can read a ref on an element it rendered. `useEffect` runs after all of this.

A passive effect that reads `ref.current` is also safe, but one that runs a long time later can see a different node if the element has been replaced since. Read the ref when the effect runs, and keep the node you used in a local variable if the cleanup needs it.

## Under the hood: where React does this

> **This section describes private implementation details**, checked against `react-dom` 19.3.1 by reading the source at the [`v19.3.1` tag](https://github.com/facebook/react/tree/v19.3.1). Names, flags and the structure can change in any release. Fibers and flags are introduced in [chapter 3](03-fiber-and-work-loop.md).

**Marking.** During render, a fiber whose `ref` changed gets the `Ref` flag ([`markRef`, `ReactFiberBeginWork.js` L1412](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberBeginWork.js#L1412)). Nothing is attached yet. Because `ref` is just another prop on a function component, only host components and class components have a ref slot on the fiber; a function component that passes it down hands it to a host element, whose fiber is marked.

**Phases.** [`commitRoot`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberWorkLoop.js#L3725) runs the before-mutation step, then [`flushMutationEffects`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberWorkLoop.js#L4009), then [`flushLayoutEffects`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberWorkLoop.js#L4055), which call [`commitMutationEffects`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberCommitWork.js#L2027) and [`commitLayoutEffects`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberCommitWork.js#L3063). Passive effects are scheduled separately and run from [`flushPassiveEffects`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberWorkLoop.js#L4691) after paint, or earlier when the commit was synchronous or another update forces them out.

**Detach.** In the mutation phase, a fiber with the `Ref` flag calls [`safelyDetachRef`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberCommitEffects.js#L842) on its previous fiber ([example call, L2135](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberCommitWork.js#L2135)). Components removed from the tree detach their refs while their deletions are processed in the same phase. `safelyDetachRef` calls `current.refCleanup` if it is a function, otherwise calls the ref function with `null`, or sets an object ref's `current` to `null`. It clears `refCleanup` on both fibers so a cleanup cannot run twice, and errors are caught and sent to the nearest error boundary.

**Attach.** In the layout phase, a fiber with the `Ref` flag calls [`safelyAttachRef`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberCommitEffects.js#L827) ([example call, L702](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberCommitWork.js#L702)), which runs [`commitAttachRef`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberCommitEffects.js#L757). For a function ref it stores the return value on the fiber as `refCleanup` (`finishedWork.refCleanup = ref(instanceToUse)`); for an object ref it assigns `ref.current`. A return value that is not a function is never called as cleanup. That is the whole of the React 19 feature: the value that used to be ignored is now kept.

## Run it

Example: [`examples/12-refs-and-commit-order`](https://github.com/invincible2511/react-internals-visual-guide/tree/main/examples/12-refs-and-commit-order)

```bash
cd examples
npm install
npm run dev -w 12-refs-and-commit-order
```

A `Probe` component has a ref callback with a cleanup, a layout effect and a passive effect, each logging to the page and the console. Mount it, re-render it and unmount it. On mount you see the ref attach, then the layout effect, then (after paint) the passive effect. On a re-render with a new callback each time, the ref cleanup and layout cleanup come first, then the new ref attach and layout effect, then the passive cleanup and effect. The second button passes the same function every time, and the ref stops being detached and attached on re-renders. A `FancyInput` at the bottom takes `ref` as a prop with no `forwardRef`. On unmount the layout cleanup runs first, then the ref cleanup, and the passive cleanup comes last.

## Common misconceptions

- **"Refs are set during render."** They are set in the commit. Reading `ref.current` during render gives the previous value, or `null` on the first render.
- **"useEffect runs before the ref is set."** Refs attach in the layout phase, so both kinds of effect see them.
- **"An inline ref callback runs once."** A new function is a new ref, so it is detached and attached on every commit where the function changed.
- **"The cleanup return makes the callback run less often."** It does not change when the callback runs. It only replaces the `null` call with your cleanup.
- **"You still need forwardRef."** Not in React 19 for function components: `ref` is a prop.

## Check yourself

<details markdown="1">
<summary>1. Can a <code>useLayoutEffect</code> in a parent read a ref attached to a child's DOM node?</summary>

Yes. The child is visited before the parent in the layout phase, so its ref is attached before the parent's layout effect runs.
</details>

<details markdown="1">
<summary>2. A ref callback is declared inline in the component body and returns a cleanup. How often do the callback and the cleanup run?</summary>

Once per commit that renders the component: the old cleanup runs in the mutation phase and the new callback in the layout phase, because the function identity changes every render. Declare it outside the component or memoise it to run it only on mount and unmount.
</details>

<details markdown="1">
<summary>3. A ref callback returns a cleanup function. Is it still called with <code>null</code>?</summary>

No. React calls the cleanup instead. If the callback returns nothing, React calls it with `null` as before.
</details>

<details markdown="1">
<summary>4. Where does React 19 expect a function component to read the ref passed by its parent?</summary>

From its props: `function Input({ ref }) { ... }`. It then passes `ref` to an element or another component. `forwardRef` still works but is no longer required.
</details>

<details markdown="1">
<summary>5. In React 19.3, where is a ref cleanup function stored between attach and detach?</summary>

On the fiber, in its `refCleanup` field. It is set when the ref is attached in the layout phase and cleared after it runs. This is an implementation detail.
</details>

## References

- react.dev: [`useRef`](https://react.dev/reference/react/useRef), [`useLayoutEffect`](https://react.dev/reference/react/useLayoutEffect), [`useEffect`](https://react.dev/reference/react/useEffect), [`forwardRef`](https://react.dev/reference/react/forwardRef)
- react.dev: [Manipulating the DOM with refs](https://react.dev/learn/manipulating-the-dom-with-refs)
- React blog: [React 19, ref as a prop](https://react.dev/blog/2024/12/05/react-19#ref-as-a-prop) and [cleanup functions for refs](https://react.dev/blog/2024/12/05/react-19#cleanup-functions-for-refs)
- React source at v19.3.1: [`ReactFiberCommitEffects.js`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberCommitEffects.js) (attach and detach), [`ReactFiberCommitWork.js`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberCommitWork.js) (mutation, layout and passive passes), [`ReactFiberWorkLoop.js`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberWorkLoop.js) (`commitRoot` and the flush functions)

Next: [chapter 13, error boundaries and error propagation](13-error-boundaries.md), which covers what happens when code in a render or an effect throws.
