import { Pool } from 'pg';
import { SecretsManagerClient, GetSecretValueCommand } from '@aws-sdk/client-secrets-manager';

// DB credentials come from Secrets Manager at runtime (IAM-scoped read).
// DATABASE_URL is only for local dev. Nothing secret is committed.
let pool: Pool | undefined;
let poolPromise: Promise<Pool | undefined> | undefined;

async function resolveConnectionString(): Promise<string | undefined> {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  const secretId = process.env.DB_SECRET_ARN;
  if (!secretId) return undefined;
  const sm = new SecretsManagerClient({});
  const out = await sm.send(new GetSecretValueCommand({ SecretId: secretId }));
  if (!out.SecretString) return undefined;
  const s = JSON.parse(out.SecretString) as {
    username: string; password: string; host: string; port: number; dbname: string;
  };
  return `postgres://${encodeURIComponent(s.username)}:${encodeURIComponent(s.password)}@${s.host}:${s.port}/${s.dbname}`;
}

export async function getPool(): Promise<Pool | undefined> {
  if (pool) return pool;
  poolPromise ??= (async () => {
    try {
      const cs = await resolveConnectionString();
      if (!cs) return undefined;
      pool = new Pool({ connectionString: cs, max: 2, ssl: { rejectUnauthorized: false } });
      await pool.query(`CREATE TABLE IF NOT EXISTS items (
        id SERIAL PRIMARY KEY, title TEXT NOT NULL,
        done BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
      return pool;
    } catch (err) {
      console.error('DB init failed, using in-memory fallback', err);
      return undefined;
    }
  })();
  return poolPromise;
}
