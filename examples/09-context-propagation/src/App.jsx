import {
  createContext,
  memo,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

// Shows how many times the calling component has rendered and committed.
// The number is written straight to the DOM in a layout effect, so showing
// it never causes another render.
function useRenderCount() {
  const count = useRef(0);
  const output = useRef(null);
  useLayoutEffect(() => {
    count.current += 1;
    output.current.textContent = String(count.current);
  });
  return output;
}

// Logs every call of a component function. React can call a component,
// find that nothing it uses changed, and bail out without committing, so
// the console can show a call that the Renders column does not count.
function logCall(name) {
  console.log(`[call] ${name}`);
}

function Row({ name, note }) {
  const output = useRenderCount();
  return (
    <tr>
      <td>
        <code>{name}</code>
      </td>
      <td>{note}</td>
      <td>
        <strong ref={output} />
      </td>
    </tr>
  );
}

function Table({ children }) {
  return (
    <table>
      <thead>
        <tr>
          <th align="left">Component</th>
          <th align="left">What it does</th>
          <th align="left">Renders</th>
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  );
}

// 1. Who re-renders when the provider's value changes

const ThemeContext = createContext('light');

// The provider owns the state and renders the tree it was given as
// children. Changing the theme re-renders ThemeProvider, but the children
// elements were created by App, so they are the same objects as last time.
function ThemeProvider({ children }) {
  const [theme, setTheme] = useState('light');
  return (
    <section>
      <h2>1. Only readers re-render</h2>
      <button onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>
        Theme: {theme}
      </button>
      <ThemeContext value={theme}>
        <Table>
          <Row name="ThemeProvider" note="owns the state, renders the provider" />
          {children}
        </Table>
      </ThemeContext>
      <p className="hint">
        Toggle the theme. Only the two components that read{' '}
        <code>ThemeContext</code> re-render, including the one wrapped in{' '}
        <code>memo</code>. <code>Layout</code> and <code>Sidebar</code> sit
        between the provider and the readers and are skipped.{' '}
        <code>Footer</code> reads a nested provider whose value never changes,
        so its count stays at 1. The console shows that React 19.3 still
        calls <code>Footer</code> to check, then bails out without committing.
      </p>
    </section>
  );
}

function Layout() {
  logCall('Layout');
  return (
    <>
      <Row name="Layout" note="no context, between provider and readers" />
      <Sidebar />
      <Header />
      <MemoBadge />
      <ThemeContext value="contrast">
        <Footer />
      </ThemeContext>
    </>
  );
}

function Sidebar() {
  logCall('Sidebar');
  return <Row name="Sidebar" note="no context" />;
}

function Header() {
  logCall('Header');
  const theme = useContext(ThemeContext);
  return <Row name="Header" note={`useContext(ThemeContext) = ${theme}`} />;
}

const MemoBadge = memo(function MemoBadge() {
  logCall('MemoBadge');
  const theme = useContext(ThemeContext);
  return <Row name="MemoBadge" note={`memo, useContext(ThemeContext) = ${theme}`} />;
});

function Footer() {
  logCall('Footer');
  const theme = useContext(ThemeContext);
  return (
    <Row name="Footer" note={`under a nested provider, value = ${theme}`} />
  );
}

// 2. A new value object on every render

const CounterContext = createContext(null);

function CounterProvider({ children }) {
  const [text, setText] = useState('');
  const [count, setCount] = useState(0);
  const [stable, setStable] = useState(false);

  const increment = useCallback(() => setCount((c) => c + 1), []);
  const memoValue = useMemo(() => ({ count, increment }), [count, increment]);
  const value = stable ? memoValue : { count, increment };

  return (
    <section>
      <h2>2. The value is compared with Object.is</h2>
      <label>
        <input
          type="checkbox"
          checked={stable}
          onChange={(e) => setStable(e.target.checked)}
        />{' '}
        Keep the value stable with useMemo
      </label>
      <p>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="type here"
        />{' '}
        <button onClick={increment}>count + 1</button>
      </p>
      <CounterContext value={value}>
        <Table>
          <Row name="CounterProvider" note="owns text and count" />
          {children}
        </Table>
      </CounterContext>
      <p className="hint">
        Typing re-renders <code>CounterProvider</code> only. With the box
        unchecked, the value is a new object each time, so both readers
        re-render on every keystroke. Checked, the value keeps its identity
        until <code>count</code> changes (toggling the box itself re-renders
        them once, because the value switches to another object). Clicking <code>count + 1</code>{' '}
        re-renders <code>IncrementReader</code> too, although the function it
        reads did not change: a reader depends on the whole value.
      </p>
    </section>
  );
}

function CountReader() {
  logCall('CountReader');
  const { count } = useContext(CounterContext);
  return <Row name="CountReader" note={`reads count = ${count}`} />;
}

function IncrementReader() {
  logCall('IncrementReader');
  const { increment } = useContext(CounterContext);
  return (
    <Row name="IncrementReader" note={`reads only increment (${typeof increment})`} />
  );
}

function NoReader() {
  logCall('NoReader');
  return <Row name="NoReader" note="no context" />;
}

// 3. One context per value that changes independently

const SettingsContext = createContext(null);
const UserContext = createContext('');
const ColorContext = createContext('');

const names = ['Ada', 'Grace', 'Linus', 'Margaret'];

function SettingsProvider({ children }) {
  const [user, setUser] = useState(names[0]);
  const [color, setColor] = useState('blue');

  const settings = useMemo(() => ({ user, color }), [user, color]);

  function rename() {
    setUser(names[(names.indexOf(user) + 1) % names.length]);
  }

  return (
    <section>
      <h2>3. Split contexts that change separately</h2>
      <button onClick={rename}>Rename user</button>
      <button onClick={() => setColor(color === 'blue' ? 'green' : 'blue')}>
        Color: {color}
      </button>
      <SettingsContext value={settings}>
        <UserContext value={user}>
          <ColorContext value={color}>
            <Table>{children}</Table>
          </ColorContext>
        </UserContext>
      </SettingsContext>
      <p className="hint">
        Change the color. <code>NameFromCombined</code> only uses{' '}
        <code>user</code>, but it reads the combined object, which is new
        whenever either field changes. <code>NameFromSplit</code> reads{' '}
        <code>UserContext</code>, whose value did not change, so it is skipped.
      </p>
    </section>
  );
}

function NameFromCombined() {
  logCall('NameFromCombined');
  const { user } = useContext(SettingsContext);
  return <Row name="NameFromCombined" note={`SettingsContext.user = ${user}`} />;
}

function NameFromSplit() {
  logCall('NameFromSplit');
  const user = useContext(UserContext);
  return <Row name="NameFromSplit" note={`UserContext = ${user}`} />;
}

function ColorFromSplit() {
  logCall('ColorFromSplit');
  const color = useContext(ColorContext);
  return <Row name="ColorFromSplit" note={`ColorContext = ${color}`} />;
}

export default function App() {
  return (
    <>
      <h1>Context propagation</h1>
      <ThemeProvider>
        <Layout />
      </ThemeProvider>
      <CounterProvider>
        <CountReader />
        <IncrementReader />
        <NoReader />
      </CounterProvider>
      <SettingsProvider>
        <NameFromCombined />
        <NameFromSplit />
        <ColorFromSplit />
      </SettingsProvider>
    </>
  );
}
