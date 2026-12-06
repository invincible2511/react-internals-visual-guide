import { StrictMode, useEffect, useLayoutEffect, useState } from 'react';

function Subscriber({ topic, label }) {
  const log = (msg) => console.log(`[${label}] ${msg}`);
  log(`render                 topic=${topic}`);

  useLayoutEffect(() => {
    log(`layout effect setup    topic=${topic}`);
    return () => log(`layout effect cleanup  topic=${topic}`);
  }, [topic]);

  useEffect(() => {
    log(`passive effect setup   topic=${topic}`);
    return () => log(`passive effect cleanup topic=${topic}`);
  }, [topic]);

  return (
    <p>
      Subscribed to <strong>{topic}</strong>
    </p>
  );
}

function Panel({ label, mounted, topic, tick }) {
  return (
    <section>
      <h2>{label}</h2>
      {mounted ? (
        <Subscriber label={label} topic={topic} tick={tick} />
      ) : (
        <p>(not mounted)</p>
      )}
    </section>
  );
}

const topics = ['news', 'sport', 'weather'];

export default function App() {
  const [mounted, setMounted] = useState(false);
  const [topicIndex, setTopicIndex] = useState(0);
  const [tick, setTick] = useState(0);
  const topic = topics[topicIndex];

  return (
    <>
      <h1>Effects lifecycle</h1>
      <p className="hint">
        Open the console and clear it before each step. Every line is prefixed
        with the panel it came from. The second panel is wrapped in{' '}
        <code>&lt;StrictMode&gt;</code>, which only changes behaviour in
        development (<code>npm run dev</code>).
      </p>
      <section>
        <button onClick={() => setMounted(!mounted)}>
          {mounted ? 'Unmount' : 'Mount'}
        </button>
        <button
          disabled={!mounted}
          onClick={() => setTopicIndex((topicIndex + 1) % topics.length)}
        >
          Change topic (a dependency)
        </button>
        <button disabled={!mounted} onClick={() => setTick(tick + 1)}>
          Re-render, same topic
        </button>
      </section>
      <div className="row">
        <Panel label="plain" mounted={mounted} topic={topic} tick={tick} />
        <StrictMode>
          <Panel label="strict" mounted={mounted} topic={topic} tick={tick} />
        </StrictMode>
      </div>
      <section>
        <h2>What to look for</h2>
        <ul>
          <li>
            Mount: render, then the layout effect, then the passive effect.
            The strict panel renders twice, then runs one extra setup and
            cleanup for each effect before the final setup.
          </li>
          <li>
            Change topic: the cleanups run with the <em>old</em> topic before
            the setups run with the new one.
          </li>
          <li>
            Re-render with the same topic: the component renders, but neither
            effect runs, because its dependency did not change.
          </li>
          <li>Unmount: only cleanups, one per effect.</li>
        </ul>
      </section>
    </>
  );
}
