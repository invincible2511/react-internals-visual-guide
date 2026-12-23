import { useEffect, useEffectEvent, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';

// A fake chat connection. Every open connection receives each message.
const open = new Set();
const log = (panel, line) => {
  document.getElementById(panel + '-log').textContent += line + '\n';
};
function connect(panel, room, onMessage) {
  log(panel, 'connect ' + room);
  open.add(onMessage);
  return () => {
    log(panel, 'disconnect ' + room);
    open.delete(onMessage);
  };
}

function StaleEffect({ room, theme }) {
  useEffect(() => {
    return connect('stale', room, () => log('stale', 'message shown in ' + theme));
    // theme is read but left out of the dependencies
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room]);
  return null;
}

function Reconnecting({ room, theme }) {
  useEffect(() => {
    return connect('deps', room, () => log('deps', 'message shown in ' + theme));
  }, [room, theme]);
  return null;
}

function WithEffectEvent({ room, theme }) {
  const onMessage = useEffectEvent(() => log('event', 'message shown in ' + theme));
  useEffect(() => {
    return connect('event', room, onMessage);
  }, [room]);
  return null;
}

function App() {
  const [room, setRoom] = useState('general');
  const [theme, setTheme] = useState('light');
  return (
    <>
      <label>Room <select id="room" value={room} onChange={(e) => setRoom(e.target.value)}>
        <option>general</option><option>random</option>
      </select></label>
      {' '}
      <label>Theme <select id="theme" value={theme} onChange={(e) => setTheme(e.target.value)}>
        <option>light</option><option>dark</option>
      </select></label>
      {' '}
      <button id="send" onClick={() => open.forEach((fn) => fn())}>Receive a message</button>
      <StaleEffect room={room} theme={theme} />
      <Reconnecting room={room} theme={theme} />
      <WithEffectEvent room={room} theme={theme} />
    </>
  );
}

createRoot(document.getElementById('root')).render(<App />);
