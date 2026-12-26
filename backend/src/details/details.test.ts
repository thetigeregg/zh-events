import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import Database from "better-sqlite3";
import { parseDetailPage } from "./parse.js";
import { syncEventDetails } from "./sync.js";

process.env.LOG_LEVEL = "silent";

const page = (extra = "") => `<html><head>
<meta name="geo.placename" content="M&uuml;nzplatz 3,8001 Zurich,Schweiz" /></head><body>
<h2><span itemprop="eventType">Piano / Organ Music</span></h2>
<h1><span itemprop="summary">Konzert</span></h1>
<p class="short-description">Bach &amp; Friends</p>
<p><span itemprop="description">Line one<br /><br /><strong>Line</strong>
 two&nbsp;<a href="x">link</a></span></p>${extra}</body></html>`;

test("parses fields, entities and line breaks", () => {
  const extra = `<h3>Price</h3> <div class="accordion"> <p>CHF 10.00<br />Kids free</p> </div>
    <h3>Date</h3> <div class="accordion"> <div class="schedule-row"> <div>every Th</div>
      <div>16:00 - 19:00 h</div> </div> <div class="schedule-row"> <div>every Sa</div> </div> </div>
    <h3>Address</h3> <div class="accordion"> <p>Kirche<br/>Münzplatz 3<br/>8001 Zurich</p> </div>`;
  assert.deepEqual(parseDetailPage(page(extra)), {
    genres: "Piano / Organ Music",
    summary: "Bach & Friends",
    description: "Line one\n\nLine two link",
    address: "Kirche, Münzplatz 3, 8001 Zurich",
    price: "CHF 10.00\nKids free",
    openingTimes: "every Th 16:00 - 19:00 h\nevery Sa",
  });
});

test("falls back to the meta address and rejects non-event pages", () => {
  const parsed = parseDetailPage(page());
  assert.equal(parsed?.address, "Münzplatz 3, 8001 Zurich, Schweiz");
  assert.equal(parsed?.price, null);
  assert.equal(parseDetailPage("<h1>Error 404</h1>"), null);
});

function testDb(events: [title: string, venue: string | null, date: string][]) {
  const db = new Database(":memory:");
  for (const file of ["001_init", "004_event_details"]) {
    db.exec(fs.readFileSync(new URL(`../db/migrations/${file}.sql`, import.meta.url), "utf-8"));
  }
  const insert = db.prepare(`INSERT INTO events (id, guidle_id, generated_id, title, category_raw, detail_url,
    first_show, venue, first_seen_at, last_seen_at, raw_json) VALUES (?, ?, '', ?, '', ?, ?, ?, '', '', '')`);
  events.forEach(([title, venue, date], i) => insert.run(String(i), i, title, `url-${i}`, date, venue));
  return db;
}

test("fetches each recurring event once, soonest first, and not again", async () => {
  const db = testDb([
    ["Later", "A", "2999-02-01"],
    ["Weekly", null, "2999-01-08"],
    ["Weekly", null, "2999-01-01"],
    ["Past", "A", "2000-01-01"],
  ]);
  const urls: string[] = [];
  const fetchPage = async (url: string) => (urls.push(url), page());
  assert.deepEqual(await syncEventDetails(db, { fetchPage, delayMs: 0 }), { fetched: 2, failed: 0 });
  assert.deepEqual(urls, ["url-2", "url-0"]);
  assert.deepEqual(await syncEventDetails(db, { fetchPage, delayMs: 0 }), { fetched: 0, failed: 0 });
});

test("retries failures next time and stops after five in a row", async () => {
  const db = testDb(Array.from({ length: 8 }, (_, i) => [`E${i}`, "V", `2999-01-0${i + 1}`]));
  const down = async () => {
    throw new Error("down");
  };
  assert.deepEqual(await syncEventDetails(db, { fetchPage: down, delayMs: 0 }), { fetched: 0, failed: 5 });
  const up = async () => page();
  assert.deepEqual(await syncEventDetails(db, { fetchPage: up, delayMs: 0 }), { fetched: 8, failed: 0 });
});
