import type { FastifyInstance } from "fastify";
import { z } from "zod";

const profileSchema = z.object({ profile: z.string().trim().min(1).max(5000) });

const feedbackSchema = z
  .object({
    // Either an event from this app, or a title for anything else.
    guidleId: z.number().int().positive().optional(),
    title: z.string().trim().min(1).max(300).optional(),
    venue: z.string().trim().max(300).optional(),
    // "clear" deletes a reaction saved earlier.
    reaction: z.enum(["loved", "liked", "not_for_me", "interested", "going", "clear"]),
    note: z.string().trim().max(1000).optional(),
  })
  .refine((f) => f.guidleId !== undefined || f.title !== undefined, "guidleId or title is required");

export function registerTasteRoutes(app: FastifyInstance) {
  app.get("/api/taste", async () => {
    const current = app.db
      .prepare(`SELECT profile, created_at AS updatedAt FROM taste_profiles ORDER BY id DESC LIMIT 1`)
      .get() as { profile: string; updatedAt: string } | undefined;
    const feedback = app.db
      .prepare(
        `SELECT title, venue, genres, reaction, note, updated_at AS updatedAt
         FROM event_feedback ORDER BY updated_at DESC LIMIT 200`,
      )
      .all();
    return { profile: current?.profile ?? null, updatedAt: current?.updatedAt ?? null, feedback };
  });

  app.put("/api/taste/profile", async (request, reply) => {
    const parsed = profileSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: "invalid body", details: parsed.error.flatten() });
    }
    const updatedAt = new Date().toISOString();
    app.db
      .prepare(`INSERT INTO taste_profiles (profile, created_at) VALUES (?, ?)`)
      .run(parsed.data.profile, updatedAt);
    return { profile: parsed.data.profile, updatedAt };
  });

  app.put("/api/taste/feedback", async (request, reply) => {
    const parsed = feedbackSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: "invalid body", details: parsed.error.flatten() });
    }
    const { guidleId, reaction, note } = parsed.data;
    let title = parsed.data.title ?? "";
    let venue = parsed.data.venue ?? "";
    let genres: string | null = null;

    if (guidleId !== undefined) {
      // Past events count too: that's when people know if they liked it.
      const event = app.db
        .prepare(
          `SELECT e.title, COALESCE(e.venue, '') AS venue, COALESCE(d.genres, e.category_raw) AS genres
           FROM events e
           LEFT JOIN event_details d ON d.title = e.title AND d.venue = COALESCE(e.venue, '')
           WHERE e.guidle_id = ? LIMIT 1`,
        )
        .get(guidleId) as { title: string; venue: string; genres: string } | undefined;
      if (!event) return reply.status(404).send({ error: "event not found" });
      ({ title, venue, genres } = event);
    }

    if (reaction === "clear") {
      const { changes } = app.db
        .prepare(`DELETE FROM event_feedback WHERE title = ? AND venue = ?`)
        .run(title, venue);
      return { title, venue, reaction: null, cleared: changes > 0 };
    }

    app.db
      .prepare(
        `INSERT INTO event_feedback (title, venue, genres, reaction, note, updated_at)
         VALUES (@title, @venue, @genres, @reaction, @note, @now)
         ON CONFLICT(title, venue) DO UPDATE SET
           genres = COALESCE(excluded.genres, genres),
           reaction = excluded.reaction,
           note = COALESCE(excluded.note, note),
           updated_at = excluded.updated_at`,
      )
      .run({ title, venue, genres, reaction, note: note || null, now: new Date().toISOString() });
    return { title, venue, reaction };
  });
}
