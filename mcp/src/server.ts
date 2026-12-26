import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { EventsApi } from "./api.ts";
import { addDays, collapse, eventKey, formatDetail, formatEvent, matches, withWeekday, zurichNow } from "./events.ts";

const INSTRUCTIONS = `Events in and around Zürich, Switzerland, from the city's official calendar (refreshed about daily).
For open questions such as "what's interesting this weekend", fetch the whole date range without a query or category, read through it, and recommend a short, varied selection with a reason for each, rather than listing everything. Use what you know about the user's tastes, and include one or two picks outside them.
Listings show genres, address, a short summary and price where known; use get_event for the full description before going into detail about an event. Ongoing events such as exhibitions are listed only under the current day; a "Runs" line gives their real schedule, so check it before saying one is open on a given day, and include today in the range to find them. Some events have no description yet. Do not invent missing details; link to the event page instead.
Addresses include the postcode (80xx is the city of Zürich), which helps when the user asks about an area. Many descriptions are in German; answer in the user's language.`;

const isoDate = z.iso.date();

export function createServer(api: Pick<EventsApi, "eventsBetween" | "event" | "hiddenKeys">): McpServer {
  const server = new McpServer({ name: "zh-events", version: "0.1.0" }, { instructions: INSTRUCTIONS });

  server.registerTool(
    "find_events",
    {
      title: "Find Zürich events",
      description:
        "List upcoming Zürich events in a date range. Recurring events appear once with their dates. The result states today's date in Zürich. Events the user has hidden are left out.",
      inputSchema: {
        from: isoDate.optional().describe("First day, YYYY-MM-DD. Default: today in Zürich."),
        to: isoDate.optional().describe("Last day, inclusive, YYYY-MM-DD. Default: 6 days after from."),
        query: z
          .string()
          .trim()
          .min(1)
          .optional()
          .describe("Words that must all appear in the title, venue, address, genres or description. Matches text literally, and descriptions are often German, so for broad interests read the full list instead."),
        categories: z
          .array(z.string())
          .optional()
          .describe(
            "Match any of these, e.g. Music, Party, Classical, Small stage, Culinary art, Children, Sports. Unreliable: many events are miscategorised.",
          ),
        include_hidden: z.boolean().default(false).describe("Also return events the user has hidden."),
        limit: z.number().int().min(1).max(300).default(100),
        offset: z.number().int().min(0).default(0),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async (args) => {
      const now = zurichNow();
      const from = args.from ?? now.date;
      const to = args.to ?? addDays(from, 6);
      if (to < from) throw new Error(`"to" (${to}) is before "from" (${from}).`);

      const [raw, hidden] = await Promise.all([api.eventsBetween(from, to), api.hiddenKeys()]);
      const matching = collapse(raw).filter((e) => matches(e, args.query, args.categories));
      const visible = args.include_hidden ? matching : matching.filter((e) => !hidden.has(eventKey(e)));
      const page = visible.slice(args.offset, args.offset + args.limit);
      const end = args.offset + page.length;

      const header = [
        `Now in Zürich: ${withWeekday(now.date)} ${now.time}.`,
        `${visible.length} events from ${withWeekday(from)} to ${withWeekday(to)}` +
          (matching.length > visible.length ? ` (${matching.length - visible.length} hidden left out).` : "."),
      ];
      if (page.length > 0 && page.length < visible.length) {
        header.push(`Showing ${args.offset + 1}-${end}.`);
      }
      if (page.length > 0 && end < visible.length) {
        header.push(`Call again with offset=${end} for the rest.`);
      }
      const text = [header.join(" "), ...page.map(formatEvent)].join("\n");
      return { content: [{ type: "text", text }] };
    },
  );

  server.registerTool(
    "get_event",
    {
      title: "Get event details",
      description:
        "Full description, address, map link, price and all upcoming dates for one event, by the [id] shown in find_events.",
      inputSchema: { id: z.number().int().positive() },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ id }) => ({ content: [{ type: "text", text: formatDetail(await api.event(id)) }] }),
  );

  return server;
}
