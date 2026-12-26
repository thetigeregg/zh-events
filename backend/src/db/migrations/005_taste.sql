-- What Claude has learned about the user's taste (via the MCP server).
-- Profile edits are appended, never overwritten: the newest row is the
-- current profile, and older ones allow recovering from a bad rewrite.
CREATE TABLE IF NOT EXISTS taste_profiles (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  profile     TEXT NOT NULL,
  created_at  TEXT NOT NULL
);

-- One current reaction per event, keyed by (title, venue) like the rest of
-- the app's recurring-event grouping. `venue` is '' when there is none.
-- Genres are copied so the reaction still means something once the event is
-- long gone.
CREATE TABLE IF NOT EXISTS event_feedback (
  title       TEXT NOT NULL,
  venue       TEXT NOT NULL,
  genres      TEXT,
  reaction    TEXT NOT NULL,
  note        TEXT,
  updated_at  TEXT NOT NULL,
  PRIMARY KEY (title, venue)
);
