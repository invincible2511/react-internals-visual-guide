---
title: How React reconciliation works - diffing, keys and state
description: How React reconciliation works - how React diffs the element tree, why keys matter in lists, and when component state is kept or reset.
---

# How React reconciliation works: diffing, keys and state

> [!TIP]
> **In one minute**
>
> - After each render, React compares the new tree with the old one to see what changed. This comparison is called reconciliation.
> - Same component type in the same spot: React keeps it and its state. A different type there: React throws the old one away and starts fresh.
> - In a list, keys tell React which item is which, so state stays with the right item when items move, appear or disappear.
> - So give list items a stable, unique key such as an id, and change a key on purpose when you want a component to start over.

After a render, React has a new tree of elements and needs to work out what changed since the last one. That comparison is called reconciliation. It decides two things that you can see: which DOM nodes are reused, and which component state survives.

## The rules React uses

A general algorithm for the smallest set of changes between two trees is far too slow for UI work (the legacy React docs cite O(n³)). React instead relies on a few simple rules that make the comparison roughly linear in the size of the tree:

1. **Same type at the same position: keep it.** React keeps the existing component (and its state) or DOM node, and updates its props.
2. **Different type at the same position: replace it.** React unmounts the old subtree, including all of its state, and mounts a new one. A `<div>` becoming a `<section>`, or `<Counter>` becoming `<Timer>`, resets everything below it.
3. **In a list, keys identify children.** Among siblings, React matches old and new children by `key` instead of by index, so an item keeps its state and DOM node when it moves.

"Position" means position in the rendered tree, not in your source code. `isFancy ? <Counter fancy /> : <Counter />` renders a `Counter` at the same position either way, so its state is kept.

```mermaid
flowchart TD
    A["New child at a position"] --> B{"Same key as the previous child here?<br/>(no key means index among siblings)"}
    B -- no --> R["Unmount old subtree, mount new one<br/>(state is lost)"]
    B -- yes --> C{"Same type?"}
    C -- no --> R
    C -- yes --> K["Keep component or DOM node,<br/>update props, recurse into children<br/>(state is kept)"]
```

## Keys

A key tells React which item is which across renders. It has to be:

- **Unique among siblings** (not globally).
- **Stable.** The same item gets the same key every render. A key built with `Math.random()` during render is new every time, so React remounts every item on every render.

Using the array index as a key is fine only when the list never reorders, never has items inserted or removed in the middle, and the items have no state of their own. Otherwise index keys attach state to the wrong item: after you add an item at the top, "key 0" is now a different item, but React still treats it as the old one.

```mermaid
flowchart LR
    subgraph Before
        direction TB
        b0["key 0: Write outline<br/>input: 'draft'"]
        b1["key 1: Draw diagram<br/>input: 'v2'"]
    end
    subgraph "After adding at the top, index keys"
        direction TB
        a0["key 0: New task<br/>input: 'draft' (wrong)"]
        a1["key 1: Write outline<br/>input: 'v2' (wrong)"]
        a2["key 2: Draw diagram<br/>input: empty"]
    end
    b0 -. "same key, so reused" .-> a0
    b1 -. "same key, so reused" .-> a1
```

The key is not passed to your component as a prop. If the component needs the id, pass it separately.

## Keys as a reset button

Because a different key means "a different item", you can change a key on purpose to throw away state. `<DraftEditor key={contactId} />` gives each contact a fresh editor instead of carrying one contact's draft over to the next.

## A related trap: components defined inside components

If you declare `function Row() {}` inside another component's body, each render creates a new `Row` function. To React that is a different type at the same position, so rule 2 applies: the subtree is unmounted and remounted on every render, and its state is lost. Declare components at the top level of a module.

## Run it

Example: [`examples/02-reconciliation-and-keys`](https://github.com/invincible2511/react-internals-visual-guide/tree/main/examples/02-reconciliation-and-keys)

```bash
cd examples
npm install
npm run dev -w 02-reconciliation-and-keys
```

Three demos: index keys vs id keys with uncontrolled inputs, a wrapper whose type changes from `div` to `section`, and a `key` used to reset an editor.

## Common misconceptions

- **"Keys are only there to silence a warning."** Keys decide identity, which decides where state and DOM nodes go.
- **"Index keys are always wrong."** They are fine for static lists whose items hold no state. The problems start with inserts, removals, reordering or filtering.
- **"Keys must be globally unique."** Only unique among siblings in the same list.
- **"Changing props resets a component."** Props changes update the existing component. Changing its type or key resets it.

## Check yourself

<details markdown="1">
<summary>1. You toggle a wrapper between <code>&lt;div&gt;</code> and <code>&lt;section&gt;</code>. What happens to the state of components inside it?</summary>

It is lost. A different type at the same position makes React unmount the old subtree and mount a new one.
</details>

<details markdown="1">
<summary>2. Why is <code>key={Math.random()}</code> a bug?</summary>

The key changes on every render, so React sees a new item each time and remounts it, losing state, focus and DOM nodes, and doing extra work.
</details>

<details markdown="1">
<summary>3. When is using the index as a key acceptable?</summary>

When the list is static: items are never inserted, removed, reordered or filtered, and they hold no state of their own.
</details>

<details markdown="1">
<summary>4. How can you make a form start fresh when the selected user changes, without an effect?</summary>

Give it a key derived from the user, such as `key={userId}`. A different key makes React treat it as a new component.
</details>

## References

- react.dev: [Preserving and resetting state](https://react.dev/learn/preserving-and-resetting-state)
- react.dev: [Rendering lists](https://react.dev/learn/rendering-lists) (rules of keys, why not to generate keys during render)
- react.dev: [You might not need an effect: resetting all state when a prop changes](https://react.dev/learn/you-might-not-need-an-effect#resetting-all-state-when-a-prop-changes)
- Legacy React docs: [Reconciliation](https://legacy.reactjs.org/docs/reconciliation.html) (older page, still a good statement of the two assumptions)
