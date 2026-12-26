import type Database from "better-sqlite3";
import { config } from "../config.js";
import { logger } from "../logger.js";
import { runPollCycle } from "./poll.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const RETRY_DELAY_MS = 60_000;
// Guidle dates ongoing events (e.g. daily exhibitions) with the day they were
// fetched on, so they drop out of "today" at midnight until the next poll.
// Poll early in the day, but after Guidle's 15-minute cache has turned over.
const POLL_TIME_MS = 20 * 60_000; // 00:20 local time

// A DST change makes one run an hour early or late; the next one corrects it.
export function msUntilNextPoll(now: Date, intervalDays: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const part = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const timeOfDayMs = ((part("hour") * 60 + part("minute")) * 60 + part("second")) * 1000;
  const untilNext = POLL_TIME_MS - timeOfDayMs;
  return (untilNext > 0 ? untilNext : untilNext + DAY_MS) + (intervalDays - 1) * DAY_MS;
}

export function startScheduler(db: Database.Database): void {
  async function cycle() {
    let nextDelay = RETRY_DELAY_MS;
    try {
      const { success } = await runPollCycle(db);
      if (success) {
        nextDelay = msUntilNextPoll(new Date(), config.refreshIntervalDays, config.timezone);
      }
    } catch (err) {
      logger.error({ err }, "unexpected error running poll cycle");
    } finally {
      setTimeout(cycle, nextDelay);
    }
  }

  // Fire immediately so a fresh DB isn't empty, then reschedule once
  // each cycle *finishes* (or after a short backoff on failure) — avoids overlapping runs if a cycle runs long.
  void cycle();
}
