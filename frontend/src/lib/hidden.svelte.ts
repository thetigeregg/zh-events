import { SvelteMap } from "svelte/reactivity";
import { updateSettings } from "../api.js";
import type { EventItem } from "../types.js";

// Hidden by (title, venue), not the raw event id — a recurring event's
// occurrences each get a different backend id (see events API's group=event
// design), so hiding "today's" id would leave every other date of the same
// series visible. Title+venue is the same heuristic already used to group
// recurring events together, and stays stable across occurrences.
export interface HiddenEventInfo {
  title: string;
  translatedTitle: string | null;
  venue: string | null;
  imageUrl: string | null;
  detailUrl: string;
  firstShow: string;
  hiddenAt: string;
}

export function hiddenEventKey(event: Pick<EventItem, "title" | "venue">): string {
  return `${event.title}::${event.venue ?? ""}`;
}

export const hiddenEvents = new SvelteMap<string, HiddenEventInfo>();

function persist() {
  void updateSettings({ hiddenEvents: Object.fromEntries(hiddenEvents) });
}

// Called once by the settings bootstrap once the server value has loaded.
export function hydrateHiddenEvents(entries: Record<string, HiddenEventInfo>) {
  hiddenEvents.clear();
  for (const [key, value] of Object.entries(entries)) {
    hiddenEvents.set(key, value);
  }
}

export function isHidden(event: Pick<EventItem, "title" | "venue">): boolean {
  return hiddenEvents.has(hiddenEventKey(event));
}

export function hideEvent(event: EventItem) {
  hiddenEvents.set(hiddenEventKey(event), {
    title: event.title,
    translatedTitle: event.translatedTitle,
    venue: event.venue,
    imageUrl: event.imageUrl,
    detailUrl: event.detailUrl,
    firstShow: event.firstShow,
    hiddenAt: new Date().toISOString(),
  });
  persist();
}

export function unhideEvent(key: string) {
  hiddenEvents.delete(key);
  persist();
}
