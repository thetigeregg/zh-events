import type { FastifyInstance } from "fastify";
import { z } from "zod";

const hiddenEventInfoSchema = z.object({
  title: z.string(),
  translatedTitle: z.string().nullable(),
  venue: z.string().nullable(),
  imageUrl: z.string().nullable(),
  detailUrl: z.string(),
  firstShow: z.string(),
  hiddenAt: z.string(),
});

const patchSchema = z.object({
  theme: z.enum(["light", "dark", "auto"]).optional(),
  showTranslated: z.boolean().optional(),
  hiddenEvents: z.record(hiddenEventInfoSchema).optional(),
});

interface SettingsRow {
  theme: string;
  show_translated: number;
  hidden_events: string;
}

function serialize(row: SettingsRow) {
  return {
    theme: row.theme,
    showTranslated: Boolean(row.show_translated),
    hiddenEvents: JSON.parse(row.hidden_events),
  };
}

export function registerSettingsRoute(app: FastifyInstance) {
  app.get("/api/settings", async () => {
    const row = app.db.prepare(`SELECT theme, show_translated, hidden_events FROM settings WHERE id = 1`).get() as SettingsRow;
    return serialize(row);
  });

  app.put("/api/settings", async (request, reply) => {
    const parsed = patchSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: "invalid body", details: parsed.error.flatten() });
    }
    const patch = parsed.data;

    const sets: string[] = [];
    const params: Record<string, unknown> = {};
    if (patch.theme !== undefined) {
      sets.push("theme = @theme");
      params.theme = patch.theme;
    }
    if (patch.showTranslated !== undefined) {
      sets.push("show_translated = @showTranslated");
      params.showTranslated = patch.showTranslated ? 1 : 0;
    }
    if (patch.hiddenEvents !== undefined) {
      sets.push("hidden_events = @hiddenEvents");
      params.hiddenEvents = JSON.stringify(patch.hiddenEvents);
    }

    if (sets.length > 0) {
      app.db.prepare(`UPDATE settings SET ${sets.join(", ")} WHERE id = 1`).run(params);
    }

    const row = app.db.prepare(`SELECT theme, show_translated, hidden_events FROM settings WHERE id = 1`).get() as SettingsRow;
    return serialize(row);
  });
}
