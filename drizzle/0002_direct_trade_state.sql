CREATE TABLE IF NOT EXISTS direct_trade_state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  revision INTEGER NOT NULL CHECK (revision > 0),
  state TEXT NOT NULL
);
