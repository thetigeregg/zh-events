import { SvelteSet } from "svelte/reactivity";
import type { DateRangePreset, ViewMode } from "../types.js";

export const filters = $state({
  search: "",
  dateRange: "next7" as DateRangePreset,
  categories: new SvelteSet<string>(),
  view: "grid" as ViewMode,
  // Only meaningful (and only shown) in grid view — the departure board is
  // inherently a day-by-day listing, where grouping a recurring event across
  // its many days would fight the view's own purpose.
  groupRecurring: true,
  // The filter chips render as an overlay above the event list, so they
  // start closed on every viewport size rather than pre-covering the list.
  filtersOpen: false,
});

export function toggleFilters() {
  filters.filtersOpen = !filters.filtersOpen;
}

export function closeFilters() {
  filters.filtersOpen = false;
}

export function activeFilterCount(): number {
  // Date range is a persistent single-choice control (always some preset is
  // selected), not an optional filter layered on top — only category
  // selections count toward the badge.
  return filters.categories.size;
}

function toDateString(d: Date): string {
  // Use local date components, not toISOString() — that converts to UTC,
  // which is off by a day for any timezone ahead of UTC (e.g. Europe/Zurich)
  // once local midnight has already passed UTC midnight.
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function addDays(d: Date, days: number): Date {
  const copy = new Date(d);
  copy.setDate(copy.getDate() + days);
  return copy;
}

export function dateRangeFor(preset: DateRangePreset): { from?: string; to?: string } {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  switch (preset) {
    case "today":
      return { from: toDateString(today), to: toDateString(today) };
    case "tomorrow": {
      const tomorrow = addDays(today, 1);
      return { from: toDateString(tomorrow), to: toDateString(tomorrow) };
    }
    case "weekend": {
      const day = today.getDay(); // 0 = Sunday
      const daysUntilSaturday = (6 - day + 7) % 7;
      const saturday = addDays(today, daysUntilSaturday);
      const sunday = addDays(saturday, 1);
      return { from: toDateString(saturday), to: toDateString(sunday) };
    }
    case "next7":
      return { from: toDateString(today), to: toDateString(addDays(today, 7)) };
    case "next30":
      return { from: toDateString(today), to: toDateString(addDays(today, 30)) };
    case "all":
      return { from: toDateString(today) };
  }
}

export function toggleCategory(category: string) {
  if (filters.categories.has(category)) {
    filters.categories.delete(category);
  } else {
    filters.categories.add(category);
  }
}

export function toggleAllCategories(names: string[]) {
  const allSelected = names.length > 0 && names.every((name) => filters.categories.has(name));
  if (allSelected) {
    filters.categories.clear();
  } else {
    for (const name of names) filters.categories.add(name);
  }
}
