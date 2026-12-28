import { executeGraphQL } from './schema.js';

// API Gateway HTTP API (payload format 2.0) Lambda handler.
interface ApiEvent { body?: string | null; requestContext?: { http?: { method?: string } } }

const headers = {
  'content-type': 'application/json',
  'access-control-allow-origin': process.env.CORS_ORIGIN ?? '*',
  'access-control-allow-headers': 'content-type',
  'access-control-allow-methods': 'POST,OPTIONS',
};

export async function handler(event: ApiEvent) {
  if (event.requestContext?.http?.method === 'OPTIONS') {
    return { statusCode: 204, headers, body: '' };
  }
  try {
    const { query, variables } = JSON.parse(event.body ?? '{}') as {
      query?: string; variables?: Record<string, unknown>;
    };
    if (!query) return { statusCode: 400, headers, body: JSON.stringify({ errors: [{ message: 'query required' }] }) };
    const result = await executeGraphQL(query, variables);
    return { statusCode: result.errors ? 400 : 200, headers, body: JSON.stringify(result) };
  } catch (err) {
    console.error(err);
    return { statusCode: 500, headers, body: JSON.stringify({ errors: [{ message: 'internal error' }] }) };
  }
}
