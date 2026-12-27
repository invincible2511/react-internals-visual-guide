---
title: How React handles events - root listeners, synthetic events and priorities
description: How React's event system works - one listener per event at the root, synthetic events, propagation through the React tree, and how event priority decides when an update renders.
---

# How React handles events: root listeners, synthetic events and priorities

> [!TIP]
> **In one minute**
>
> - React does not add a listener to every element. It listens once at your app's root and finds your handlers by walking up the React tree.
> - That is why a native listener on a button runs before its `onClick`, and why clicks inside a portal reach its React parents.
> - After a click or a key press, the screen is updated before the browser handles the next event. Updates from pointer moves can wait a little.
> - So if a script listening on `document` misses clicks, look for `e.stopPropagation()`: it stops the native event at the root. Listening in the capture phase avoids that.

Writing `onClick` feels like calling `addEventListener` on that element, but React does something else. It listens once, at the root of your app, and when a native event reaches the root it works out which of your handlers to call by walking the React tree. That one design explains several things that otherwise look odd: why a native listener on a button runs before the button's `onClick`, why `e.stopPropagation()` can silence a listener on `document`, why clicks inside a portal reach a parent that does not contain them in the DOM, and why an update from a click is committed sooner than one from a pointer move.

## What your handler receives

react.dev calls the argument of an event handler a React event object, also known as a "synthetic event". It conforms to the same standard as the underlying DOM event, so `e.target`, `e.currentTarget`, `e.preventDefault()` and `e.stopPropagation()` work as you expect, but it fixes some browser inconsistencies. The browser's own event is available as `e.nativeEvent`.

Some React events do not map directly to a native event of the same name, and react.dev states that the mapping is not part of the public API. A few documented differences matter in practice:

- **`onChange`** on an input fires on every keystroke and behaves like the browser `input` event, not the browser `change` event.
- **`onFocus` and `onBlur`** bubble, unlike the browser `focus` and `blur` events. Since React 17 they are built on `focusin` and `focusout`.
- **`onMouseEnter` and `onMouseLeave`** do not bubble. They propagate from the element being left to the one being entered.
- **`onScroll`** does not bubble. react.dev: all events propagate in React except `onScroll`, which only works on the JSX tag you attach it to.

React 17 also removed event pooling. In React 16 and earlier the event object was reused and its fields were cleared after the handler, so reading `e.target` inside a later state updater could crash unless you called `e.persist()`. Today the object is a normal object you can keep, and `e.persist()` does nothing.

## One listener per event, on the root

Since React 17, React attaches its listeners to the root DOM container your app is rendered into, the element you pass to `createRoot`, instead of to `document`. The React 17 release post explains the reason: several React versions, or React and other code, can then live on one page without their events interfering.

For most event types React listens twice on that root: once in the capture phase and once in the bubble phase. When a native event passes the root on its way down, React runs your `onClickCapture` handlers; when it passes the root on its way back up, React runs your `onClick` handlers. A click on a button inside `<div onClickCapture onClick>` therefore runs in this order, which the example prints:

```mermaid
sequenceDiagram
    participant D as document
    participant R as div#root (React's listeners)
    participant B as button
    Note over D,B: capture phase, travelling down
    D->>D: native capture listener on document
    D->>R: event reaches the root
    R->>R: React runs onClickCapture handlers (div)
    R->>B: event reaches the target
    B->>B: native listener on the button
    Note over D,B: bubble phase, travelling up
    B->>R: event reaches the root
    R->>R: React runs onClick handlers (button, then div)
    R->>D: event reaches document
    D->>D: native bubble listener on document
```

Three consequences follow, and the React 17 post describes the last one directly:

- **Native listeners inside the root run before React's bubble handlers.** A listener added with `addEventListener` on the button runs before the button's own `onClick`, because React only sees the event once it has bubbled up to the root.
- **`onClickCapture` runs before native capture listeners below the root**, for the same reason in the other direction. react.dev describes the three phases from React's point of view: down through all `onClickCapture` handlers, the clicked element's `onClick`, then up through all `onClick` handlers.
- **`e.stopPropagation()` in a React handler stops the native event at the root.** It skips the remaining React handlers and also prevents the native event from reaching `document` or `window`. A listener on `document` that expects every click no longer sees that one. The React 17 post suggests listening in the capture phase (`{ capture: true }`) if you need every click.

## Propagation follows the React tree

React does not decide which handlers to run by looking at DOM ancestors. It starts from the component that rendered the target DOM node and walks up the React tree, collecting the matching handlers. Usually the two trees have the same shape, so you do not notice.

Portals are where they differ. react.dev's `createPortal` page states that events from portals propagate according to the React tree rather than the DOM tree. A button rendered with `createPortal(..., document.body)` sits outside the root in the DOM, but a click on it still runs `onClick` on its React parents. If that surprises a parent, for example a card whose `onClick` opens a page and which now reacts to clicks inside its modal, react.dev suggests stopping propagation inside the portal or moving the portal up the React tree.

Because a portal's DOM container can sit outside the root, React 19.3 also adds its listeners to that container when the portal mounts (see the internals below).

## Event priority decides when the update renders

Inside one event, React batches every state update into one render ([chapter 4](04-state-updates-and-batching.md)). What differs between events is *when* that render happens. Part of this is documented: react.dev's `useEffect` page notes that if an update was caused by an interaction such as a click, React may run the effect before the browser paints, so that the result can be observed by the event system ([chapter 6](06-effects-lifecycle.md)). And `flushSync` is the public way to force React to apply the updates inside a callback before it returns, for example before reading the DOM or before a browser API such as printing.

The rest of this section is internal: how React picks a priority for each event. The example makes it visible.

```mermaid
flowchart TD
    E["Native event reaches React's root listener"] --> T{"Event type"}
    T -- "click, keydown, input,<br/>pointerdown, focusin, submit ..." --> DS["Discrete: SyncLane"]
    T -- "pointermove, scroll, wheel,<br/>mouseover, dragover ..." --> CO["Continuous: InputContinuousLane"]
    T -- "anything else" --> DF["Default: DefaultLane"]
    DS --> MT["Rendered and committed in a microtask<br/>right after the event's listeners"]
    CO --> UB["Rendered in a Scheduler task<br/>at user-blocking priority"]
    DF --> NT["Rendered in a Scheduler task<br/>at normal priority"]
    ST["setState inside startTransition"] --> TL["Transition lane: rendered in the background,<br/>interruptible (chapter 8)"]
```

The practical meaning: after a click, a keystroke or a submit, the UI is updated before the browser handles the next event, so input never acts on a stale screen. A stream of pointer moves or scroll events produces updates that can wait for their own task and be rendered in it. None of this changes how you write handlers; it is why discrete interactions feel synchronous even though React batches them.

## Under the hood: from native event to your handler

> **This section describes private implementation details**, checked against `react-dom` 19.3.1 by reading the source at the [`v19.3.1` tag](https://github.com/facebook/react/tree/v19.3.1). Function names, event lists and priorities can change in any release. The public behaviour above is what your code should rely on. Fibers and lanes are introduced in [chapter 3](03-fiber-and-work-loop.md).

### Listening

`createRoot` calls [`listenToAllSupportedEvents`](https://github.com/facebook/react/blob/v19.3.1/packages/react-dom-bindings/src/events/DOMPluginEventSystem.js#L432-L459) on the container ([`ReactDOMRoot.js` L254-L258](https://github.com/facebook/react/blob/v19.3.1/packages/react-dom/src/client/ReactDOMRoot.js#L254-L258)), and a portal does the same for its container when it mounts ([`preparePortalMount`](https://github.com/facebook/react/blob/v19.3.1/packages/react-dom-bindings/src/client/ReactFiberConfigDOM.js#L845-L847)). For every event React supports it adds a capture listener and, unless the event is in [`nonDelegatedEvents`](https://github.com/facebook/react/blob/v19.3.1/packages/react-dom-bindings/src/events/DOMPluginEventSystem.js#L233-L250), a bubble listener. That set holds events that do not bubble reliably in the DOM, such as `scroll`, `load`, `toggle` and media events; for those React attaches a listener to the element itself. `selectionchange` is the one event React listens to on `document`.

Each listener is wrapped according to the event's priority ([`createEventListenerWrapperWithPriority`, L94-L119](https://github.com/facebook/react/blob/v19.3.1/packages/react-dom-bindings/src/events/ReactDOMEventListener.js#L94-L119)), using the table in [`getEventPriority`, L312-L416](https://github.com/facebook/react/blob/v19.3.1/packages/react-dom-bindings/src/events/ReactDOMEventListener.js#L312-L416). On browsers that support passive listeners, React registers its root listeners for `touchstart`, `touchmove` and `wheel` as passive ([`DOMPluginEventSystem.js` L473-L490](https://github.com/facebook/react/blob/v19.3.1/packages/react-dom-bindings/src/events/DOMPluginEventSystem.js#L473-L490)), so calling `e.preventDefault()` in `onWheel` or `onTouchMove` does not stop scrolling. A native listener added with `{ passive: false }` through a ref can.

### Dispatching

```mermaid
flowchart TD
    N["Native click at div#root"] --> P["dispatchDiscreteEvent:<br/>set update priority to Discrete"]
    P --> F["Find the fiber for the DOM target<br/>(getClosestInstanceFromNode)"]
    F --> W["Walk up through return pointers.<br/>On each host fiber, read onClick<br/>from its current props"]
    W --> Q["Listener list: button, div, ...<br/>one synthetic event for all of them"]
    Q --> X["Call them in order, inside batchedUpdates.<br/>Stop when isPropagationStopped()"]
    X --> S["Updates got SyncLane,<br/>a microtask renders and commits them"]
```

1. The discrete wrapper, [`dispatchDiscreteEvent`](https://github.com/facebook/react/blob/v19.3.1/packages/react-dom-bindings/src/events/ReactDOMEventListener.js#L121-L137), sets the current update priority to `DiscreteEventPriority` for the duration of the dispatch. The priorities are lanes: discrete is `SyncLane`, continuous is `InputContinuousLane`, default is `DefaultLane` ([`ReactEventPriorities.js` L24-L28](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactEventPriorities.js#L24-L28)).
2. React finds the fiber of the DOM target. Every DOM node React creates stores a pointer to its fiber and to its current props; [`getClosestInstanceFromNode`](https://github.com/facebook/react/blob/v19.3.1/packages/react-dom-bindings/src/client/ReactDOMComponentTree.js#L136-L223) reads it, walking up the DOM if the target is not a React node.
3. [`accumulateSinglePhaseListeners`](https://github.com/facebook/react/blob/v19.3.1/packages/react-dom-bindings/src/events/DOMPluginEventSystem.js#L717-L829) walks from that fiber up through `return` pointers. On every host component fiber (a `<div>`, a `<button>`) it reads `onClick`, or `onClickCapture` in the capture phase, from the props stored on the DOM node ([`getListener`](https://github.com/facebook/react/blob/v19.3.1/packages/react-dom-bindings/src/events/getListener.js#L51-L78), which also skips mouse handlers on disabled form controls). Because the walk uses fibers, it goes from a portal's content to the portal's React parent, not to `document.body`. For `scroll` it stops after the target ([`SimpleEventPlugin.js` L203-L213](https://github.com/facebook/react/blob/v19.3.1/packages/react-dom-bindings/src/events/plugins/SimpleEventPlugin.js#L203-L213)), which is why `onScroll` does not bubble.
4. React creates one synthetic event ([`SyntheticEvent.js` L46-L83](https://github.com/facebook/react/blob/v19.3.1/packages/react-dom-bindings/src/events/SyntheticEvent.js#L46-L83)) and calls the listeners in order inside `batchedUpdates` ([`DOMPluginEventSystem.js` L694-L702](https://github.com/facebook/react/blob/v19.3.1/packages/react-dom-bindings/src/events/DOMPluginEventSystem.js#L694-L702)): target first in the bubble phase, root first in the capture phase. Before moving to the next element it checks `isPropagationStopped()` ([`processDispatchQueueItemsInOrder`, L266-L311](https://github.com/facebook/react/blob/v19.3.1/packages/react-dom-bindings/src/events/DOMPluginEventSystem.js#L266-L311)). The synthetic `stopPropagation` also calls the native one ([L105-L124](https://github.com/facebook/react/blob/v19.3.1/packages/react-dom-bindings/src/events/SyntheticEvent.js#L105-L124)), which is what stops the event at the root. `persist` is an empty function ([L131-L133](https://github.com/facebook/react/blob/v19.3.1/packages/react-dom-bindings/src/events/SyntheticEvent.js#L131-L133)).

Some React events are produced by separate plugins that run when the native event bubbles to the root and emulate the capture phase for their handlers ([`DOMPluginEventSystem.js` L126-L191](https://github.com/facebook/react/blob/v19.3.1/packages/react-dom-bindings/src/events/DOMPluginEventSystem.js#L126-L191)). `onChange`, for example, is produced by a plugin that listens to `input` and related events, and `onFocus` is registered on `focusin` ([`DOMEventProperties.js` L142-L143](https://github.com/facebook/react/blob/v19.3.1/packages/react-dom-bindings/src/events/DOMEventProperties.js#L142-L143)).

### Scheduling the render

When a handler calls `setState`, [`requestUpdateLane`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberWorkLoop.js#L812-L868) gives the update a transition lane if it is inside `startTransition`, and otherwise the current update priority. If no React dispatch set one, for example in a native listener added with `addEventListener`, [`resolveUpdatePriority`](https://github.com/facebook/react/blob/v19.3.1/packages/react-dom-bindings/src/client/ReactDOMUpdatePriority.js#L35-L45) looks at `window.event` and uses the same priority table, so a native click listener also produces a discrete update. With no current event, the update gets the default priority.

Every update makes sure a microtask is queued to process the roots ([`ensureRootIsScheduled`, L116-L152](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberRootScheduler.js#L116-L152) and [`scheduleImmediateRootScheduleTask`, L650-L696](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberRootScheduler.js#L650-L696)). In that microtask, a root whose next lanes include `SyncLane` gets no separate task ([L442-L456](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberRootScheduler.js#L442-L456)): the sync work is rendered and committed at the end of the same microtask ([L334-L341](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberRootScheduler.js#L334-L341)). Other lanes get a Scheduler task: user-blocking priority for continuous updates, normal priority for default ones ([L480-L498](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberRootScheduler.js#L480-L498)).

That is the timing the example prints. After a click, a microtask you queue right after `setState` runs after React's microtask, so it already sees the committed DOM. After a pointer move, it still sees the old DOM, and the commit follows in a later task.

Handlers usually update React state. When the state lives outside React instead, in a store that components subscribe to, a change can arrive while a transition is rendering. [Chapter 11](11-external-stores-and-tearing.md) covers what can go wrong then and how `useSyncExternalStore` prevents it.

## Run it

Example: [`examples/10-event-system`](https://github.com/invincible2511/react-internals-visual-guide/tree/main/examples/10-event-system)

```bash
cd examples
npm install
npm run dev -w 10-event-system
```

Three demos, each with a log on the page and in the console. The first clicks a button that has a native listener, React `onClick` handlers on itself and its parent, and listeners on `document`, and prints the order from the first diagram; it also shows that `e.nativeEvent.currentTarget` is `div#root` while `e.currentTarget` is the button. A checkbox adds `e.stopPropagation()`. The second renders a button into `document.body` with a portal and shows its parent's `onClick` running. The third updates a counter from a click, from a click with `flushSync`, and from a pointer move, and prints what the DOM shows right after `setState`, in a microtask, and when React commits.

## Common misconceptions

- **"React adds a listener to every element with an onClick."** It adds one listener per event type and phase to the root container, and finds your handlers through the React tree. Only for events that do not bubble reliably, such as `scroll` and media events, does React also listen on the element itself.
- **"React's handlers run where you declared them, so they fire before outer native listeners."** They run when the native event reaches the root. Native listeners on elements inside the root run before your bubble-phase `onClick`.
- **"e.stopPropagation() only affects React handlers."** It also stops the native event at the root, so listeners on `document` and `window` in the bubble phase do not see it.
- **"Events bubble through the DOM, so a portal's clicks skip its React parents."** Portal events propagate through the React tree.
- **"I need e.persist() to use the event later."** Event pooling was removed in React 17. `e.persist()` does nothing.
- **"onChange is the browser's change event."** For inputs it fires on every keystroke, like the browser `input` event.
- **"setState inside a click handler re-renders immediately."** Updates are batched until the handlers finish and rendered after that. Use `flushSync` only if you need the DOM updated before the next line of your handler.

## Check yourself

<details markdown="1">
<summary>1. A button has <code>onClick</code> in JSX and a listener added with <code>addEventListener('click', ...)</code> in an effect. Which runs first?</summary>

The native listener. It runs when the event reaches the button; React's `onClick` runs when the event bubbles up to the root container.
</details>

<details markdown="1">
<summary>2. An analytics script listens with <code>document.addEventListener('click', ...)</code> and misses clicks on one component. Why, and how can the script see every click?</summary>

Something in that component calls `e.stopPropagation()`, which stops the native event at the root before it reaches `document`. Listening in the capture phase, with `{ capture: true }`, runs before the event reaches the root.
</details>

<details markdown="1">
<summary>3. A modal is rendered with <code>createPortal</code> into <code>document.body</code> from inside a card whose <code>onClick</code> navigates. Clicking inside the modal navigates. Why?</summary>

Portal events propagate according to the React tree, and the modal is a child of the card there. Stop propagation inside the portal, or render the portal from a component outside the card.
</details>

<details markdown="1">
<summary>4. Inside a click handler you call <code>setCount(c =&gt; c + 1)</code> and then read the count from the DOM on the next line. What do you see, and how can you read the updated DOM?</summary>

The old value: updates are batched until the handler finishes. Wrap the update in `flushSync` to have React commit it before the next line runs.
</details>

<details markdown="1">
<summary>5. In React 19.3, why is an update from a click committed before one from a pointer move would be?</summary>

`click` is a discrete event, so its updates get `SyncLane` and are rendered and committed in a microtask right after the event. `pointermove` is continuous and gets `InputContinuousLane`, which is rendered in a Scheduler task. This is an implementation detail.
</details>

## References

- react.dev: [Responding to events](https://react.dev/learn/responding-to-events), including [event propagation](https://react.dev/learn/responding-to-events#event-propagation), [stopping propagation](https://react.dev/learn/responding-to-events#stopping-propagation) and [capture phase events](https://react.dev/learn/responding-to-events#capture-phase-events)
- react.dev: [Common components, React event object](https://react.dev/reference/react-dom/components/common#react-event-object)
- react.dev: [`<input>`](https://react.dev/reference/react-dom/components/input), for `onChange`
- react.dev: [`createPortal` caveats](https://react.dev/reference/react-dom/createPortal#caveats)
- react.dev: [`flushSync`](https://react.dev/reference/react-dom/flushSync)
- react.dev: [`useEffect` caveats](https://react.dev/reference/react/useEffect#caveats), effects caused by an interaction
- React blog: [React v17.0 release candidate, changes to event delegation](https://legacy.reactjs.org/blog/2020/08/10/react-v17-rc.html#changes-to-event-delegation) and [no event pooling](https://legacy.reactjs.org/blog/2020/08/10/react-v17-rc.html#no-event-pooling)
- React source at v19.3.1: [`DOMPluginEventSystem.js`](https://github.com/facebook/react/blob/v19.3.1/packages/react-dom-bindings/src/events/DOMPluginEventSystem.js) (listening, dispatch), [`ReactDOMEventListener.js`](https://github.com/facebook/react/blob/v19.3.1/packages/react-dom-bindings/src/events/ReactDOMEventListener.js) (event priorities), [`SyntheticEvent.js`](https://github.com/facebook/react/blob/v19.3.1/packages/react-dom-bindings/src/events/SyntheticEvent.js), [`ReactFiberRootScheduler.js`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberRootScheduler.js) (when each lane renders)
