import assert from "node:assert/strict";
import { test } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type { ApiEvent } from "./api.ts";
import { addDays, collapse, formatEvent, matches, withWeekday, zurichNow } from "./events.ts";
import { createServer } from "./server.ts";

const event = (over: Partial<ApiEvent> = {}): ApiEvent => ({
  title: "Jazznacht",
  translatedTitle: "Jazz Night",
  categories: ["Music"],
  detailUrl: "https://example.com/e",
  firstShow: "2026-12-26",
  schedules: ["20:00 h"],
  venue: "Moods",
  advertisement: false,
  ...over,
});

async function call(events: ApiEvent[], hidden: string[], args: Record<string, unknown>) {
  const server = createServer({
    eventsBetween: async () => events,
    hiddenKeys: async () => new Set(hidden),
  });
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test", version: "0" });
  await Promise.all([server.connect(a), client.connect(b)]);
  const result = await client.callTool({ name: "find_events", arguments: args });
  await client.close();
  return { isError: result.isError, text: (result.content as { text: string }[])[0].text };
}

test("collapses recurring events and merges same-day times", () => {
  const out = collapse([
    event(),
    event({ schedules: ["18:00 h"] }),
    event({ firstShow: "2027-01-02" }),
    event({ venue: "Elsewhere" }),
  ]);
  assert.equal(out.length, 2);
  assert.deepEqual(out[0].dates, [
    { date: "2026-12-26", times: ["18:00 h", "20:00 h"] },
    { date: "2027-01-02", times: ["20:00 h"] },
  ]);
});

test("matches English titles and categories, ignoring case", () => {
  const [e] = collapse([event()]);
  assert.ok(matches(e, "night moods"));
  assert.ok(!matches(e, "night opera"));
  assert.ok(matches(e, undefined, ["music"]));
  assert.ok(!matches(e, undefined, ["Party"]));
});

test("date helpers cross year and timezone boundaries", () => {
  assert.equal(addDays("2026-12-28", 6), "2027-01-03");
  assert.equal(withWeekday("2026-12-26"), "Sat 2026-12-26");
  assert.deepEqual(zurichNow(new Date("2026-12-26T23:30:00Z")), { date: "2026-12-27", time: "00:30" });
});

test("shortens long date lists", () => {
  const events = Array.from({ length: 9 }, (_, i) => event({ firstShow: addDays("2026-12-26", i) }));
  assert.match(formatEvent(collapse(events)[0]), /\+3 more dates in range/);
});

test("find_events leaves out hidden events unless asked", async () => {
  const events = [event(), event({ title: "Techno", translatedTitle: null, venue: null })];
  const filtered = await call(events, ["Techno::"], {});
  assert.doesNotMatch(filtered.text, /Techno/);
  assert.match(filtered.text, /1 hidden left out/);
  assert.match((await call(events, ["Techno::"], { include_hidden: true })).text, /Techno/);
});

test("find_events pages and rejects bad ranges", async () => {
  const events = [event(), event({ title: "B" }), event({ title: "C" })];
  assert.match((await call(events, [], { limit: 2 })).text, /Showing 1-2\. Call again with offset=2/);
  assert.doesNotMatch((await call(events, [], { limit: 2, offset: 2 })).text, /Call again/);
  assert.ok((await call([], [], { from: "2026-12-26", to: "2026-12-25" })).isError);
  assert.ok((await call([], [], { from: "2026-13-40" })).isError);
});
