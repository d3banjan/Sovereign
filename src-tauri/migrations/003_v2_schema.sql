CREATE TABLE IF NOT EXISTS vaults (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  parent_id TEXT REFERENCES vaults(id),
  path TEXT NOT NULL UNIQUE,
  sharing_consent INTEGER, -- nullable: NULL=inherit, 0=deny, 1=allow
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS agent_contexts (
  id TEXT PRIMARY KEY,
  agent_name TEXT NOT NULL,
  last_output_summary TEXT NOT NULL DEFAULT '',
  user_preferences TEXT NOT NULL DEFAULT '{}',
  tool_state TEXT NOT NULL DEFAULT '{}',
  accumulated_knowledge TEXT NOT NULL DEFAULT '{}',
  version INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_agent_contexts_agent ON agent_contexts(agent_name);

CREATE TABLE IF NOT EXISTS event_log (
  id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  source_agent TEXT NOT NULL,
  payload TEXT NOT NULL,
  timestamp INTEGER NOT NULL,
  session_id TEXT NOT NULL,
  superseded_by TEXT
);

CREATE INDEX IF NOT EXISTS idx_event_log_session ON event_log(session_id);
CREATE INDEX IF NOT EXISTS idx_event_log_timestamp ON event_log(timestamp);
CREATE INDEX IF NOT EXISTS idx_event_log_type ON event_log(event_type);

CREATE TABLE IF NOT EXISTS user_preferences (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  name TEXT,
  thinking_style TEXT,
  preferences_json TEXT NOT NULL DEFAULT '{}',
  updated_at INTEGER NOT NULL
);

INSERT OR IGNORE INTO user_preferences (id, preferences_json, updated_at)
VALUES (1, '{}', 0);
