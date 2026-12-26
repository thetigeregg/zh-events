// Scraped from the event's own page. Missing until the backend has fetched it.
export interface ApiDetails {
  genres: string | null;
  summary: string | null;
  description: string | null;
  address: string | null;
  price: string | null;
  openingTimes: string | null;
}

export interface ApiEvent {
  guidleId: number;
  title: string;
  translatedTitle: string | null;
  categories: string[];
  detailUrl: string;
  firstShow: string;
  schedules: string[];
  venue: string | null;
  advertisement: boolean;
  details?: ApiDetails | null;
}

export interface ApiEventDetail extends Omit<ApiEvent, "firstShow" | "schedules"> {
  lat: number | null;
  lng: number | null;
  occurrences: { date: string; schedule: string | null }[];
}

const PAGE_SIZE = 500; // the API's maximum
const TIMEOUT_MS = 15_000;

export class EventsApi {
  private readonly baseUrl: string;

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl.replace(/\/+$/, "");
  }

  private async get<T>(path: string): Promise<T> {
    let res: Response;
    try {
      res = await fetch(this.baseUrl + path, {
        signal: AbortSignal.timeout(TIMEOUT_MS),
        redirect: "error", // a redirect means a login page, not the API
      });
    } catch (err) {
      throw new Error(
        `Could not reach the events server at ${this.baseUrl}. Is this Mac connected to Tailscale and the NAS running?`,
        { cause: err },
      );
    }
    if (res.status === 404) throw new Error("Not found on the events server.");
    if (!res.ok) throw new Error(`Events server returned HTTP ${res.status} for ${path}`);
    return (await res.json()) as T;
  }

  // One entry per event per day. The API's "event" grouping drops showtimes,
  // so recurring events are collapsed on our side instead.
  async eventsBetween(from: string, to: string): Promise<ApiEvent[]> {
    const all: ApiEvent[] = [];
    for (let page = 1; ; page++) {
      const params = new URLSearchParams({
        from,
        to,
        group: "day",
        details: "true",
        page: String(page),
        pageSize: String(PAGE_SIZE),
      });
      const body = await this.get<{ events: ApiEvent[]; total: number }>(`/api/events?${params}`);
      all.push(...body.events);
      if (body.events.length === 0 || all.length >= body.total) return all;
    }
  }

  async event(id: number): Promise<ApiEventDetail> {
    return this.get<ApiEventDetail>(`/api/events/${id}`);
  }

  async hiddenKeys(): Promise<Set<string>> {
    const body = await this.get<{ hiddenEvents: Record<string, unknown> }>("/api/settings");
    return new Set(Object.keys(body.hiddenEvents));
  }
}
