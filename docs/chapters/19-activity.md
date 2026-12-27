---
title: Activity in React 19.2 - mode visible and hidden, preserved state, effect cleanup and how it compares with conditional rendering
description: How the Activity component hides part of the UI without unmounting it, what mode visible and hidden do to state, DOM and effects, why hidden subtrees render at low priority, and how Activity differs from conditional rendering and CSS hiding.
---

# Activity: hide a subtree without losing it

> [!TIP]
> **In one minute**
>
> - `<Activity mode="hidden">` hides part of the UI without removing it. Its state and DOM stay, so it comes back as the user left it.
> - Unlike CSS hiding, it cleans up the hidden part's effects, so timers and subscriptions stop until it is shown again.
> - Hidden content can still re-render, but at low priority, after the work the user can see.
> - So use conditional rendering when state should reset, and Activity when the user should return to where they were without effects running in the background.

Normally you have two ways to take UI off the screen. You can stop rendering it, which throws away its state. Or you can hide it with CSS, which keeps its state but also keeps its effects running. React 19.2 added `<Activity>` as a third option: the subtree is hidden and keeps its state, but its effects are cleaned up until it is shown again. This chapter covers what that means and how the three approaches differ.

## What you can rely on

react.dev documents these points:

- **[`<Activity mode>`](https://react.dev/reference/react/Activity)** wraps children. `mode` is `"visible"` (the default) or `"hidden"`.
- **Hidden keeps state.** The state of the children, and of everything below them, is preserved while hidden. When the mode returns to `"visible"`, the children appear as they were.
- **Hidden keeps the DOM.** The DOM nodes stay in the document and are hidden with `display: none`. Form values stay put.
- **Hidden cleans up effects.** Effects of hidden children are destroyed, as if the component had unmounted. When the mode becomes `"visible"` again, the effects run again. Subscriptions, timers and connections do not keep running behind the scenes.
- **Hidden renders at low priority.** Children of a hidden Activity can still re-render, but React does it after visible work, so it does not compete with what the user sees.
- **Pre-rendering.** Content inside a hidden Activity can be rendered ahead of time, so showing it later can be fast. See [chapter 8](08-suspense-and-transitions.md) for the related Suspense and transition behaviour.

```jsx
import { Activity } from 'react';

<Activity mode={tab === 'inbox' ? 'visible' : 'hidden'}>
  <Inbox />
</Activity>
```

> [!NOTE]
> `<Activity>` was added in React 19.2. This guide's examples use React 19.3.1.

## Three ways to take UI away

```mermaid
flowchart TD
    A["Want to hide a panel"] --> B["Conditional rendering"]
    A --> C["CSS display: none"]
    A --> D["Activity mode=hidden"]
    B --> B1["State lost, DOM removed, effects cleaned up"]
    C --> C1["State kept, DOM kept, effects keep running"]
    D --> D1["State kept, DOM kept, effects cleaned up"]
```

| | State | DOM nodes | Effects | Re-render cost while hidden |
|---|---|---|---|---|
| `{show && <Panel />}` | lost | removed | cleaned up | none, not mounted |
| CSS `display: none` | kept | kept | keep running | normal priority |
| `<Activity mode="hidden">` | kept | kept, `display: none` | cleaned up | low priority |

Pick conditional rendering when the state should reset, CSS when the component has no effects worth stopping, and Activity when you want to come back to exactly where the user left off without paying for live subscriptions.

## What happens when the mode flips

```mermaid
flowchart TD
    A["mode changes to hidden"] --> B["Effect cleanups run"]
    B --> C["Children keep state and DOM"]
    C --> D["DOM nodes get display: none"]
    D --> E["Later updates render at low priority"]
    E --> F["mode changes to visible"]
    F --> G["display restored, effects run again"]
```

## What the example shows

The example renders the same panel three times: an input, a counter, and an effect that writes "effect ran" and "effect cleaned up" to a log. One panel sits in an `<Activity>`, one behind `{show && ...}`, and one inside a `div` with `display: none`. One button hides and shows all three. It was checked in a headless browser against a production build.

- **Before hiding.** Each panel has typed text and a count of 1. The log shows one "effect ran" per panel.
- **After hiding.** The Activity panel is still in the DOM with `display: none`. The CSS panel is the same. The conditional panel is gone from the DOM. The log gains "effect cleaned up" for the Activity and conditional panels only. The CSS panel's effect was never cleaned up.
- **After showing.** The Activity panel and the CSS panel show their typed text and a count of 1. The conditional panel is back with an empty input and a count of 0. The log gains "effect ran" for the Activity and conditional panels only.

The low priority rendering is documented behaviour but is not measured by this example.

## Under the hood: how hidden is implemented

> **This section describes private implementation details**, read in the source at the [`v19.3.1` tag](https://github.com/facebook/react/tree/v19.3.1). Names and structure can change in any release.

**A fiber with a mode.** `<Activity>` becomes its own fiber type. In [`ReactFiberBeginWork.js`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberBeginWork.js), the begin phase reads the `mode` prop and, when hidden, treats the children as offscreen work. The same offscreen machinery backs [Suspense](08-suspense-and-transitions.md) boundaries that are showing a fallback.

**Low priority.** Hidden children are scheduled on a deferred lane (an offscreen lane in [`ReactFiberLane.js`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberLane.js)), which is why they yield to visible updates. Lanes are covered in [chapter 3](03-fiber-and-work-loop.md).

**Hiding and effects.** In [`ReactFiberCommitWork.js`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberCommitWork.js), the commit for a hidden offscreen fiber hides its host nodes by setting `display: none` and disconnects its effects, running the cleanups. When it becomes visible, it restores the style and reconnects, running the effects again. This is the same cleanup and re-run cycle you can observe with [StrictMode](16-strict-mode.md) and in the [effects lifecycle](06-effects-lifecycle.md).

## Run it

Example: [`examples/19-activity`](https://github.com/invincible2511/react-internals-visual-guide/tree/main/examples/19-activity)

```bash
cd examples
npm install
npm run dev -w 19-activity
```

Type in each input, click the counters, press Hide all panels, then Show all panels, and read the effect log.

## Common misconceptions

- **"Hidden means unmounted."** The state and DOM stay. Only the effects are torn down.
- **"Activity is display: none with extra steps."** CSS hiding leaves effects running. Activity stops them.
- **"A hidden subtree never renders."** It can still re-render when its state or props change, at low priority.
- **"Everything is preserved."** Effect cleanups run, so anything an effect set up, such as a subscription, is released and re-created.

## Check yourself

<details markdown="1">
<summary>1. A tab panel contains a form the user is half way through. Which approach keeps the typed text and stops its polling effect?</summary>

`<Activity mode="hidden">`. Conditional rendering loses the text, and CSS hiding keeps the polling running.
</details>

<details markdown="1">
<summary>2. What does React do to the DOM of a hidden Activity?</summary>

It keeps the nodes and hides them with `display: none`.
</details>

<details markdown="1">
<summary>3. When Activity goes from hidden to visible, do effects run again?</summary>

Yes. Their cleanups ran when it was hidden, so the effects run again on showing.
</details>

<details markdown="1">
<summary>4. Why can a hidden Activity still be useful for performance?</summary>

Its content can be rendered ahead of time at low priority, so showing it later can be quick, without competing with visible work.
</details>

<details markdown="1">
<summary>5. Is the offscreen lane a public API?</summary>

No. It is an implementation detail. `mode` is the documented interface.
</details>

## References

- react.dev: [`<Activity>`](https://react.dev/reference/react/Activity), [`<Suspense>`](https://react.dev/reference/react/Suspense), [`useEffect`](https://react.dev/reference/react/useEffect)
- React source at v19.3.1: [`ReactFiberBeginWork.js`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberBeginWork.js), [`ReactFiberLane.js`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberLane.js), [`ReactFiberCommitWork.js`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberCommitWork.js)

Next: [chapter 20, useEffectEvent](20-use-effect-event.md), on reading the latest props and state in an Effect without restarting it.
