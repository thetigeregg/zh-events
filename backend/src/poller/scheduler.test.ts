import assert from "node:assert/strict";
import { test } from "node:test";
import { msUntilNextPoll } from "./scheduler.js";

const MIN = 60_000;
const next = (iso: string, days = 1) => msUntilNextPoll(new Date(iso), days, "Europe/Zurich") / MIN;

test("next poll is at 00:20 Zürich time", () => {
  assert.equal(next("2026-12-26T13:00:00Z"), 10 * 60 + 20); // 14:00 local
  assert.equal(next("2026-12-25T23:05:00Z"), 15); // 00:05 local
  assert.equal(next("2026-12-25T23:20:00Z"), 24 * 60); // exactly 00:20 local
  assert.equal(next("2026-07-01T21:00:00Z"), 80); // 23:00 local, summer time
  assert.equal(next("2026-12-26T13:00:00Z", 3), 2 * 24 * 60 + 10 * 60 + 20);
});
