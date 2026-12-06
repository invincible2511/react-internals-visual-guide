import { useState } from 'react';

function Title({ text }) {
  return <h3>{text}</h3>;
}

function Item({ label }) {
  return <li>{label}</li>;
}

export default function DemoApp() {
  const [items, setItems] = useState(['a', 'b']);
  return (
    <div>
      <Title text="Shopping list" />
      <ul>
        {items.map((label) => (
          <Item key={label} label={label} />
        ))}
      </ul>
      <button
        onClick={() =>
          setItems([...items, String.fromCharCode(97 + items.length)])
        }
      >
        Add item ({items.length} so far)
      </button>
    </div>
  );
}
