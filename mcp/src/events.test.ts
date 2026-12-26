import assert from "node:assert/strict";
import { test } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type { ApiEvent, ApiEventDetail } from "./api.ts";
import { addDays, collapse, formatDetail, formatEvent, formatTaste, matches, withWeekday, zurichNow } from "./events.ts";
import { createServer } from "./server.ts";

const event = (over: Partial<ApiEvent> = {}): ApiEvent => ({
  guidleId: 1,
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
    event: async () => assert.fail("not used"),
    taste: async () => assert.fail("not used"),
    saveProfile: async () => assert.fail("not used"),
    saveFeedback: async () => assert.fail("not used"),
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

const details = {
  genres: "Jazz",
  summary: null,
  description: `Trio aus Bern. ${"x".repeat(300)}`,
  address: "Moods, Schiffbaustrasse 6, 8005 Zurich",
  price: "CHF 35.00",
  openingTimes: "every Th 16:00 h\nevery Sa",
};

test("listings use page details when present and search them", () => {
  const [e] = collapse([event({ details })]);
  assert.ok(matches(e, "trio 8005"));
  const text = formatEvent(e);
  assert.match(text, /^- \[1\] Jazznacht \(English: Jazz Night\)\n  Moods, Schiffbaustrasse 6, 8005 Zurich \| Jazz \|/);
  assert.match(text, /Runs: every Th 16:00 h; every Sa\n/);
  assert.match(text, /Trio aus Bern.*…\n  Price: CHF 35\.00/);
});

test("get_event output has the full description, and copes without one", () => {
  const { firstShow, schedules, ...rest } = event({ details });
  const full: ApiEventDetail = { ...rest, lat: 47.1, lng: 8.5, occurrences: [{ date: firstShow, schedule: schedules[0] }] };
  const text = formatDetail(full);
  assert.match(text, /x{300}/);
  assert.match(text, /q=47\.1,8\.5/);
  assert.match(text, /Upcoming dates: Sat 2026-12-26 20:00 h/);
  assert.match(formatDetail({ ...full, details: null }), /No description available yet/);
});

test("taste output offers hidden events only until a profile exists", () => {
  const feedback = [
    { title: "Jam", venue: "Moods", genres: "Jazz", reaction: "loved", note: "great band", updatedAt: "2026-12-26T10:00:00Z" },
  ];
  const hidden = new Set(["Techno::Club"]);
  const empty = formatTaste({ profile: null, updatedAt: null, feedback }, hidden);
  assert.match(empty, /No taste profile yet/);
  assert.match(empty, /- loved: Jam \(Moods \| Jazz\) - "great band" \[2026-12-26\]/);
  assert.match(empty, /Techno::Club/);
  const full = formatTaste({ profile: "Likes jazz", updatedAt: "2026-12-26T10:00:00Z", feedback }, hidden);
  assert.match(full, /Likes jazz/);
  assert.doesNotMatch(full, /Techno/);
});
