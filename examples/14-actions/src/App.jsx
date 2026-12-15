import { useActionState, useOptimistic, useState, useTransition } from 'react';
import { useFormStatus } from 'react-dom';
import { log } from './log.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function Queue() {
  const [state, dispatch, isPending] = useActionState(async (prev, n) => {
    log(`queue: action ${n} starts, prev=${prev}`);
    await wait(200);
    log(`queue: action ${n} ends`);
    return prev + n;
  }, 0);
  return (
    <section>
      <h2>1. Actions run one at a time</h2>
      <button id="queue" onClick={() => startQueue(dispatch)}>Dispatch 1, 2, 3</button>
      <p>state: <b id="queue-state">{state}</b> pending: <b id="queue-pending">{String(isPending)}</b></p>
    </section>
  );
}

import { startTransition } from 'react';
function startQueue(dispatch) {
  startTransition(() => {
    dispatch(1);
    dispatch(2);
    dispatch(3);
  });
}

function Submit({ label }) {
  const { pending } = useFormStatus();
  log(`useFormStatus in child: pending=${pending}`);
  return <button id="child-submit" disabled={pending}>{label}</button>;
}

function Form() {
  const [msg, formAction, isPending] = useActionState(async (_prev, formData) => {
    await wait(200);
    return `saved "${formData.get('name')}"`;
  }, 'nothing saved');
  log(`Form render: isPending=${isPending}`);
  return (
    <section>
      <h2>2. A form action</h2>
      <form action={formAction}>
        <input id="name" name="name" defaultValue="" />
        <Submit label="Save" />
      </form>
      <p>result: <b id="form-result">{msg}</b></p>
    </section>
  );
}

function Optimistic() {
  const [items, action] = useActionState(async (prev, formData) => {
    await wait(300);
    const text = formData.get('text');
    return text.startsWith('fail') ? prev : [...prev, text];
  }, []);
  const [shown, addOptimistic] = useOptimistic(items, (cur, text) => [...cur, `${text} (sending)`]);
  return (
    <section>
      <h2>3. Optimistic updates</h2>
      <form action={(fd) => { addOptimistic(fd.get('text')); return action(fd); }}>
        <input id="text" name="text" />
        <button id="add">Add</button>
      </form>
      <ul id="items">{shown.map((t, i) => <li key={i}>{t}</li>)}</ul>
    </section>
  );
}

function AsyncTransition() {
  const [isPending, start] = useTransition();
  const [done, setDone] = useState(0);
  log(`AsyncTransition render: isPending=${isPending} done=${done}`);
  return (
    <section>
      <h2>4. An async transition</h2>
      <button id="async" onClick={() => start(async () => { await wait(300); start(() => setDone((d) => d + 1)); })}>
        Run
      </button>
      <p>pending: <b id="async-pending">{String(isPending)}</b> done: <b id="async-done">{done}</b></p>
    </section>
  );
}

export default function App() {
  return (
    <>
      <h1>Actions</h1>
      <Queue />
      <Form />
      <Optimistic />
      <AsyncTransition />
      <pre id="log" />
    </>
  );
}
