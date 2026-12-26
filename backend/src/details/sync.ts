import type Database from "better-sqlite3";
import { config } from "../config.js";
import { logger } from "../logger.js";
import { parseDetailPage } from "./parse.js";

const REQUEST_TIMEOUT_MS = 15_000;
// Event pages rarely change, but line-ups and prices do get filled in later.
const REFRESH_AFTER_DAYS = 30;
// If Guidle is down or blocking us, stop instead of working through the list.
const MAX_CONSECUTIVE_FAILURES = 5;

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchPage(url: string): Promise<string> {
  const res = await fetch(url, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

interface PendingRow {
  title: string;
  venue: string;
  url: string;
}

export async function syncEventDetails(
  db: Database.Database,
  options: { fetchPage?: (url: string) => Promise<string>; delayMs?: number } = {},
): Promise<{ fetched: number; failed: number }> {
  const getPage = options.fetchPage ?? fetchPage;
  const delayMs = options.delayMs ?? config.detailPageDelayMs;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: config.timezone }).format(new Date());
  const staleBefore = new Date(Date.now() - REFRESH_AFTER_DAYS * 24 * 60 * 60 * 1000).toISOString();

  // Soonest events first, so the first (long) run is useful early. SQLite
  // takes the bare detail_url from the same row as MIN(first_show).
  const pending = db
    .prepare(
      `SELECT e.title, COALESCE(e.venue, '') AS venue, e.detail_url AS url, MIN(e.first_show) AS next_show
       FROM events e
       LEFT JOIN event_details d ON d.title = e.title AND d.venue = COALESCE(e.venue, '')
       WHERE e.removed_at IS NULL AND e.first_show >= @today
         AND (d.fetched_at IS NULL OR d.fetched_at < @staleBefore)
       GROUP BY e.title, COALESCE(e.venue, '')
       ORDER BY next_show ASC`,
    )
    .all({ today, staleBefore }) as PendingRow[];
  if (pending.length === 0) return { fetched: 0, failed: 0 };

  logger.info({ count: pending.length }, "fetching event details");

  const upsert = db.prepare(`
    INSERT INTO event_details
      (title, venue, source_url, genres, summary, description, address, price, opening_times, fetched_at)
    VALUES
      (@title, @venue, @url, @genres, @summary, @description, @address, @price, @openingTimes, @now)
    ON CONFLICT(title, venue) DO UPDATE SET
      source_url = excluded.source_url,
      genres = excluded.genres,
      summary = excluded.summary,
      description = excluded.description,
      address = excluded.address,
      price = excluded.price,
      opening_times = excluded.opening_times,
      fetched_at = excluded.fetched_at
  `);

  let fetched = 0;
  let failed = 0;
  let consecutiveFailures = 0;
  for (const { title, venue, url } of pending) {
    if (fetched + failed > 0) await delay(delayMs);
    try {
      const details = parseDetailPage(await getPage(url));
      if (!details) throw new Error("not an event page");
      upsert.run({ title, venue, url, ...details, now: new Date().toISOString() });
      fetched++;
      consecutiveFailures = 0;
    } catch (err) {
      // Nothing is stored on failure, so the next poll cycle retries it.
      failed++;
      consecutiveFailures++;
      logger.warn({ err, url }, "failed to fetch event details");
      if (consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
        logger.warn("too many failures in a row, leaving remaining event details for the next cycle");
        break;
      }
    }
  }

  logger.info({ fetched, failed }, "event details sync complete");
  return { fetched, failed };
}
