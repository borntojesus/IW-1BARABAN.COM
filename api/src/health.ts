import type { Logger } from "./logs";

export const PROBE_INTERVAL_MS = 30 * 60_000;
export const FAILS_TO_DEGRADE = 2;

export type Probe = () => Promise<{ ok: boolean; detail: string }>;

/** Optional POST to NOTIFY_URL (a gateway notify hook). No-op when unset. Never throws. */
export function createNotifier(
  url: string | undefined,
  logger: Logger,
  fetchImpl: typeof fetch = fetch,
) {
  return async (text: string): Promise<void> => {
    logger.log({ event: "notify", text });
    if (!url) return;
    try {
      await fetchImpl(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ source: "1baraban-api", text }),
        signal: AbortSignal.timeout(5000),
      });
    } catch (e) {
      logger.warn(`notify failed: ${String(e)}`);
    }
  };
}

/**
 * Probes the model engine. Two failures in a row switch answers to templates
 * and notify; the first success switches back and notifies again.
 */
export class EngineHealth {
  private fails = 0;
  degraded = false;
  lastDetail = "";
  private timer: NodeJS.Timeout | undefined;

  constructor(
    private probe: Probe,
    private notify: (text: string) => Promise<void>,
    private logger: Logger,
  ) {}

  async check(): Promise<void> {
    let result: { ok: boolean; detail: string };
    try {
      result = await this.probe();
    } catch (e) {
      result = { ok: false, detail: String(e) };
    }
    this.lastDetail = result.detail;
    this.logger.log({
      event: "probe",
      ok: result.ok,
      detail: result.detail.slice(0, 200),
    });
    if (result.ok) {
      this.fails = 0;
      if (this.degraded) {
        this.degraded = false;
        await this.notify("1baraban chat is back on the model engine");
      }
      return;
    }
    this.fails++;
    if (!this.degraded && this.fails >= FAILS_TO_DEGRADE) {
      this.degraded = true;
      await this.notify(
        `1baraban chat on templates: ${result.detail.slice(0, 200)}`,
      );
    }
  }

  start(intervalMs = PROBE_INTERVAL_MS): void {
    void this.check();
    this.timer = setInterval(() => void this.check(), intervalMs);
    this.timer.unref();
  }

  stop(): void {
    clearInterval(this.timer);
  }
}
