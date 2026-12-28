import { useEffect, useState } from 'react';

// Injected at build time by CI (GitHub Actions variable). Falls back to a
// local GraphQL server for `npm run dev`.
const GRAPHQL_URL =
  import.meta.env.VITE_GRAPHQL_URL ?? 'http://localhost:4000/graphql';

interface Item { id: string; title: string; done: boolean }

async function gql<T>(query: string, variables?: Record<string, unknown>): Promise<T> {
  const res = await fetch(GRAPHQL_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  });
  const json = await res.json();
  if (json.errors) throw new Error(json.errors[0].message);
  return json.data as T;
}

export default function App() {
  const [items, setItems] = useState<Item[]>([]);
  const [health, setHealth] = useState('checking…');
  const [title, setTitle] = useState('');
  const [error, setError] = useState('');

  const load = async () => {
    try {
      const data = await gql<{ health: string; items: Item[] }>(
        '{ health items { id title done } }',
      );
      setHealth(data.health);
      setItems(data.items);
      setError('');
    } catch (e) {
      // Demo fallback so the static site still renders before backend deploy.
      setHealth('backend unreachable (demo data)');
      setItems([{ id: 'demo', title: 'Deploy the backend, then refresh', done: false }]);
      setError(String(e));
    }
  };

  useEffect(() => { void load(); }, []);

  const add = async () => {
    if (!title.trim()) return;
    await gql('mutation($t:String!){ addItem(title:$t){ id } }', { t: title });
    setTitle('');
    await load();
  };

  return (
    <main style={{ fontFamily: 'system-ui', maxWidth: 640, margin: '2rem auto', padding: 16 }}>
      <h1>GraphQL Serverless Assessment</h1>
      <p>API health: <strong>{health}</strong></p>
      {error && <p style={{ color: 'crimson' }}>{error}</p>}
      <ul>
        {items.map((i) => (
          <li key={i.id}>{i.done ? '✅' : '⬜'} {i.title}</li>
        ))}
      </ul>
      <input value={title} onChange={(e) => setTitle(e.target.value)}
        placeholder="New item title" onKeyDown={(e) => e.key === 'Enter' && void add()} />
      <button onClick={() => void add()}>Add via GraphQL mutation</button>
    </main>
  );
}
