import { Activity, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';

const logEl = document.getElementById('log');
const log = (line) => { logEl.textContent += line + '\n'; };

function Panel({ name }) {
  const [text, setText] = useState('');
  const [count, setCount] = useState(0);

  useEffect(() => {
    log(name + ': effect ran');
    return () => log(name + ': effect cleaned up');
  }, [name]);

  return (
    <div id={name}>
      <input aria-label={name + ' input'} value={text} onChange={(e) => setText(e.target.value)} />
      <button onClick={() => setCount(count + 1)}>{name} count: <span className="count">{count}</span></button>
    </div>
  );
}

function App() {
  const [show, setShow] = useState(true);
  return (
    <>
      <button id="toggle" onClick={() => setShow(!show)}>{show ? 'Hide' : 'Show'} all panels</button>
      <section>
        <h3>Activity</h3>
        <Activity mode={show ? 'visible' : 'hidden'}><Panel name="activity" /></Activity>
      </section>
      <section>
        <h3>Conditional rendering</h3>
        {show && <Panel name="conditional" />}
      </section>
      <section>
        <h3>CSS hiding</h3>
        <div style={{ display: show ? 'block' : 'none' }}><Panel name="css" /></div>
      </section>
    </>
  );
}

createRoot(document.getElementById('root')).render(<App />);
