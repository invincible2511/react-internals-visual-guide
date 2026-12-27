---
title: React memo, useMemo and useCallback - when memoization helps
description: When React memo, useMemo and useCallback actually help, why inline objects defeat them, how context bypasses memo, and what React Compiler changes.
---

# React memo, useMemo and useCallback: when memoization helps

> [!TIP]
> **In one minute**
>
> - `memo`, `useMemo` and `useCallback` let React skip work when it can tell the inputs did not change since the last render.
> - That check uses `Object.is`, and an object or function written inline is new on every render, so the skip quietly fails.
> - A memoized component still re-renders when its own state changes or when a context it reads changes.
> - So measure before you memoize, and try simpler fixes first, such as moving state down. React Compiler can add memoization for you.

By default, when a component renders, React renders all of its children too. Usually that is cheap ([chapter 1](01-render-and-commit.md): a render is a calculation, not a DOM rebuild). Memoization lets React skip work when it can prove the inputs did not change. It only helps if that proof actually succeeds.

## The three tools

- **`memo(Component)`** wraps a component. When its parent re-renders, React compares each new prop with the old one using `Object.is`. If all are equal, React skips rendering the component and reuses its last output.
- **`useMemo(fn, deps)`** caches the result of a calculation between renders and recomputes it only when a dependency changes.
- **`useCallback(fn, deps)`** caches a function itself, so it keeps the same identity between renders. It is `useMemo` specialised for functions.

All three are performance optimizations, not guarantees. react.dev notes that React may throw away a cached value in some cases, so your code must still be correct if the calculation runs again.

## Why memo often does nothing

`Object.is({}, {})` is `false`. An object, array or function written inline in JSX is a new value on every render:

```jsx
<Chart options={{ theme }} onPick={() => select(id)} />
```

If `Chart` is memoized, the comparison fails every time, so it re-renders every time, and you also pay for the comparison. Memoization only works when the props are stable: primitives, or objects and functions kept stable with `useMemo` and `useCallback`.

```mermaid
flowchart TD
    P["Parent re-renders"] --> M{"Is the child wrapped in memo?"}
    M -- no --> R["Child renders"]
    M -- yes --> E{"Every prop Object.is-equal<br/>to last time?"}
    E -- no --> R
    E -- yes --> S["Child skipped,<br/>last output reused"]
    S --> X{"Child's own state changed,<br/>or a context it reads changed?"}
    X -- yes --> R
    X -- no --> D["Done"]
```

## memo does not stop state or context

A memoized component still re-renders when its own state changes, and when a context it reads with `useContext` changes. React compares the provider's `value` with `Object.is`; if it is a new object, every component that reads that context re-renders, even if `memo` sits between them and the provider. Components that do not read the context are not affected.

That is why a context value built inline, such as `<ThemeContext value={{ theme, setTheme }}>`, re-renders every reader whenever the provider's parent renders. Wrapping the object in `useMemo` (and the functions in `useCallback`) keeps it stable. [Chapter 9](09-context-propagation.md) shows how React finds those readers.

## When it is worth it

react.dev's guidance comes down to this: memoizing is valuable when a component re-renders often with the same props *and* its rendering is noticeably expensive, or when the value is passed to a memoized child or used as an effect dependency. Measure first, using the React DevTools Profiler or a production build.

Often there is a simpler fix that needs no memoization at all:

- **Move state down.** If only an input needs the text, keep the state in a small component around the input. Siblings will not re-render.
- **Pass JSX as `children`.** A component that owns state and renders `{children}` does not re-render those children when its state changes, because the parent created those elements and did not re-render.
- **Keep rendering pure** and avoid effects that set state, which cause extra render passes.

## React Compiler

React Compiler is a build-time tool that adds memoization automatically. It reached its first stable release, v1.0, in October 2025. It analyzes components and hooks and memoizes them based on that analysis; react.dev says the result is usually as precise as hand-written memoization or more so, so in many cases you no longer need `memo`, `useMemo` or `useCallback` for performance.

Things to know before relying on it:

- It assumes your code follows the [Rules of React](https://react.dev/reference/rules). Code that breaks them may be skipped or behave differently, so turn on the compiler-powered lint rules.
- It runs as a Babel plugin, with integrations for common build tools. react.dev lists support for React 17, 18 and 19; check the compatibility page for what older versions need.
- `useMemo` and `useCallback` remain available as escape hatches, for example when a value must stay stable because it is an effect dependency. For existing code, react.dev recommends leaving current memoization in place or testing carefully before removing it.

## Run it

Example: [`examples/07-memoization`](https://github.com/invincible2511/react-internals-visual-guide/tree/main/examples/07-memoization)

```bash
cd examples
npm install
npm run dev -w 07-memoization
```

A table of six children shows how many times each one rendered as you type: plain, memo with a number prop, memo with an inline object, memo with a `useMemo` object, and the same for functions. Below it are an expensive calculation with and without `useMemo`, and the "move state down" alternative. The example does not use React Compiler, so you can see the manual behaviour.

## Common misconceptions

- **"memo stops a component from re-rendering."** It skips renders caused by the parent when props are equal. Its own state and the contexts it reads still re-render it.
- **"useCallback makes a function faster."** It keeps the same function identity. That only helps if something compares the identity: a memoized child or a dependency array.
- **"Wrapping everything in useMemo is free."** Each one costs a dependency comparison and memory, and adds noise. Unstable inputs make it useless.
- **"With React Compiler, these hooks are deprecated."** They are still supported and still useful as escape hatches.

## Check yourself

<details markdown="1">
<summary>1. A memoized child receives <code>style={{ color: 'red' }}</code>. Does memo skip its renders?</summary>

No. The object is new on every parent render, so `Object.is` fails. Hoist the constant out of the component or memoize it.
</details>

<details markdown="1">
<summary>2. A memoized component calls <code>useContext(Theme)</code>. The provider value changes. Does it re-render?</summary>

Yes. Context changes reach every reader regardless of `memo`.
</details>

<details markdown="1">
<summary>3. When is <code>useCallback</code> pointless?</summary>

When nothing compares the function's identity, for example when it is passed to a non-memoized child or a plain DOM element.
</details>

<details markdown="1">
<summary>4. What is a memo-free way to stop a big sibling from re-rendering while the user types?</summary>

Move the input's state into a small component of its own, so typing only re-renders that component.
</details>

## References

- react.dev: [`memo`](https://react.dev/reference/react/memo)
- react.dev: [`useMemo`](https://react.dev/reference/react/useMemo)
- react.dev: [`useCallback`](https://react.dev/reference/react/useCallback)
- react.dev: [`useContext` caveats](https://react.dev/reference/react/useContext#caveats) and [optimizing re-renders when passing objects and functions](https://react.dev/reference/react/useContext#optimizing-re-renders-when-passing-objects-and-functions)
- react.dev: [Introduction to React Compiler](https://react.dev/learn/react-compiler/introduction)
- react.dev: [React Compiler version compatibility](https://react.dev/reference/react-compiler/target)
- React blog: [React Compiler v1.0](https://react.dev/blog/2025/10/07/react-compiler-1)
