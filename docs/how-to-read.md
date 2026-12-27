---
title: How to read this guide
description: How the chapters of this React internals guide are laid out, how long each takes, and which order to read them in for your goal.
---

# How to read this guide

This guide is for developers who already build things with React and want to know what happens under the hood. You should be comfortable with components, props, `useState` and `useEffect`. You do not need to have read any React source code.

## How each chapter works

Every chapter follows the same shape, so after one or two you will know where to look.

- **In one minute.** A short box at the top with the core idea in a few plain sentences. If you read nothing else, read this.
- **The explanation.** Short sections, each with one idea, and Mermaid diagrams that show the order of events or the shape of the tree.
- **What you can rely on, and what is internal.** Most chapters first state the documented behaviour, with links to react.dev. Sections about React's private code are marked with a note that says so, and they name the React version they were checked against. Diagrams that leave things out say what they simplify. You can skip the internal sections and still follow the rest.
- **Run it.** A link to a small example app for the chapter and the commands to start it. Most log what React is doing, on the page or in the console.
- **Common misconceptions.** The wrong ideas people often hold about the topic, each with a one or two sentence correction.
- **Check yourself.** A few questions. The answers are hidden until you open them.
- **References.** The react.dev pages, blog posts and source files the chapter is based on.

A chapter takes roughly 5 to 15 minutes to read. The early chapters are the short ones. Running the example adds a few minutes more.

## Reading paths

Reading chapters 1 to 20 in order always works: later chapters build on earlier ones and link back when they do. If you have a specific goal, one of these shorter paths may suit you better.

### New to React internals, want the big picture

1. [How React rendering works](chapters/01-render-and-commit.md): the difference between rendering and changing the page, which everything else builds on.
2. [How React reconciliation works](chapters/02-reconciliation-and-keys.md): why state is kept or lost, and what keys really do.
3. [How React state updates work](chapters/04-state-updates-and-batching.md): why state looks "one behind" and how batching works.
4. [How React hooks work](chapters/05-hooks-as-a-list.md): why the rules of hooks exist.
5. [useEffect vs useLayoutEffect](chapters/06-effects-lifecycle.md): when effects run and why they run twice in development.
6. [React Fiber explained](chapters/03-fiber-and-work-loop.md): the internal structure behind all of the above, once the public picture is clear.

### Fixing slow renders

1. [How React rendering works](chapters/01-render-and-commit.md): a re-render is a calculation, not a page rebuild, so it is often not the problem.
2. [React memo, useMemo and useCallback](chapters/07-memoization.md): when skipping work helps, and why it often silently does nothing.
3. [How React context works](chapters/09-context-propagation.md): why a context change re-renders readers, even memoized ones, and how to keep it cheap.
4. [Measuring render performance](chapters/18-profiler.md): how to measure render time before and after a change, and see what memoization saved.
5. [React Suspense and transitions](chapters/08-suspense-and-transitions.md): keeping typing smooth while slow parts of the screen catch up.

### Server rendering and hydration

1. [How React rendering works](chapters/01-render-and-commit.md): render and commit, the two steps hydration reuses.
2. [useEffect vs useLayoutEffect](chapters/06-effects-lifecycle.md): effects never run on the server, so they are the place for client-only values.
3. [React Suspense and transitions](chapters/08-suspense-and-transitions.md): Suspense boundaries, which decide how a page hydrates in pieces.
4. [Error boundaries](chapters/13-error-boundaries.md): the root error options, including the one hydration uses to report mismatches.
5. [Hydration in React 19](chapters/15-hydration.md): how React attaches to server HTML and what happens when the client disagrees.

### Only have an hour

1. [How React rendering works](chapters/01-render-and-commit.md): the one idea that clears up most confusion about re-renders.
2. [How React reconciliation works](chapters/02-reconciliation-and-keys.md): keys and state, the source of many everyday bugs.
3. [How React state updates work](chapters/04-state-updates-and-batching.md): snapshots and batching.
4. [useEffect vs useLayoutEffect](chapters/06-effects-lifecycle.md): effect timing and cleanup.

Then spend the rest of the hour reading only the "In one minute" box of each remaining chapter. You will know what each one covers when you need it.

## Tips for a good session

- **One chapter per sitting is plenty.** The ideas settle better with a break between them than in one long read.
- **Start with the In one minute box.** Knowing where the chapter is going makes the details easier to follow.
- **Run the example.** Watching the console or the page log is often the moment an idea clicks.
- **Try Check yourself before you open the answers.** Getting one wrong is useful: it shows you exactly which part to reread.
- **Let the website keep track.** When you read a chapter to the end on the website, it gets a check mark in the chapter list, so you can see how far you have come.
