-- Single global row of user-facing settings, shared by every client (no
-- per-user/session concept in this app).
CREATE TABLE IF NOT EXISTS settings (
  id               INTEGER PRIMARY KEY CHECK (id = 1),
  theme            TEXT NOT NULL DEFAULT 'auto',
  show_translated  INTEGER NOT NULL DEFAULT 1,
  hidden_events    TEXT NOT NULL DEFAULT '{}'
);

INSERT OR IGNORE INTO settings (id) VALUES (1);
