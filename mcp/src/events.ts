import type { ApiDetails, ApiEvent, ApiEventDetail, Taste } from "./api.ts";

export interface EventSummary {
  id: number;
  title: string;
  translatedTitle: string | null;
  venue: string | null;
  categories: string[];
  url: string;
  advertisement: boolean;
  dates: { date: string; times: string[] }[];
  details: ApiDetails | null;
}

const MAX_DATES_SHOWN = 6;
const MAX_SUMMARY_LENGTH = 200;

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
        id: e.guidleId,
        title: e.title,
        translatedTitle: e.translatedTitle,
        venue: e.venue,
        categories: e.categories,
        url: e.detailUrl,
        advertisement: e.advertisement,
        dates: [],
        details: e.details ?? null,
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
    const { genres, summary, description, address } = event.details ?? {};
    const haystack = [
      event.title,
      event.translatedTitle,
      event.venue,
      ...event.categories,
      genres,
      summary,
      description,
      address,
    ]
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

function shorten(text: string): string {
  const line = text.replace(/\s+/g, " ").trim();
  return line.length > MAX_SUMMARY_LENGTH ? `${line.slice(0, MAX_SUMMARY_LENGTH - 1).trimEnd()}…` : line;
}

function heading(event: Pick<EventSummary, "title" | "translatedTitle" | "advertisement">): string {
  const translated =
    event.translatedTitle && event.translatedTitle !== event.title
      ? ` (English: ${event.translatedTitle})`
      : "";
  return `${event.title}${translated}${event.advertisement ? " [sponsored]" : ""}`;
}

export function formatEvent(event: EventSummary): string {
  const dates = event.dates
    .slice(0, MAX_DATES_SHOWN)
    .map((d) => [withWeekday(d.date), d.times.join(", ")].filter(Boolean).join(" "));
  const more = event.dates.length - MAX_DATES_SHOWN;
  if (more > 0) dates.push(`+${more} more dates in range`);
  const d = event.details;
  // The address already starts with the venue name when it has one.
  const place = d?.address ?? event.venue ?? "venue unknown";
  const venue = event.venue && !place.includes(event.venue) ? `${event.venue}, ` : "";
  const blurb = d?.summary ?? d?.description;
  return [
    `- [${event.id}] ${heading(event)}`,
    `  ${venue}${place} | ${d?.genres ?? event.categories.join(", ")} | ${dates.join("; ")}`,
    // Ongoing and multi-day events: the dates above don't tell the whole story.
    ...(d?.openingTimes && /daily|every| to /i.test(d.openingTimes)
      ? [`  Runs: ${shorten(d.openingTimes.replace(/\n+/g, "; "))}`]
      : []),
    ...(blurb ? [`  ${shorten(blurb)}`] : []),
    ...(d?.price ? [`  Price: ${shorten(d.price)}`] : []),
    `  ${event.url}`,
  ].join("\n");
}

export function formatDetail(event: ApiEventDetail): string {
  const d = event.details;
  const dates = event.occurrences.map((o) => [withWeekday(o.date), o.schedule].filter(Boolean).join(" "));
  const fields: [string, string | null | undefined][] = [
    ["Venue", event.venue],
    ["Address", d?.address],
    ["Map", event.lat && event.lng ? `https://www.google.com/maps?q=${event.lat},${event.lng}` : null],
    ["Genres", d?.genres],
    ["Categories", event.categories.join(", ")],
    ["Upcoming dates", dates.join("; ") || "none"],
    ["Schedule", d?.openingTimes?.replace(/\n+/g, "; ")],
    ["Price", d?.price],
    ["Page", event.detailUrl],
  ];
  return [
    heading(event),
    ...fields.filter(([, value]) => value).map(([name, value]) => `${name}: ${value}`),
    "",
    [d?.summary, d?.description].filter(Boolean).join("\n\n") || "No description available yet.",
  ].join("\n");
}

export function formatTaste(taste: Taste, hiddenKeys: Set<string>): string {
  const lines = [
    taste.profile
      ? `Profile (updated ${taste.updatedAt?.slice(0, 10)}):\n${taste.profile}`
      : "No taste profile yet. Still answer the user's question, then offer to set one up with two or three short questions.",
  ];
  if (taste.feedback.length > 0) {
    lines.push(
      "",
      "Reactions to events, newest first:",
      ...taste.feedback.map((f) => {
        const about = [f.venue, f.genres].filter(Boolean).join(" | ");
        return `- ${f.reaction}: ${f.title}${about ? ` (${about})` : ""}${f.note ? ` - "${f.note}"` : ""} [${f.updatedAt.slice(0, 10)}]`;
      }),
    );
  }
  // Only useful as a starting point; real preferences replace it.
  if (!taste.profile && hiddenKeys.size > 0) {
    lines.push(
      "",
      "Events the user hid in the web app (title::venue). Weak evidence: many were hidden just to tidy the list, so ask rather than assume dislikes:",
      ...[...hiddenKeys].map((key) => `- ${key}`),
    );
  }
  return lines.join("\n");
}
