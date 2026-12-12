/** Per-IP rate limit and the global daily model budget. In memory: one process, restarts reset them. */

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

export type LimitResult = { ok: true } | { ok: false; retry_after: number };

type Window = { hour: number[]; day: number[] };

export class RateLimiter {
  private seen = new Map<string, Window>();

  constructor(
    readonly perHour = 10,
    readonly perDay = 30,
  ) {}

  /** Counts the hit when allowed. `key` is a hash of the IP, never the IP itself. */
  hit(key: string, now = Date.now()): LimitResult {
    const w = this.seen.get(key) ?? { hour: [], day: [] };
    w.hour = w.hour.filter((t) => now - t < HOUR_MS);
    w.day = w.day.filter((t) => now - t < DAY_MS);
    this.seen.set(key, w);
    if (w.day.length >= this.perDay)
      return {
        ok: false,
        retry_after: Math.ceil((w.day[0]! + DAY_MS - now) / 1000),
      };
    if (w.hour.length >= this.perHour)
      return {
        ok: false,
        retry_after: Math.ceil((w.hour[0]! + HOUR_MS - now) / 1000),
      };
    w.hour.push(now);
    w.day.push(now);
    return { ok: true };
  }

  /** Drop idle keys so memory stays flat. */
  sweep(now = Date.now()): void {
    for (const [k, w] of this.seen)
      if (!w.day.some((t) => now - t < DAY_MS)) this.seen.delete(k);
  }
}

/** Model calls per UTC day across all visitors. Cache hits and templates do not count. */
export class DailyBudget {
  private day = "";
  private used = 0;

  constructor(readonly limit = 150) {}

  take(now = new Date()): boolean {
    const today = now.toISOString().slice(0, 10);
    if (today !== this.day) {
      this.day = today;
      this.used = 0;
    }
    if (this.used >= this.limit) return false;
    this.used++;
    return true;
  }

  get spent(): number {
    return this.used;
  }
}

/** TTL map: model answers by cache key, and turn state by response id. */
export class TtlMap<V> {
  private items = new Map<string, { value: V; until: number }>();

  constructor(
    readonly ttlMs: number,
    readonly maxItems = 5000,
  ) {}

  get(key: string, now = Date.now()): V | undefined {
    const item = this.items.get(key);
    if (!item) return undefined;
    if (item.until <= now) {
      this.items.delete(key);
      return undefined;
    }
    return item.value;
  }

  set(key: string, value: V, now = Date.now()): void {
    if (this.items.size >= this.maxItems) {
      const oldest = this.items.keys().next().value;
      if (oldest !== undefined) this.items.delete(oldest);
    }
    this.items.set(key, { value, until: now + this.ttlMs });
  }

  clear(): void {
    this.items.clear();
  }
}
