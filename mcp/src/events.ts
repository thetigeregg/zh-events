import type { ApiEvent } from "./api.ts";

export interface EventSummary {
  title: string;
  translatedTitle: string | null;
  venue: string | null;
  categories: string[];
  url: string;
  advertisement: boolean;
  dates: { date: string; times: string[] }[];
}

const MAX_DATES_SHOWN = 6;

// Must match hiddenEventKey in frontend/src/lib/hidden.svelte.ts.
export function eventKey(event: { title: string; venue: string | null }): string {
  return `${event.title}::${event.venue ?? ""}`;
}

// Collapses a recurring event's occurrences into one entry listing its dates.
export function collapse(events: ApiEvent[]): EventSummary[] {
  const byKey = new Map<string, EventSummary>();
  for (const e of events) {
    const key = eventKey(e);
    let summary = byKey.get(key);
    if (!summary) {
      summary = {
        title: e.title,
        translatedTitle: e.translatedTitle,
        venue: e.venue,
        categories: e.categories,
        url: e.detailUrl,
        advertisement: e.advertisement,
        dates: [],
      };
      byKey.set(key, summary);
    }
    const day = summary.dates.find((d) => d.date === e.firstShow);
    if (day) day.times = [...new Set([...day.times, ...e.schedules])].sort();
    else summary.dates.push({ date: e.firstShow, times: [...e.schedules].sort() });
  }
  return [...byKey.values()];
}

export function matches(event: EventSummary, query?: string, categories?: string[]): boolean {
  if (query) {
    const haystack = [event.title, event.translatedTitle, event.venue, ...event.categories]
      .join(" ")
      .toLowerCase();
    if (!query.toLowerCase().split(/\s+/).every((word) => haystack.includes(word))) return false;
  }
  if (categories?.length) {
    const wanted = categories.map((c) => c.toLowerCase());
    if (!event.categories.some((c) => wanted.includes(c.toLowerCase()))) return false;
  }
  return true;
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function withWeekday(date: string): string {
  const weekday = new Intl.DateTimeFormat("en-GB", { weekday: "short", timeZone: "UTC" });
  return `${weekday.format(new Date(`${date}T00:00:00Z`))} ${date}`;
}

export function zurichNow(now = new Date()): { date: string; time: string } {
  const timeZone = "Europe/Zurich";
  return {
    date: new Intl.DateTimeFormat("en-CA", { timeZone }).format(now),
    time: new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit" }).format(now),
  };
}

export function formatEvent(event: EventSummary): string {
  const translated =
    event.translatedTitle && event.translatedTitle !== event.title
      ? ` (English: ${event.translatedTitle})`
      : "";
  const dates = event.dates
    .slice(0, MAX_DATES_SHOWN)
    .map((d) => [withWeekday(d.date), d.times.join(", ")].filter(Boolean).join(" "));
  const more = event.dates.length - MAX_DATES_SHOWN;
  if (more > 0) dates.push(`+${more} more dates in range`);
  return [
    `- ${event.title}${translated}${event.advertisement ? " [sponsored]" : ""}`,
    `  ${event.venue ?? "venue unknown"} | ${event.categories.join(", ")} | ${dates.join("; ")}`,
    `  ${event.url}`,
  ].join("\n");
}
