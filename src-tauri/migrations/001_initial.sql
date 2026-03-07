CREATE TABLE IF NOT EXISTS brain_dumps (
  id TEXT PRIMARY KEY,
  raw_text TEXT NOT NULL,
  emotion TEXT NOT NULL DEFAULT 'neutral',
  created_at INTEGER NOT NULL,
  deleted_at INTEGER
);

CREATE TABLE IF NOT EXISTS nodes (
  id TEXT PRIMARY KEY,
  brain_dump_id TEXT REFERENCES brain_dumps(id),
  text TEXT NOT NULL,
  x REAL NOT NULL DEFAULT 0,
  y REAL NOT NULL DEFAULT 0,
  width REAL NOT NULL DEFAULT 200,
  height REAL NOT NULL DEFAULT 80,
  color TEXT NOT NULL DEFAULT '#2a2a27',
  opacity REAL NOT NULL DEFAULT 1.0,
  emotion_at_creation TEXT NOT NULL DEFAULT 'neutral',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);

CREATE TABLE IF NOT EXISTS connections (
  id TEXT PRIMARY KEY,
  from_node_id TEXT REFERENCES nodes(id),
  to_node_id TEXT REFERENCES nodes(id),
  strength REAL NOT NULL DEFAULT 0.5,
  created_at INTEGER NOT NULL,
  deleted_at INTEGER
);

CREATE TABLE IF NOT EXISTS emotion_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  state TEXT NOT NULL,
  confidence REAL NOT NULL DEFAULT 0.5,
  recorded_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS viewport_state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  offset_x REAL NOT NULL DEFAULT 0,
  offset_y REAL NOT NULL DEFAULT 0,
  zoom REAL NOT NULL DEFAULT 1.0,
  updated_at INTEGER NOT NULL
);

INSERT OR IGNORE INTO viewport_state (id, offset_x, offset_y, zoom, updated_at)
VALUES (1, 0, 0, 1.0, 0);
