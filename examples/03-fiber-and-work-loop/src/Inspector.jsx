import { useState } from 'react';
import {
  getFiberRoot,
  objectLabel,
  printTree,
  traversalOrder,
} from './fiberInternals.js';

export default function Inspector({ container }) {
  const [snapshots, setSnapshots] = useState([]);

  // Reads internals in an event handler, after the demo root has committed.
  function takeSnapshot() {
    const fiberRoot = getFiberRoot(container);
    const current = fiberRoot.current;
    setSnapshots([
      {
        at: new Date().toLocaleTimeString(),
        currentLabel: objectLabel(current),
        alternateLabel: current.alternate ? objectLabel(current.alternate) : 'none yet',
        tree: printTree(current),
        order: traversalOrder(current).join('\n'),
      },
      ...snapshots,
    ].slice(0, 3));
  }

  return (
    <>
      <section>
        <h2>Inspector</h2>
        <p>
          Take a snapshot, press <em>Add item</em> in the demo, then take
          another. Compare the <code>obj</code> labels.
        </p>
        <button onClick={takeSnapshot}>Snapshot the demo&apos;s fiber tree</button>
        <p className="hint">
          This reads private React internals (see <code>fiberInternals.js</code>).
          It is a learning aid only and is tested against react-dom 19.3.
        </p>
      </section>
      {snapshots.map((s, i) => (
        <section key={s.at + i}>
          <h3>
            Snapshot at {s.at} {i === 0 ? '(latest)' : ''}
          </h3>
          <p>
            HostRoot on screen: <code>obj {s.currentLabel}</code>, its
            alternate: <code>obj {s.alternateLabel}</code>
          </p>
          <div className="row">
            <div>
              <h4>Tree (child / sibling / return)</h4>
              <pre>{s.tree}</pre>
            </div>
            <div>
              <h4>Visit order of a full render</h4>
              <pre>{s.order}</pre>
            </div>
          </div>
        </section>
      ))}
    </>
  );
}
