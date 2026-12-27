---
title: React Fiber explained - the fiber tree and the work loop
description: React Fiber explained with diagrams - what a fiber is, how the current and work-in-progress trees work, and how the work loop renders and commits.
---

# React Fiber explained: the fiber tree and the work loop

> [!TIP]
> **In one minute**
>
> - A fiber is React's private record for each component and DOM node. It remembers state, effects and the matching DOM node between renders.
> - React keeps two versions of the tree: the one on screen and a draft for the next update. A commit makes the draft the one on screen.
> - React works through the draft one fiber at a time. A concurrent render can pause between fibers, never inside one, and the commit never pauses.
> - This is internal and can change in any release, so use it to understand React, not to write code that depends on it.

> **This chapter describes private implementation details.** Fiber is React's internal architecture, not a public API, and react.dev deliberately does not document it. The names below (`beginWork`, `alternate`, and so on) come from the React source and were checked against `react-dom` 19.3.1. They can change in any release. The diagrams are simplified: they leave out priorities, error handling, Suspense and hydration. Nothing in your app should depend on any of this.

The first two chapters described rendering in terms of elements. Elements are thrown away after each render, so React needs something longer-lived to hold state, effects and references to DOM nodes between renders. That something is the **fiber**.

## A fiber is a unit of work with memory

React keeps one fiber object for each component, DOM element and text node it has rendered. Some of its fields in React 19.3:

| Field | Holds |
|---|---|
| `tag`, `type`, `key` | What this fiber is: a function component, a host element such as `div`, a text node, a fragment, a Suspense boundary, and so on |
| `child`, `sibling`, `return` | Links to the first child, the next sibling, and the parent |
| `stateNode` | The DOM node for host fibers (or the root object for the root fiber) |
| `pendingProps`, `memoizedProps` | The props for this render and the props from the last one |
| `memoizedState` | For function components, the start of the hook list ([chapter 5](05-hooks-as-a-list.md)) |
| `updateQueue` | Pending work such as effects to run |
| `flags`, `subtreeFlags` | What the commit has to do here or below (insert, update, run an effect, ...) |
| `lanes`, `childLanes` | Pending updates and their priority, here and below |
| `alternate` | The other version of this fiber (see below) |

## The tree is a linked list

Fibers do not keep an array of children. Each one points to its **first child**, that child points to its **next sibling**, and every fiber points back to its parent through **return**. This makes it possible to walk the whole tree with a loop and a single pointer, and to stop and resume at any fiber.

```mermaid
flowchart TD
    Root["HostRoot"] -- child --> App["DemoApp"]
    App -- child --> Div["div"]
    Div -- child --> Title["Title"]
    Title -- sibling --> Ul["ul"]
    Ul -- sibling --> Btn["button"]
    Ul -- child --> A["Item key=a"]
    A -- sibling --> B["Item key=b"]
    B -. return .-> Ul
    A -. return .-> Ul
    Title -. return .-> Div
```

The example prints this exact tree from a running app. One detail it shows: an element whose only child is a string, such as `<h3>Shopping list</h3>`, gets no separate text fiber; React sets the text directly. Mixed children, such as `Add item ({n} so far)`, get one text fiber per piece.

## Two trees: current and work-in-progress

React keeps up to two fibers for each node:

- the **current** fiber, which describes what is on screen, and
- the **work-in-progress** fiber, which describes the render being prepared.

They point at each other through `alternate`. A render builds or updates the work-in-progress tree while the current tree stays intact, so an unfinished render can be thrown away without affecting the screen. When React commits, it makes the work-in-progress tree the current one by switching the root's `current` pointer. The old current tree becomes the spare that the next render reuses. This is often called double buffering.

```mermaid
stateDiagram-v2
    [*] --> TreeA_current: first render commits tree A
    TreeA_current --> TreeB_building: update, React fills tree B from A (alternates)
    TreeB_building --> TreeB_current: commit, root.current = B
    TreeB_building --> TreeA_current: render discarded, A is untouched
    TreeB_current --> TreeA_building: next update reuses A as the spare
    TreeA_building --> TreeA_current: commit, root.current = A
```

In the example, take a snapshot, add an item, and take another: the HostRoot labelled `obj #1` becomes the alternate and `obj #2` becomes current.

## The work loop

Rendering walks the work-in-progress tree one fiber at a time. In the source this is `performUnitOfWork`, called in a loop:

- **beginWork(fiber)** runs on the way down. For a function component it calls your component and reconciles the returned elements against the existing child fibers ([chapter 2](02-reconciliation-and-keys.md)). If nothing below this fiber has pending work, it can bail out and skip the subtree.
- **completeWork(fiber)** runs on the way back up, once a fiber has no more children to visit. For host fibers it creates or prepares the DOM node, but does not attach new work to the visible page yet.
- Then the loop moves to the **sibling** if there is one, otherwise back up through **return**.

```mermaid
flowchart TD
    S["next unit of work"] --> BW["beginWork: render component,<br/>reconcile children"]
    BW --> HC{"has a child?"}
    HC -- yes --> CH["move to child"] --> S
    HC -- no --> CW["completeWork: prepare host node"]
    CW --> HS{"has a sibling?"}
    HS -- yes --> SB["move to sibling"] --> S
    HS -- no --> UP{"back at the root?"}
    UP -- no --> RT["move to parent (return)"] --> CW
    UP -- yes --> CM["commit"]
```

There are two versions of the loop. The synchronous one (`workLoopSync`) runs until the tree is done. The concurrent one checks `shouldYield()` between fibers and gives control back to the browser when its time slice runs out, which is what makes transitions interruptible ([chapter 8](08-suspense-and-transitions.md)). React can only yield **between** fibers: one slow component still blocks the main thread for as long as it takes to run.

## The commit

The commit does not yield. Simplified, it has these steps:

1. **Before mutation**: read anything that must be read from the DOM before it changes.
2. **Mutation**: insert, update and remove DOM nodes; run layout effect cleanups.
3. Switch `root.current` to the finished tree.
4. **Layout**: run layout effects (`useLayoutEffect`) and attach refs. The DOM is updated, the screen is not painted yet.
5. **Passive effects** (`useEffect`) are flushed later, usually after the browser paints.

## Run it

Example: [`examples/03-fiber-and-work-loop`](https://github.com/invincible2511/react-internals-visual-guide/tree/main/examples/03-fiber-and-work-loop)

```bash
cd examples
npm install
npm run dev -w 03-fiber-and-work-loop
```

Use `npm run dev`, not a production build: production builds minify component names, so the printed tree would show single letters. The page has two React roots: a small demo app, and an inspector that reads the demo's fibers through private properties and prints the tree and the begin/complete visiting order of a full render.

## Common misconceptions

- **"Fiber is the virtual DOM."** Elements are the descriptions your components return; fibers are React's long-lived bookkeeping for each node, including state and effects.
- **"Concurrent rendering makes rendering parallel."** It runs on the main thread. It is interruptible, because the loop can pause between fibers.
- **"React can pause inside my component."** It cannot. The unit of work is a whole fiber.
- **"The commit can be interrupted too."** The commit runs synchronously, so the user never sees a half-applied update.

## Check yourself

<details markdown="1">
<summary>1. Why does each fiber point to its first child and next sibling, instead of holding an array of children?</summary>

It lets React walk the tree iteratively with one pointer and stop or resume at any fiber, instead of relying on recursion and the call stack.
</details>

<details markdown="1">
<summary>2. What does <code>alternate</code> point to?</summary>

The other version of the same node: from a current fiber to its work-in-progress fiber, and back.
</details>

<details markdown="1">
<summary>3. A render is discarded halfway through. Why does the screen not show a half-finished state?</summary>

The render only changed the work-in-progress tree. The current tree, which matches the screen, was not touched, and nothing was committed.
</details>

<details markdown="1">
<summary>4. Where is the line between "render" and "commit" in fiber terms?</summary>

Render is the work loop (`beginWork` and `completeWork` over the work-in-progress tree). Commit starts when that tree is finished and React applies its flags to the DOM and runs effects.
</details>

## References

- react.dev: [Render and commit](https://react.dev/learn/render-and-commit) (the public model this chapter sits under)
- React source: [`ReactFiber.js`](https://github.com/facebook/react/blob/main/packages/react-reconciler/src/ReactFiber.js) (the `FiberNode` fields and `createWorkInProgress`)
- React source: [`ReactFiberWorkLoop.js`](https://github.com/facebook/react/blob/main/packages/react-reconciler/src/ReactFiberWorkLoop.js) (`performUnitOfWork`, the work loops, `commitRoot`)
- React source: [`ReactFiberBeginWork.js`](https://github.com/facebook/react/blob/main/packages/react-reconciler/src/ReactFiberBeginWork.js) and [`ReactFiberCompleteWork.js`](https://github.com/facebook/react/blob/main/packages/react-reconciler/src/ReactFiberCompleteWork.js)
- Andrew Clark: [React Fiber Architecture](https://github.com/acdlite/react-fiber-architecture) (2016 design notes; useful background, older than the current code)
