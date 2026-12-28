import { buildSchema, graphql } from 'graphql';
import { getPool } from './db.js';

export const schema = buildSchema(`
  type Item { id: ID!, title: String!, done: Boolean! }
  type Query {
    health: String!
    items: [Item!]!
    serverHealth: String!
  }
  type Mutation {
    addItem(title: String!): Item!
    toggleItem(id: ID!): Item
  }
  type Subscription {
    # Stub: real subscriptions need a WebSocket transport (API GW WS / AppSync).
    itemAdded: Item
  }
`);

interface Item { id: string; title: string; done: boolean }
// In-memory fallback so the demo works before RDS is seeded/reachable.
// Remove in production: fail loudly instead of serving demo data.
const memory: Item[] = [{ id: '1', title: 'Seed item (in-memory fallback)', done: false }];
let nextId = 2;

export const root = {
  health: () => 'ok (lambda)',
  items: async (): Promise<Item[]> => {
    const pool = await getPool();
    if (!pool) return memory;
    const { rows } = await pool.query('SELECT id, title, done FROM items ORDER BY id');
    return rows.map((r) => ({ id: String(r.id), title: r.title, done: r.done }));
  },
  // Lambda -> private Fargate GraphQL server (internal ALB, VPC only).
  serverHealth: async (): Promise<string> => {
    const url = process.env.GRAPHQL_SERVER_URL;
    if (!url) return 'GRAPHQL_SERVER_URL not configured';
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ query: '{ health }' }),
      });
      const json = (await res.json()) as { data?: { health?: string } };
      return json.data?.health ?? 'no health field in response';
    } catch (err) {
      return `unreachable: ${String(err)}`;
    }
  },
  addItem: async ({ title }: { title: string }): Promise<Item> => {
    const pool = await getPool();
    if (!pool) {
      const item = { id: String(nextId++), title, done: false };
      memory.push(item);
      return item;
    }
    const { rows } = await pool.query(
      'INSERT INTO items(title) VALUES($1) RETURNING id, title, done', [title]);
    return { id: String(rows[0].id), title: rows[0].title, done: rows[0].done };
  },
  toggleItem: async ({ id }: { id: string }): Promise<Item | null> => {
    const pool = await getPool();
    if (!pool) {
      const item = memory.find((i) => i.id === id);
      if (item) item.done = !item.done;
      return item ?? null;
    }
    const { rows } = await pool.query(
      'UPDATE items SET done = NOT done WHERE id=$1 RETURNING id, title, done', [id]);
    return rows[0] ? { id: String(rows[0].id), title: rows[0].title, done: rows[0].done } : null;
  },
};

export async function executeGraphQL(query: string, variables?: Record<string, unknown>) {
  return graphql({ schema, source: query, rootValue: root, variableValues: variables });
}
