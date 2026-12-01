CREATE TABLE community_votes (
  week_id TEXT NOT NULL,
  uid_hash TEXT NOT NULL,
  option_id TEXT NOT NULL,
  PRIMARY KEY (week_id, uid_hash)
) WITHOUT ROWID;

CREATE TABLE community_inbox (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  entry_key TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL CHECK (kind IN ('feedback', 'weekly')),
  uid_hash TEXT,
  fingerprint TEXT,
  payload TEXT NOT NULL CHECK (json_valid(payload)),
  created_at INTEGER NOT NULL
);

CREATE INDEX community_feedback_account ON community_inbox (uid_hash, created_at)
  WHERE kind = 'feedback';
CREATE INDEX community_feedback_created ON community_inbox (created_at)
  WHERE kind = 'feedback';
