import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';

// A log written straight to a <pre>, not kept in state, so logging never
// causes a render and cannot change the order being observed.
function useLog() {
  const output = useRef(null);
  const log = useCallback((line) => {
    console.log(line);
    output.current.textContent += line + '\n';
  }, []);
  const clear = useCallback(() => {
    output.current.textContent = '';
  }, []);
  return [output, log, clear];
}

function describe(node) {
  if (node === document) return 'document';
  return node.tagName.toLowerCase() + (node.id ? '#' + node.id : '');
}

// 1. Where React listens, and in what order handlers run

function OrderDemo() {
  const [output, log, clear] = useLog();
  const [stop, setStop] = useState(false);
  const button = useRef(null);

  // Plain DOM listeners, for comparison with React's handlers. The document
  // listeners hear every click on the page, so they only log this button.
  useEffect(() => {
    const el = button.current;
    function onDocumentCapture(e) {
      if (e.target !== el) return;
      clear();
      log('native  document listener, capture phase');
    }
    function onButton() {
      log('native  <button> listener');
    }
    function onDocumentBubble(e) {
      if (e.target !== el) return;
      log('native  document listener, bubble phase');
    }
    document.addEventListener('click', onDocumentCapture, true);
    el.addEventListener('click', onButton);
    document.addEventListener('click', onDocumentBubble);
    return () => {
      document.removeEventListener('click', onDocumentCapture, true);
      el.removeEventListener('click', onButton);
      document.removeEventListener('click', onDocumentBubble);
    };
  }, [log, clear]);

  return (
    <section>
      <h2>1. React handles events at the root</h2>
      <div
        onClickCapture={() => log('React   <div> onClickCapture')}
        onClick={() => log('React   <div> onClick')}
      >
        <button
          ref={button}
          onClick={(e) => {
            log(
              'React   <button> onClick: e.currentTarget is ' +
                describe(e.currentTarget) +
                ', e.nativeEvent.currentTarget is ' +
                describe(e.nativeEvent.currentTarget),
            );
            if (stop) {
              e.stopPropagation();
              log('        e.stopPropagation() called');
            }
          }}
        >
          Click me
        </button>
      </div>
      <label>
        <input
          type="checkbox"
          checked={stop}
          onChange={(e) => setStop(e.target.checked)}
        />{' '}
        Call <code>e.stopPropagation()</code> in the button's onClick
      </label>
      <pre ref={output} />
      <p className="hint">
        React's handlers run when the native event reaches the root container,{' '}
        <code>div#root</code>: capture handlers on the way down, before the
        event reaches the button, and bubble handlers on the way up, after the
        button's own native listener. With the box checked,{' '}
        <code>e.stopPropagation()</code> skips the <code>&lt;div&gt;</code>'s{' '}
        <code>onClick</code> and also stops the native event at the root, so
        the document's bubble listener never runs. The native listener on the
        button already ran.
      </p>
    </section>
  );
}

// 2. Portals propagate through the React tree

function PortalDemo() {
  const [output, log, clear] = useLog();
  const [clicks, setClicks] = useState(0);
  const box = useRef(null);

  return (
    <section>
      <h2>2. Portals bubble through the React tree</h2>
      <div
        ref={box}
        className="box"
        onClick={(e) => {
          clear();
          setClicks((c) => c + 1);
          log(
            '<div> onClick ran. In the DOM, is the target inside this div? ' +
              box.current.contains(e.target),
          );
        }}
      >
        Clicks this div's onClick has seen: {clicks}
        {createPortal(
          <button className="portal-button">
            A button portaled into document.body
          </button>,
          document.body,
        )}
      </div>
      <pre ref={output} />
      <p className="hint">
        The button in the bottom right corner is rendered by a portal into{' '}
        <code>document.body</code>, outside <code>div#root</code>. In the React
        tree it is a child of the div above, so clicking it runs the div's{' '}
        <code>onClick</code>, even though the div does not contain it in the
        DOM.
      </p>
    </section>
  );
}

// 3. When the DOM is updated after an event

function TimingDemo() {
  const [output, log, clear] = useLog();
  const [count, setCount] = useState(0);
  const shown = useRef(null);
  const waitingForMove = useRef(true);

  useLayoutEffect(() => {
    if (count > 0) log('  [commit] the DOM now shows ' + count);
  }, [count, log]);

  function check() {
    log('  right after the set call: the DOM shows ' + shown.current.textContent);
    queueMicrotask(() =>
      log('  in a microtask queued after it: the DOM shows ' + shown.current.textContent),
    );
  }

  return (
    <section>
      <h2>3. Discrete and continuous events</h2>
      <p>
        Count: <strong ref={shown}>{count}</strong>
      </p>
      <button
        onClick={() => {
          clear();
          log('click');
          setCount((c) => c + 1);
          check();
        }}
      >
        setCount on click
      </button>
      <button
        onClick={() => {
          clear();
          log('click, update wrapped in flushSync');
          flushSync(() => setCount((c) => c + 1));
          check();
        }}
      >
        flushSync(setCount) on click
      </button>
      <div
        className="box move"
        onPointerLeave={() => {
          waitingForMove.current = true;
        }}
        onPointerMove={() => {
          if (!waitingForMove.current) return;
          waitingForMove.current = false;
          clear();
          log('pointermove');
          setCount((c) => c + 1);
          check();
        }}
      >
        Move the pointer into this box. Only the first move after entering
        updates the count.
      </div>
      <pre ref={output} />
      <p className="hint">
        A click is a discrete event. The update is rendered and committed in a
        microtask right after React's handlers, so a microtask queued after the
        set call already sees the new DOM. <code>flushSync</code> commits
        before it returns. A pointer move is a continuous event: its update is
        rendered in a separate task, so the commit line comes last. The
        microtask timing is a React 19.3 implementation detail, shown here
        only to make priorities visible.
      </p>
    </section>
  );
}

export default function App() {
  return (
    <>
      <h1>Event system</h1>
      <OrderDemo />
      <PortalDemo />
      <TimingDemo />
    </>
  );
}
