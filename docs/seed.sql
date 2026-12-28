-- Optional seed. The apps create this table automatically on first use.
CREATE TABLE IF NOT EXISTS items (
  id SERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  done BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO items (title, done) VALUES
  ('Deploy with Terraform', TRUE),
  ('Ship GraphQL on Lambda + Fargate', FALSE)
ON CONFLICT DO NOTHING;
