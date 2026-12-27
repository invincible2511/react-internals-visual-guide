---
title: Actions in React 19 - async transitions, useActionState, useFormStatus and useOptimistic
description: How Actions work on the client in React 19, including async transitions, the form action prop, useActionState, useFormStatus, useOptimistic, pending state and the order in which actions run.
---

# Actions: async transitions, forms and optimistic updates in React 19

> [!TIP]
> **In one minute**
>
> - In React 19, an Action is an async function that runs inside a transition. React tracks it from start to finish.
> - While it runs, the old UI stays on screen and one pending flag covers every `await`. The result and the end of pending arrive together.
> - Hooks build on it: `useActionState` holds the result, `useFormStatus` reads the parent form, and `useOptimistic` shows a guess until the Action ends.
> - Several dispatches to one `useActionState` run one at a time, in order. To show an error inline, return it as state instead of throwing it.

Before React 19, a form submit meant a handler, a few `useState` calls for pending and error state, and care about double submits. React 19 builds that into one idea: an Action is an async function that you run inside a transition. React tracks it from start to finish, so it can report one pending state, keep the old UI on screen, and update everything together when the work is done. This chapter covers the pieces on the client: async transitions, the form `action` prop, `useActionState`, `useFormStatus` and `useOptimistic`, and what React guarantees about pending state and ordering.

## What you can rely on

react.dev documents these points:

- **An Action is a function run inside a transition.** The [`useTransition` reference](https://react.dev/reference/react/useTransition#perform-non-blocking-updates-with-actions) says the function passed to `startTransition` may be async, and `isPending` stays `true` until it settles. The [React 19 announcement](https://react.dev/blog/2024/12/05/react-19#actions) calls these async transitions "Actions".
- **State updates after an `await` need their own `startTransition`.** The same reference notes that React loses the transition context across the `await`, so wrap later updates again.
- **A function passed to a form's `action` prop is called on submit** with a `FormData`. React [resets uncontrolled fields](https://react.dev/reference/react-dom/components/form#handling-form-submission-with-a-client-side-function) after a successful function action.
- **[`useActionState`](https://react.dev/reference/react/useActionState)** takes `(action, initialState)` and returns `[state, dispatchAction, isPending]`. Your action receives the previous state first, then what you dispatched. Whatever it returns becomes the next state. When you dispatch several times, the actions are queued and run in order.
- **[`useFormStatus`](https://react.dev/reference/react-dom/hooks/useFormStatus)** returns `{ pending, data, method, action }` for the parent `<form>`. It only reads a form that renders it, so it must be called in a child component, not in the component that renders the form.
- **[`useOptimistic`](https://react.dev/reference/react/useOptimistic)** takes the real state and a reducer, and returns the value to show plus a function that adds an optimistic update. The update lasts only while the Action runs. When it ends, React shows the real state again, whether it changed or not.

```jsx
const [state, formAction, isPending] = useActionState(
  async (prev, formData) => save(prev, formData),
  initialState,
);
return <form action={formAction}>...</form>;
```

## How an Action flows

```mermaid
flowchart TD
    S["Submit, or dispatch<br/>inside a transition"] --> P["isPending = true,<br/>old UI stays"]
    P --> A["Your async function runs"]
    A --> O["useOptimistic value<br/>shown meanwhile"]
    A --> D{"Settled?"}
    D -->|"Returned"| R["New state committed,<br/>optimistic value dropped,<br/>isPending = false"]
    D -->|"Threw"| E["Nearest error boundary,<br/>optimistic value dropped"]
```

A thrown error in an Action goes to the nearest error boundary ([chapter 13](13-error-boundaries.md)). If you want to show the error inline, return it as state instead of throwing.

## Pending state and ordering

One pending flag covers the whole Action, including every `await` in it. `isPending` from `useTransition` and from `useActionState`, and `pending` from `useFormStatus`, go back to `false` in the same commit as the result.

Ordering is the part that surprises people. Dispatches to one `useActionState` do not run in parallel. If you dispatch 1, 2 and 3 in one transition, action 2 starts only after action 1 settles, and it receives the state that action 1 returned as `prev`. That keeps state updates consistent without locks, at the cost of latency: three 200 ms actions take 600 ms. Different `useActionState` hooks do not wait for each other.

Because the old UI stays up while pending, there is no loading flash for fast results. Show feedback with `isPending`, with `useFormStatus` in a child of the form, or with `useOptimistic` when you can predict the result.

## Under the hood: where React does this

> **This section describes private implementation details**, read in the source at the [`v19.3.1` tag](https://github.com/facebook/react/tree/v19.3.1). Names and structure can change in any release. Transitions are introduced in [chapter 8](08-suspense-and-transitions.md).

**Async transitions.** [`startTransition`](https://github.com/facebook/react/blob/v19.3.1/packages/react/src/ReactStartTransition.js) in `react` runs your callback, and if it returns a thenable it hands it to the reconciler's async action machinery in [`ReactFiberAsyncAction.js`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberAsyncAction.js). That file counts in-flight actions and holds back the commit of the transition lanes until the count reaches zero, which is why pending state ends together with the result.

**Action queue.** `useActionState` is implemented in [`ReactFiberHooks.js`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberHooks.js) (search for `dispatchActionState`). Each dispatch is appended to a queue on the hook. When the running action settles, the next entry runs with the settled state as its `prev`. That is the ordering you see in the example log.

**Form actions.** React DOM intercepts the submit event in the form-action plugin under [`events/plugins`](https://github.com/facebook/react/tree/v19.3.1/packages/react-dom-bindings/src/events/plugins), calls `preventDefault`, builds the `FormData`, and runs your function inside a transition. `useFormStatus` reads a value that the form's host component provides ([`ReactFiberHostContext.js`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberHostContext.js)), which is why it only sees a parent form.

**Optimistic state.** `useOptimistic` keeps its pending updates apart from the real state in `ReactFiberHooks.js`. They are applied on top of the current real state at each render, and dropped when the transition that scheduled them finishes.

## Run it

Example: [`examples/14-actions`](https://github.com/invincible2511/react-internals-visual-guide/tree/main/examples/14-actions)

```bash
cd examples
npm install
npm run dev -w 14-actions
```

Four sections with a shared log. **1.** One button dispatches 1, 2 and 3 to a `useActionState`. The log shows each action starting only after the previous one ends, with `prev` 0, 1, then 3, and the final state is 6. **2.** A form whose input is uncontrolled: while the action runs, the submit button in the child component sees `pending=true` and is disabled, the form component sees `isPending=true`, and when it finishes the input is cleared and the result shown. **3.** An optimistic list: the new item appears immediately marked `(sending)`, then becomes the real item. Type a value starting with `fail` and the action adds nothing, so the optimistic item disappears. **4.** An async transition: `isPending` is `true` for the whole `await`, then a second `startTransition` applies the update and pending ends in the same render. The behaviour described here was checked in a production build.

Next: [chapter 15](15-hydration.md) covers hydration, which attaches React to server-rendered HTML.

## Common misconceptions

- **"`useFormStatus` works in the component that renders the form."** It only reads the parent form, so use it in a child.
- **"Dispatches to `useActionState` run in parallel."** They run one at a time, in dispatch order.
- **"An optimistic value is saved state."** It exists only while the Action runs. Return the real state from the action.
- **"Form actions need `preventDefault`."** React handles the submit and calls your function.
- **"A thrown error shows up in the returned state."** It goes to an error boundary. Return the error as state to show it inline.

## Check yourself

<details markdown="1">
<summary>1. You dispatch actions 1, 2 and 3 to one useActionState in one transition. What is <code>prev</code> in action 3?</summary>

The state returned by action 2. Actions run in order and each receives the previous result.
</details>

<details markdown="1">
<summary>2. Why would useFormStatus never show pending in the component that renders the form?</summary>

The hook reads the nearest parent form, and that component has none above it. Move the reader into a child component.
</details>

<details markdown="1">
<summary>3. An optimistic item is added and the action returns the old state. What does the user see after it finishes?</summary>

The item disappears. The optimistic value is dropped when the Action ends and the real state is shown.
</details>

<details markdown="1">
<summary>4. Why wrap a state update after <code>await</code> in another startTransition?</summary>

React loses the transition context across the `await`, so an unwrapped update would be urgent.
</details>

<details markdown="1">
<summary>5. Is the action queue API public?</summary>

No. The queue lives in `ReactFiberHooks.js` and may change. Only the ordering behaviour is documented.
</details>

## References

- react.dev: [`useTransition`](https://react.dev/reference/react/useTransition), [`useActionState`](https://react.dev/reference/react/useActionState), [`useOptimistic`](https://react.dev/reference/react/useOptimistic), [`useFormStatus`](https://react.dev/reference/react-dom/hooks/useFormStatus), [`<form>`](https://react.dev/reference/react-dom/components/form)
- React blog: [React 19, Actions](https://react.dev/blog/2024/12/05/react-19#actions)
- React source at v19.3.1: [`ReactFiberAsyncAction.js`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberAsyncAction.js), [`ReactFiberHooks.js`](https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberHooks.js), [`ReactStartTransition.js`](https://github.com/facebook/react/blob/v19.3.1/packages/react/src/ReactStartTransition.js)
