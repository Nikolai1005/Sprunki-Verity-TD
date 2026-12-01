CREATE TABLE community_votes (
  week_id TEXT NOT NULL,
  uid_hash TEXT NOT NULL,
  option_id TEXT NOT NULL,
  PRIMARY KEY (week_id, uid_hash)
) WITHOUT ROWID;

CREATE TABLE community_mail (
  mail_key TEXT PRIMARY KEY NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('feedback', 'weekly')),
  uid_hash TEXT,
  fingerprint TEXT,
  payload TEXT CHECK (payload IS NULL OR json_valid(payload)),
  state TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'sent', 'failed')),
  created_at INTEGER NOT NULL,
  next_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  lease TEXT,
  lease_until INTEGER,
  finished_at INTEGER
);

CREATE INDEX community_feedback_account ON community_mail (uid_hash, created_at)
  WHERE kind = 'feedback';
CREATE INDEX community_feedback_created ON community_mail (created_at)
  WHERE kind = 'feedback';
CREATE INDEX community_mail_ready ON community_mail (next_at)
  WHERE state = 'pending';
CREATE INDEX community_mail_expiring ON community_mail (expires_at)
  WHERE state = 'pending';
