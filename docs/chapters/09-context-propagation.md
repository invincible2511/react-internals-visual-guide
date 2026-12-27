---
title: How React context works - providers, readers and re-renders
description: How React context works - how readers find the nearest provider, why a new value re-renders every reader, and how React finds them past memo.
---

# How React context works: providers, readers and re-renders

> [!TIP]
> **In one minute**
>
> - Context passes a value to every component below a provider, without passing props through each level. A reader gets the nearest provider above it.
> - When the provider gets a new value (compared with `Object.is`), every component that reads that context re-renders, even one wrapped in `memo`.
> - A reader depends on the whole value. If it uses only `user` and `color` changes, it still re-renders.
> - So keep the value stable with `useMemo` and `useCallback`, and split values that change separately into separate contexts.

Context lets a component pass a value to every component below it without threading props through each level. That part is simple. The questions that come up in practice are about re-renders: which components render when the value changes, why `memo` does not stop them, and why a component that only uses one field re-renders when another field changes. This chapter answers them from the public rules first, then shows how React finds the readers inside the fiber tree.

## Providing and reading a value

`createContext(defaultValue)` returns a context object. Per react.dev, the object itself holds no information; it only identifies *which* context a component provides or reads.

- **Provide** a value by rendering the context as a component: `<ThemeContext value={theme}>`. That works since React 19; `<ThemeContext.Provider>` is the older form and still works, and the React 19 release post says it will be deprecated in a future version.
- **Read** it with `useContext(ThemeContext)` at the top level of a component, or with `use(ThemeContext)`, which, unlike `useContext`, can be called inside conditions and loops.

Three rules decide what a reader gets:

- It gets the `value` of the **nearest provider above it** for that context. A nested provider overrides an outer one for its subtree.
- A provider rendered by the **same component** does not count. The provider has to be above the component that reads it.
- With no provider above, it gets the **default value**. react.dev calls the default a "last resort" fallback that never changes. The provider and the reader must use exactly the same context object (`===`); duplicated modules in a bundle break this.

Context passes through any components in between, including ones that know nothing about it.

## Who re-renders when the value changes

react.dev states the rule: React re-renders all the children that read a context, starting from the provider that receives a different `value`, and it compares the previous and next values with `Object.is`. Skipping re-renders with `memo` does not stop a reader from receiving the new value.

What that means in a typical tree, where the provider's owner keeps the state and renders its children through the `children` prop:

```mermaid
flowchart TD
    App["App<br/>(creates the elements below)"] --> TP["ThemeProvider<br/>owns theme state: re-renders"]
    TP --> P["ThemeContext value={theme}"]
    P --> L["Layout<br/>no context: skipped"]
    L --> S["Sidebar<br/>no context: skipped"]
    L --> H["Header<br/>reads ThemeContext: re-renders"]
    L --> M["MemoBadge, wrapped in memo<br/>reads ThemeContext: re-renders"]
    L --> P2["ThemeContext value='contrast'"]
    P2 --> F["Footer<br/>its nearest provider did not change:<br/>no re-render committed"]
```

Three things to notice:

- `Layout` and `Sidebar` sit between the provider and the readers and are skipped. They are skipped because `ThemeProvider` renders `{children}`, elements that `App` created and that are the same objects as last time ([chapter 7](07-memoization.md) calls this "pass JSX as children"). If `ThemeProvider` created `<Layout />` itself, `Layout` would re-render because its parent did ([chapter 1](01-render-and-commit.md)), context or not.
- `MemoBadge` re-renders even though it is wrapped in `memo`. `memo` only compares props.
- A reader depends on **the whole value**. There is no selector: a component that reads `{ user, color }` and only uses `user` re-renders when `color` changes, because the object is new.

## Under the hood: how React finds the readers

> **This section describes private implementation details**, checked against `react-dom` 19.3.1 by reading the source at the [`v19.3.1` tag](https://github.com/facebook/react/tree/v19.3.1). Function names and the strategy can change in any release. The public rules above are what your code should rely on. Fibers, `lanes` and `childLanes` are introduced in [chapter 3](03-fiber-and-work-loop.md).

### The current value lives on a stack during render

When the work loop enters a provider fiber, `updateContextProvider` calls [`pushProvider`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberNewContext.js#L82-L127), which saves the context's previous value on a stack and writes the provider's value onto the context object ([`ReactFiberBeginWork.js` L3719-L3744](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberBeginWork.js#L3719-L3744)). When the loop completes that fiber on the way back up, [`popProvider`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberNewContext.js#L129-L153) restores the saved value ([`ReactFiberCompleteWork.js` L1690-L1695](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberCompleteWork.js#L1690-L1695)).

Because beginWork and completeWork walk the tree depth first, at any moment during render the context object holds the value of the nearest provider above the fiber being rendered. That is how the "nearest provider" rule works, and why a provider in the same component cannot affect that component: its fiber is a child, entered only after the component has finished rendering. Outside every provider, the object still holds the default value it was created with ([`ReactContext.js` L14-L46](https://github.com/facebook/react/blob/v19.3.1/packages/react/src/ReactContext.js#L14-L46)).

### Each reader records what it read

Both `useContext` and `use(Context)` end in `readContext` ([`ReactFiberHooks.js` L1171-L1173](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberHooks.js#L1171-L1173) for `use`). It returns the current value and appends an entry `{ context, memoizedValue }` to the fiber's `dependencies` list ([`readContextForConsumer`, L580-L627](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberNewContext.js#L580-L627)). The list is cleared before each render of the component ([`prepareToReadContext`, L539-L551](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberNewContext.js#L539-L551)), so it describes exactly what the last render read.

There is no list of subscribers on the context or the provider. The dependency lists on the fibers are the only record of who reads what.

### Changes are propagated lazily, when React is about to skip

In 19.3.1 the provider does not compare its old and new value when it renders; it pushes the value and reconciles its children. The comparison happens later, at the point where React would otherwise skip work:

```mermaid
flowchart TD
    B["beginWork on a fiber"] --> Q{"New props, a pending update,<br/>or a context it read has a new value?"}
    Q -- yes --> R["Render it"]
    Q -- no --> W{"Pending work somewhere<br/>below it (childLanes)?"}
    W -- yes --> C["Skip this fiber,<br/>continue into its children"]
    W -- no --> U{"Walk up: did a provider above<br/>get a new value (Object.is)?"}
    U -- no --> X["Skip the whole subtree"]
    U -- yes --> D["Scan the subtree for fibers whose<br/>dependency list has that context"]
    D --> F{"Any found?"}
    F -- no --> X
    F -- yes --> MK["Mark each one (lanes) and<br/>the path to it (childLanes)"]
    MK --> C
```

Step by step, for the tree in the first diagram:

1. `Layout` has the same props and no update, so React tries to bail out. Before skipping a subtree with no pending work, [`bailoutOnAlreadyFinishedWork`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberBeginWork.js#L3826-L3865) calls `lazilyPropagateParentContextChanges`.
2. That function walks up through `return` pointers. For each provider it compares the old and new `value` props with `Object.is` and collects the contexts that changed ([L411-L513](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberNewContext.js#L411-L513), the comparison is on [L446](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberNewContext.js#L446)).
3. If any changed, `propagateContextChanges` walks the skipped subtree looking for fibers whose dependency list contains one of those contexts. Each match gets the render lane on its `lanes`, and every ancestor up to the bailing fiber gets it on `childLanes` ([L214-L377](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberNewContext.js#L214-L377) and [`scheduleContextWorkOnParentPath`, L155-L195](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberNewContext.js#L155-L195)). The scan does not go below a match, because the render will visit that part anyway ([L263-L269](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberNewContext.js#L263-L269)).
4. `Layout` now has work below it, so React skips `Layout` itself and continues into its children. `Sidebar` has no work and is skipped; `Header` and `MemoBadge` have work and render. For a `memo` component, equal props are not enough to skip it: React also requires [`checkScheduledUpdateOrContext`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberBeginWork.js#L3939-L3956) to find no pending update and no changed context ([L584](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberBeginWork.js#L584)). That is why `memo` cannot block a context change.

The scan matches on the context object only; it does not stop at a nested provider of the same context. In the example, `Footer` reads the inner provider, whose value did not change, but it is still marked. React calls `Footer`, then, because its props and state did not change either, compares each recorded `memoizedValue` with the current one ([`checkIfContextChanged`, L515-L537](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberNewContext.js#L515-L537), called from [`ReactFiberHooks.js` L714-L731](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberHooks.js#L714-L731)). Nothing changed, so it bails out without rendering its children or committing anything ([`ReactFiberBeginWork.js` L1549-L1551](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberBeginWork.js#L1549-L1551)). The example's console shows that extra call. It is harmless, and it is exactly the kind of detail you should not build on.

Two consequences follow from this design. The cost of a context change depends on how much of the tree below the provider is skipped and scanned, not only on how many readers there are. And the comparison is per context: two values in one context object cannot change independently, while two separate contexts can.

## Keeping context updates cheap

All of these are on react.dev; the internals above only explain why they work.

- **Keep the value's identity stable.** A value built inline, such as `value={{ user, login }}`, is a new object every time the provider's owner renders, so every reader re-renders. Wrap the object in `useMemo` and the functions in `useCallback`, as react.dev's `useContext` page shows.
- **Split values that change separately** into separate contexts. react.dev's reducer-and-context guide, for example, provides the state and the `dispatch` function through two contexts. A component that only needs `dispatch` then never re-renders because the state changed.
- **Read context higher and pass a prop down.** react.dev's `memo` page suggests splitting a component in two: the outer one reads the context and passes only the part it needs to a memoized child.
- **Pass JSX as `children`** to the component that owns the provider's state, so that a value change re-renders only the readers, not everything the provider wraps.
- **Consider whether you need context at all.** react.dev suggests passing props, or extracting components and passing JSX as `children`, before reaching for context.

A context change usually starts with a state update in an event handler. [Chapter 10](10-event-system.md) covers how React receives that event and when the resulting update is rendered.

## Run it

Example: [`examples/09-context-propagation`](https://github.com/invincible2511/react-internals-visual-guide/tree/main/examples/09-context-propagation)

```bash
cd examples
npm install
npm run dev -w 09-context-propagation
```

Three tables show how many times each component committed a render. The first is the tree from the diagram above: toggle the theme and only `Header` and the memoized `MemoBadge` re-render; the console also shows the extra call of `Footer` described above. The second compares an inline value object with a `useMemo` one while you type into an unrelated input. The third compares one context holding `{ user, color }` with two separate contexts.

## Common misconceptions

- **"Changing a context re-renders everything inside the provider."** It re-renders the components that read it. Everything else is skipped, unless it re-renders for another reason, such as being created by a parent that rendered.
- **"memo stops context updates."** `memo` compares props. A memoized component that reads a context still re-renders when the context's value changes.
- **"A component only re-renders when the part of the value it uses changes."** React compares the whole value with `Object.is`. Split the context or memoize the value.
- **"Context is a state manager."** It passes a value down the tree. The state still lives in a component, in `useState` or `useReducer`; context only carries it.
- **"A component can read the provider it renders."** It cannot. `useContext` looks for providers above the calling component.

## Check yourself

<details markdown="1">
<summary>1. A provider uses <code>value={{ user, logout }}</code>, and its owner re-renders on every route change. What happens to the readers?</summary>

They all re-render on every route change, because the value is a new object and `Object.is` fails. Memoize the object with `useMemo` and `logout` with `useCallback`.
</details>

<details markdown="1">
<summary>2. A component renders <code>&lt;ThemeContext value="dark"&gt;</code> and also calls <code>useContext(ThemeContext)</code>. What does the call return?</summary>

The value from the nearest provider *above* that component, or the default value if there is none. A provider rendered by the same component only affects its children.
</details>

<details markdown="1">
<summary>3. A component reads <code>{ user, color }</code> from one context and only displays <code>user</code>. Does changing <code>color</code> re-render it?</summary>

Yes. The reader depends on the whole value. Put `user` and `color` in separate contexts, or read the context in an outer component and pass `user` to a memoized child.
</details>

<details markdown="1">
<summary>4. In the example, why does <code>Layout</code> not re-render when the theme changes, although it sits between the provider and two readers?</summary>

`Layout` was created by `App` and passed to `ThemeProvider` as `children`, so its element and props are unchanged and it does not read the context. React skips it and reaches the readers below through context propagation.
</details>

<details markdown="1">
<summary>5. In React 19.3, how does React find the components that read a changed context?</summary>

Each fiber records the contexts it read in its dependency list. When React is about to skip a subtree, it checks whether a provider above got a new value and, if so, scans the subtree for fibers whose list contains that context and marks them for rendering. This is an implementation detail.
</details>

## References

- react.dev: [Passing data deeply with context](https://react.dev/learn/passing-data-deeply-with-context), including [Before you use context](https://react.dev/learn/passing-data-deeply-with-context#before-you-use-context)
- react.dev: [`createContext`](https://react.dev/reference/react/createContext)
- react.dev: [`useContext`](https://react.dev/reference/react/useContext), its [caveats](https://react.dev/reference/react/useContext#caveats) and [optimizing re-renders when passing objects and functions](https://react.dev/reference/react/useContext#optimizing-re-renders-when-passing-objects-and-functions)
- react.dev: [Reading context with `use`](https://react.dev/reference/react/use#reading-context-with-use)
- react.dev: [Updating a memoized component using a context](https://react.dev/reference/react/memo#updating-a-memoized-component-using-a-context)
- react.dev: [Scaling up with reducer and context](https://react.dev/learn/scaling-up-with-reducer-and-context)
- React blog: [React v19, `<Context>` as a provider](https://react.dev/blog/2024/12/05/react-19#context-as-a-provider)
- React source at v19.3.1: [`ReactFiberNewContext.js`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberNewContext.js) (value stack, dependencies, propagation), [`ReactFiberBeginWork.js`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberBeginWork.js) (providers and bailouts), [`ReactContext.js`](https://github.com/facebook/react/blob/v19.3.1/packages/react/src/ReactContext.js) (`createContext`)
