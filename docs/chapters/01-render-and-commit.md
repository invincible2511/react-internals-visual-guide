---
title: How React rendering works - elements, render and commit
description: How React rendering works - what an element is, what the render and commit phases do, and why a re-render does not mean the DOM changed.
---

# How React rendering works: elements, render and commit

> [!TIP]
> **In one minute**
>
> - In React, "render" means calling your components to work out what the screen should show. Nothing on the page changes yet.
> - The commit comes next: React compares the new result with the last one and changes only the parts of the page (the DOM) that differ.
> - That is why a re-render often changes nothing on the page at all. Typed text and focus stay where they were.
> - So keep component bodies free of side effects: React may call them more than once, and only the commit touches the page.

Most confusion about React performance starts with one word: "render". In React, rendering means *calling your components to find out what the UI should look like*. Changing the page is a separate, later step called the commit. This chapter separates the two.

## Elements, components and instances

Three words get mixed up, so pin them down first.

- **Element.** A plain, immutable object that describes a piece of UI. JSX such as `<Counter label="a" />` compiles (with the JSX transform introduced in React 17) to a call like `jsx(Counter, { label: "a" })`, which returns an object with fields such as `type`, `props` and `key`. Creating an element does **not** call `Counter`. In React 19 the object is tagged with `Symbol.for("react.transitional.element")`, and in development builds React freezes it.
- **Component.** The function you write. It receives props and returns elements. React calls it, not you.
- **Instance.** For a function component there is no object you can hold on to. What persists between renders, such as state, belongs to the component's *position in the tree*. Render the same component at two positions and you get two independent pieces of state. [Chapter 2](02-reconciliation-and-keys.md) covers how React decides that a position is "the same" as last time.

```mermaid
flowchart LR
    C["Component: function Counter(props)"] -- "React calls it during render" --> E["Elements it returns: plain objects"]
    E -- "React matches them to positions in the tree" --> P["Position in the tree: holds state and DOM nodes"]
    P -- "on the next render, the same position" --> C
```

## Trigger, render, commit

Every screen update goes through the same three steps.

1. **Trigger.** Either the initial `root.render(<App />)` or a state update (a `set` function from `useState`, a `dispatch`, and so on).
2. **Render.** React calls the component that triggered the update, then the components it returns, and so on down the tree. The output is a new description of the UI. Nothing on the screen changes in this step, which is why render code must be pure: same inputs, same output, no side effects.
3. **Commit.** React compares the new description with the previous one and applies only the differences to the DOM. On the first render that means creating every node; on later renders it may mean changing nothing at all.

After the commit, the browser paints the screen.

```mermaid
sequenceDiagram
    participant U as User or initial render
    participant R as React (render phase)
    participant D as DOM (commit phase)
    participant B as Browser
    U->>R: trigger (root.render or setState)
    R->>R: call components, build the new UI description
    Note over R: pure calculation, can be repeated or thrown away
    R->>D: commit only the differences
    D->>D: run layout effects (DOM updated, not painted)
    D->>B: browser paints
    B-->>R: passive effects (useEffect) run, usually after paint
```

The effect timing in the last two arrows is covered in detail in [chapter 6](06-effects-lifecycle.md).

## A re-render is not a DOM update

When a parent renders, React renders its children too, by default. That sounds expensive, but rendering produces a description, and if the description matches the previous one, the commit changes nothing in the DOM. Uncontrolled inputs keep their text, focus stays where it was, and nothing is re-created.

One more shortcut: if you set state to a value that is `Object.is`-equal to the current one, React skips re-rendering that component and its children. The react.dev reference adds that React may sometimes still call the component once before skipping the children, so do not depend on the skip for correctness.

## Run it

Example: [`examples/01-render-and-commit`](https://github.com/invincible2511/react-internals-visual-guide/tree/main/examples/01-render-and-commit)

```bash
cd examples
npm install
npm run dev -w 01-render-and-commit
```

The page watches its own DOM with a `MutationObserver` and logs every render and effect to the console. Press "Re-render with the same output": both components render and their effects run again, but the DOM mutation count does not move.

## Common misconceptions

- **"Re-rendering rebuilds the DOM."** Rendering calls functions. The commit applies only what changed, which is often nothing.
- **"JSX calls my component."** JSX creates an element. React decides when, and whether, to call the component.
- **"State lives in the element or in the function."** State is attached to the component's position in the tree. The same element placed twice gets two separate states.
- **"Setting state updates the variable immediately."** It schedules a new render; the current render keeps its values. See [chapter 4](04-state-updates-and-batching.md).

## Check yourself

<details markdown="1">
<summary>1. What does <code>&lt;Profile id={7} /&gt;</code> evaluate to, and has <code>Profile</code> run yet?</summary>

A plain element object with `type: Profile` and `props: { id: 7 }`. `Profile` has not been called; React calls it during a render.
</details>

<details markdown="1">
<summary>2. A parent re-renders and its child returns exactly the same output as before. What happens in the DOM?</summary>

Nothing. The child renders (unless it is memoized), but the commit finds no differences and leaves the DOM untouched.
</details>

<details markdown="1">
<summary>3. Why must component bodies be pure?</summary>

Because rendering is only a calculation. React may call a component more than once, for example twice in Strict Mode during development, or throw a render away in concurrent rendering. Side effects in the body would run an unpredictable number of times.
</details>

<details markdown="1">
<summary>4. In which step does the browser show the new UI?</summary>

After the commit, when the browser paints. Layout effects run between the DOM update and the paint; passive effects usually run after it.
</details>

## References

- react.dev: [Render and commit](https://react.dev/learn/render-and-commit)
- react.dev: [Keeping components pure](https://react.dev/learn/keeping-components-pure)
- react.dev: [Preserving and resetting state](https://react.dev/learn/preserving-and-resetting-state)
- react.dev: [`useState` caveats](https://react.dev/reference/react/useState#caveats) (the `Object.is` bail-out)
- React blog: [React 19 upgrade guide](https://react.dev/blog/2024/04/25/react-19-upgrade-guide) (new JSX transform requirement)
- React blog (legacy): [Introducing the new JSX transform](https://legacy.reactjs.org/blog/2020/09/22/introducing-the-new-jsx-transform.html)
