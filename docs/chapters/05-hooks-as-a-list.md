---
title: How React hooks work - why the rules of hooks exist
description: How React hooks work internally - hooks are stored as an ordered list on each component, which is why they cannot be called in conditions or loops.
---

# How React hooks work: why the rules of hooks exist

> [!TIP]
> **In one minute**
>
> - Hooks have no names or ids. React tells them apart only by the order in which you call them during each render.
> - For each component, React keeps a list of hook records and hands them out in order: first call, first record, and so on.
> - If a hook is skipped on some renders, the order shifts. React throws an error, or worse, state quietly lands in the wrong hook.
> - So call hooks only at the top level of components and custom hooks, not in conditions, loops or after an early `return` (`use` is the one exception).

`useState('Ada')` does not say *which* state it wants. There is no name or id in the call. React tells hooks apart by one thing only: the order in which they are called during a render. The Rules of Hooks exist to keep that order the same every time.

## One list per component

For every function component in the tree, React keeps a list of hook records. On the first render, each hook call appends a record. On every later render, each hook call takes the next record from the list, in order.

```mermaid
flowchart LR
    F["Profile fiber<br/>memoizedState"] --> H0["hook 0: useState<br/>'Ada'"]
    H0 -- next --> H1["hook 1: useRef<br/>{ current: 1 }"]
    H1 -- next --> H2["hook 2: useMemo<br/>['ADA', ['Ada']]"]
    H2 -- next --> H3["hook 3: useEffect<br/>effect object, deps ['Ada']"]
    H3 -- next --> N["null"]
```

This is what the example prints for its `Profile` component. In the React source (checked against 19.3) the list is a linked list starting at the fiber's `memoizedState` field ([chapter 3](03-fiber-and-work-loop.md)). Each record has its own `memoizedState`, whose shape depends on the hook: the state value for `useState`, the ref object for `useRef`, `[value, deps]` for `useMemo`, and an effect object for `useEffect`. React also uses separate code paths for mounting (create a record) and updating (reuse the next record). Treat these names as implementation details; the important part is the order.

## What goes wrong when the order changes

Suppose a hook is called only when a condition is true:

```jsx
function Profile({ showNickname }) {
  const [name] = useState('Ada');
  if (showNickname) {
    const [nickname] = useState('Ace'); // breaks the rule
  }
  const [city] = useState('Pune');
  // ...
}
```

```mermaid
sequenceDiagram
    participant C as Profile
    participant L as Hook list
    Note over C,L: Render 1, showNickname = true
    C->>L: call 1 creates slot 0 = 'Ada'
    C->>L: call 2 creates slot 1 = 'Ace'
    C->>L: call 3 creates slot 2 = 'Pune'
    Note over C,L: Render 2, showNickname = false
    C->>L: call 1 reads slot 0, gets 'Ada'
    C->>L: call 2 (meant for city) reads slot 1, gets 'Ace'
    Note over C: city is now 'Ace'
```

In real React, a change in the *number* of hooks throws: "Rendered more hooks than during the previous render" or "Rendered fewer hooks than expected". In development React also logs a table of the previous and next hook order when it notices a change. But if the count stays the same and only the order changes, data can silently go to the wrong place. The example includes a ten-line toy model that shows exactly that.

## The rules, restated

1. **Call hooks only at the top level** of a component or a custom hook: not inside conditions, loops, nested functions, or after an early `return`.
2. **Call hooks only from React functions**: components and custom hooks.

Both rules keep the call sequence identical on every render. The `react-hooks` ESLint plugin (`eslint-plugin-react-hooks`) checks them for you.

Two consequences follow:

- **Custom hooks are just functions that call hooks.** Their hooks go into the calling component's list, in order. Two components using the same custom hook do not share state.
- **Do not call components as functions.** `Profile()` instead of `<Profile />` runs its hooks as part of the caller's list, so they belong to the wrong component and can change the caller's hook order.

One documented exception: the `use` API (React 19) can be called inside conditions and loops. It still has to be called from a component or hook.

## Run it

Example: [`examples/05-hooks-as-a-list`](https://github.com/invincible2511/react-internals-visual-guide/tree/main/examples/05-hooks-as-a-list)

```bash
cd examples
npm install
npm run dev -w 05-hooks-as-a-list
```

Three demos: the toy model, the real hook list read from a fiber (private internals, learning aid only), and a component that breaks the rule inside an error boundary so you can see React's errors.

## Common misconceptions

- **"React matches hooks by variable name."** It cannot see your variable names. It only sees call order.
- **"Conditional hooks are fine as long as the code works."** It works until the condition changes between renders. Then React throws, or worse, state goes to the wrong hook.
- **"Custom hooks share state between components."** Each component that calls a custom hook gets its own records.
- **"`use` is a hook, so it must be at the top level."** `use` is documented as an exception and may be called conditionally.

## Check yourself

<details markdown="1">
<summary>1. How does React know which state belongs to which <code>useState</code> call?</summary>

By position: the first call on each render gets the first record, the second gets the second, and so on.
</details>

<details markdown="1">
<summary>2. Why does an early <code>return</code> before a hook break the rules?</summary>

On renders that return early, the hooks after the return are not called, so the number of hooks changes between renders.
</details>

<details markdown="1">
<summary>3. Can React always detect a broken hook order?</summary>

No. It throws when the number of hooks changes, and warns in development when it notices a change in the order, but the reliable protection is following the rules and running the lint rule.
</details>

<details markdown="1">
<summary>4. Two components call <code>useCounter()</code>. Do they share the count?</summary>

No. Each component has its own hook list, so each gets its own state.
</details>

## References

- react.dev: [Rules of Hooks](https://react.dev/reference/rules/rules-of-hooks)
- react.dev: [State: a component's memory](https://react.dev/learn/state-a-components-memory) (see the deep dive "How does React know which state to return?")
- react.dev: [Reusing logic with custom hooks](https://react.dev/learn/reusing-logic-with-custom-hooks)
- react.dev: [React calls components and hooks](https://react.dev/reference/rules/react-calls-components-and-hooks)
- react.dev: [`use`](https://react.dev/reference/react/use)
- React source: [`ReactFiberHooks.js`](https://github.com/facebook/react/blob/main/packages/react-reconciler/src/ReactFiberHooks.js)
