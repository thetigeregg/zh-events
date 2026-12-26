import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import Database from "better-sqlite3";
import { buildServer } from "../server.js";

process.env.LOG_LEVEL = "silent";

function testApp() {
  const db = new Database(":memory:");
  const dir = new URL("../../db/migrations/", import.meta.url);
  for (const file of fs.readdirSync(dir).sort()) db.exec(fs.readFileSync(new URL(file, dir), "utf-8"));
  db.exec(`INSERT INTO events (id, guidle_id, generated_id, title, category_raw, detail_url, first_show, venue,
    first_seen_at, last_seen_at, removed_at, raw_json)
    VALUES ('a', 7, '', 'Jam', 'Small stage', '', '2020-01-01', NULL, '', '', '2020-01-02', '')`);
  const app = buildServer(db);
  const put = (url: string, payload: object) => app.inject({ method: "PUT", url, payload });
  const taste = async () => (await app.inject("/api/taste")).json();
  return { db, put, taste };
}

test("profile starts empty, returns the latest and keeps history", async () => {
  const { db, put, taste } = testApp();
  assert.deepEqual(await taste(), { profile: null, updatedAt: null, feedback: [] });
  await put("/api/taste/profile", { profile: "Likes jazz" });
  await put("/api/taste/profile", { profile: "Likes jazz, not techno" });
  assert.equal((await taste()).profile, "Likes jazz, not techno");
  assert.equal((db.prepare("SELECT COUNT(*) AS n FROM taste_profiles").get() as { n: number }).n, 2);
  assert.equal((await put("/api/taste/profile", { profile: "  " })).statusCode, 400);
});

test("feedback works on past events, keeps notes when updated, and clears", async () => {
  const { put, taste } = testApp();
  await put("/api/taste/feedback", { guidleId: 7, reaction: "going", note: "with Sam" });
  await put("/api/taste/feedback", { guidleId: 7, reaction: "loved" });
  const { feedback } = await taste();
  assert.equal(feedback.length, 1);
  assert.deepEqual(
    [feedback[0].title, feedback[0].genres, feedback[0].reaction, feedback[0].note],
    ["Jam", "Small stage", "loved", "with Sam"],
  );
  assert.equal((await put("/api/taste/feedback", { guidleId: 7, reaction: "clear" })).json().cleared, true);
  assert.deepEqual((await taste()).feedback, []);
});

test("feedback accepts other events by title and rejects bad input", async () => {
  const { put, taste } = testApp();
  await put("/api/taste/feedback", { title: "Paléo", venue: "Nyon", reaction: "liked" });
  assert.equal((await taste()).feedback[0].title, "Paléo");
  assert.equal((await put("/api/taste/feedback", { reaction: "liked" })).statusCode, 400);
  assert.equal((await put("/api/taste/feedback", { guidleId: 7, reaction: "meh" })).statusCode, 400);
  assert.equal((await put("/api/taste/feedback", { guidleId: 999, reaction: "liked" })).statusCode, 404);
});
