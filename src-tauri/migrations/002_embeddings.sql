CREATE TABLE IF NOT EXISTS embeddings (
  id TEXT PRIMARY KEY,
  brain_dump_id TEXT REFERENCES brain_dumps(id),
  text TEXT NOT NULL,
  embedding TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
