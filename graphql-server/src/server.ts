import { createServer } from 'node:http';
import { executeGraphQL } from './schema.js';

// Zero-framework HTTP server: POST /graphql, GET /health (ALB health check).
const port = Number(process.env.PORT ?? 4000);

const server = createServer(async (req, res) => {
  const send = (code: number, body: unknown) => {
    res.writeHead(code, {
      'content-type': 'application/json',
      'access-control-allow-origin': process.env.CORS_ORIGIN ?? '*',
      'access-control-allow-headers': 'content-type',
      'access-control-allow-methods': 'POST,GET,OPTIONS',
    });
    res.end(JSON.stringify(body));
  };
  if (req.method === 'OPTIONS') return send(204, {});
  if (req.method === 'GET' && req.url === '/health') return send(200, { status: 'ok' });
  if (req.method === 'POST' && req.url?.startsWith('/graphql')) {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    try {
      const { query, variables } = JSON.parse(raw || '{}') as {
        query?: string; variables?: Record<string, unknown>;
      };
      if (!query) return send(400, { errors: [{ message: 'query required' }] });
      const result = await executeGraphQL(query, variables);
      return send(result.errors ? 400 : 200, result);
    } catch (err) {
      console.error(err);
      return send(500, { errors: [{ message: 'internal error' }] });
    }
  }
  return send(404, { errors: [{ message: 'not found' }] });
});

server.listen(port, () => console.log(`graphql-server listening on :${port}`));
// Graceful shutdown for ECS rolling deployments.
process.on('SIGTERM', () => server.close(() => process.exit(0)));
