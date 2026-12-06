import { useState } from 'react';

let nextId = 4;
const initialTasks = [
  { id: 1, title: 'Write the outline' },
  { id: 2, title: 'Draw the diagram' },
  { id: 3, title: 'Review the draft' },
];

function TaskRow({ title }) {
  // The input is uncontrolled: its text lives in the DOM node that React
  // keeps (or replaces) for this row.
  return (
    <li>
      {title} <input placeholder="note" size={10} />
    </li>
  );
}

function KeyedLists() {
  const [tasks, setTasks] = useState(initialTasks);

  function addToTop() {
    setTasks([{ id: nextId, title: `New task ${nextId}` }, ...tasks]);
    nextId += 1;
  }

  return (
    <section>
      <h2>1. Keys decide which row is which</h2>
      <p>
        Type a different note next to each task in <em>both</em> lists, then
        add a task to the top.
      </p>
      <button onClick={addToTop}>Add a task to the top</button>
      <button onClick={() => setTasks([...tasks].reverse())}>Reverse</button>
      <div className="row">
        <div>
          <h3>key = array index</h3>
          <ul>
            {tasks.map((task, index) => (
              <TaskRow key={index} title={task.title} />
            ))}
          </ul>
        </div>
        <div>
          <h3>key = task.id</h3>
          <ul>
            {tasks.map((task) => (
              <TaskRow key={task.id} title={task.title} />
            ))}
          </ul>
        </div>
      </div>
      <p className="hint">
        With index keys, the first row is still "key 0", so React reuses its
        input and only updates the title text. Your notes stay in place while
        the titles move past them. With id keys, React moves the existing rows.
      </p>
    </section>
  );
}

function Counter() {
  const [count, setCount] = useState(0);
  return <button onClick={() => setCount(count + 1)}>Clicked {count} times</button>;
}

function TypeAtPosition() {
  const [useSection, setUseSection] = useState(false);
  const [highlight, setHighlight] = useState(false);
  const style = { outline: highlight ? '2px solid orange' : 'none' };

  return (
    <section>
      <h2>2. A different type at the same position resets state</h2>
      <p>Click the counter a few times, then try each checkbox.</p>
      {useSection ? (
        <section style={style}>
          <Counter />
        </section>
      ) : (
        <div style={style}>
          <Counter />
        </div>
      )}
      <label>
        <input
          type="checkbox"
          checked={highlight}
          onChange={(e) => setHighlight(e.target.checked)}
        />{' '}
        Change the wrapper's props (count is kept)
      </label>
      <br />
      <label>
        <input
          type="checkbox"
          checked={useSection}
          onChange={(e) => setUseSection(e.target.checked)}
        />{' '}
        Change the wrapper from div to section (count resets)
      </label>
    </section>
  );
}

const contacts = ['Asha', 'Ben', 'Chen'];

function DraftEditor({ to }) {
  const [draft, setDraft] = useState('');
  return (
    <p>
      To {to}:{' '}
      <input value={draft} onChange={(e) => setDraft(e.target.value)} />
    </p>
  );
}

function KeyAsReset() {
  const [to, setTo] = useState(contacts[0]);
  return (
    <section>
      <h2>3. A key can reset a component on purpose</h2>
      <p>Type a draft, then switch the contact.</p>
      {contacts.map((name) => (
        <button key={name} onClick={() => setTo(name)} disabled={name === to}>
          {name}
        </button>
      ))}
      <div className="row">
        <div>
          <h3>Without a key</h3>
          <DraftEditor to={to} />
        </div>
        <div>
          <h3>With key=&#123;to&#125;</h3>
          <DraftEditor key={to} to={to} />
        </div>
      </div>
      <p className="hint">
        Without a key, it is the same component at the same position, so the
        draft meant for one person stays when you switch to another. With a
        key, each contact gets a fresh editor.
      </p>
    </section>
  );
}

export default function App() {
  return (
    <>
      <h1>Reconciliation and keys</h1>
      <KeyedLists />
      <TypeAtPosition />
      <KeyAsReset />
    </>
  );
}
