import { type HTMLElement, parse } from "node-html-parser";

export interface EventDetails {
  genres: string | null;
  summary: string | null;
  description: string | null;
  address: string | null;
  price: string | null;
  // As written on the page, one line per row, e.g. "Daily" or
  // "every Th 16:00 - 19:00 h". The list API gives ongoing events only the
  // date it was polled on.
  openingTimes: string | null;
}

function textOf(el: HTMLElement | null | undefined): string | null {
  if (!el) return null;
  const text = el.text
    .replace(/\u00a0/g, " ")
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return text || null;
}

// Returns null if the page isn't an event page (e.g. an error page served
// with HTTP 200), so the caller never stores a blank as if it were real.
export function parseDetailPage(html: string): EventDetails | null {
  // Source newlines are just whitespace; the real line breaks are <br> and
  // the rows of the "Date" section.
  const root = parse(
    html
      .replace(/\r?\n/g, " ")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<div class="schedule-row/g, "\n$&"),
  );
  if (!root.querySelector('[itemprop="summary"]')) return null;

  // Sidebar sections: <h3>Price</h3><div class="accordion"><p>…</p></div>
  const section = (heading: string) => {
    const h3 = root.querySelectorAll("h3").find((el) => el.text.trim() === heading);
    return textOf(h3?.nextElementSibling);
  };

  const address =
    section("Address")?.replace(/\n+/g, ", ") ??
    root.querySelector('meta[name="geo.placename"]')?.getAttribute("content")?.replace(/,\s*/g, ", ").trim();

  return {
    genres: textOf(root.querySelector('[itemprop="eventType"]')),
    summary: textOf(root.querySelector(".short-description")),
    description: textOf(root.querySelector('[itemprop="description"]')),
    address: address || null,
    price: section("Price"),
    openingTimes: section("Date"),
  };
}
