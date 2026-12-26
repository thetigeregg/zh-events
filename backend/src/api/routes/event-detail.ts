import type { FastifyInstance } from "fastify";
import { config } from "../../config.js";

interface EventRow {
  guidle_id: number;
  title: string;
  category_raw: string;
  detail_url: string;
  venue: string | null;
  lat: number | null;
  lng: number | null;
  advertisement: number;
  translated_title: string | null;
}

// One event with its detail-page fields and every upcoming date. Any
// occurrence's guidle_id works; the other dates are found by (title, venue).
export function registerEventDetailRoute(app: FastifyInstance) {
  app.get<{ Params: { guidleId: string } }>("/api/events/:guidleId", async (request, reply) => {
    const event = app.db
      .prepare(
        `SELECT e.*, t.translated_text AS translated_title
         FROM events e
         LEFT JOIN translations t ON t.source_text = e.title
         WHERE e.guidle_id = ?
         ORDER BY e.removed_at IS NULL DESC, e.first_show ASC
         LIMIT 1`,
      )
      .get(request.params.guidleId) as EventRow | undefined;
    if (!event) return reply.status(404).send({ error: "event not found" });

    const today = new Intl.DateTimeFormat("en-CA", { timeZone: config.timezone }).format(new Date());
    const occurrences = app.db
      .prepare(
        `SELECT first_show AS date, schedule FROM events
         WHERE title = ? AND venue IS ? AND removed_at IS NULL AND first_show >= ?
         ORDER BY first_show ASC, schedule ASC`,
      )
      .all(event.title, event.venue, today);
    const details = app.db
      .prepare(
        `SELECT genres, summary, description, address, price, opening_times AS openingTimes FROM event_details WHERE title = ? AND venue = ?`,
      )
      .get(event.title, event.venue ?? "");

    return {
      guidleId: event.guidle_id,
      title: event.title,
      translatedTitle: event.translated_title,
      categories: event.category_raw.split(",").map((c) => c.trim()).filter(Boolean),
      detailUrl: event.detail_url,
      venue: event.venue,
      lat: event.lat,
      lng: event.lng,
      advertisement: Boolean(event.advertisement),
      occurrences,
      details: details ?? null,
    };
  });
}
