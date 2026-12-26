-- Descriptive fields scraped from each event's Guidle detail page, which the
-- list API doesn't include. Keyed by (title, venue) like the rest of the
-- app's recurring-event grouping, so a weekly event is fetched once rather
-- than once per date. `venue` is '' when the event has none.
CREATE TABLE IF NOT EXISTS event_details (
  title         TEXT NOT NULL,
  venue         TEXT NOT NULL,
  source_url    TEXT NOT NULL,
  genres        TEXT,
  summary       TEXT,
  description   TEXT,
  address       TEXT,
  price         TEXT,
  opening_times TEXT,
  fetched_at    TEXT NOT NULL,
  PRIMARY KEY (title, venue)
);
