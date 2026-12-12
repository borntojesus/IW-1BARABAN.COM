import { createHash } from "node:crypto";
import { appendFileSync, mkdirSync, readdirSync, unlinkSync } from "node:fs";
import path from "node:path";

/**
 * JSON lines, one file per UTC day in LOG_DIR. Never the IP. Session ids are
 * hashed. Question text is kept for evals and pruned after RETENTION_DAYS.
 */
export const RETENTION_DAYS = 30;

export type LogEvent = Record<string, unknown> & { event: string };
export type Logger = { log(e: LogEvent): void; warn(msg: string): void };

export function hashId(value: string, salt = ""): string {
  return createHash("sha256")
    .update(salt + value)
    .digest("hex")
    .slice(0, 16);
}

export function createLogger(dir: string | undefined, stdout = true): Logger {
  if (dir) mkdirSync(dir, { recursive: true });
  const write = (e: Record<string, unknown>) => {
    const line = JSON.stringify({ ts: new Date().toISOString(), ...e });
    if (stdout) console.log(line);
    if (dir) {
      try {
        appendFileSync(
          path.join(dir, `${line.slice(7, 17)}.jsonl`),
          line + "\n",
        );
      } catch {
        // Logging must never break an answer.
      }
    }
  };
  return { log: write, warn: (msg) => write({ event: "warn", msg }) };
}

export function memoryLogger(): Logger & { events: LogEvent[] } {
  const events: LogEvent[] = [];
  return {
    events,
    log: (e) => events.push(e),
    warn: (msg) => events.push({ event: "warn", msg }),
  };
}

/** Deletes day files older than RETENTION_DAYS. Returns the removed names. */
export function pruneLogs(
  dir: string,
  now = new Date(),
  days = RETENTION_DAYS,
): string[] {
  const cutoff = new Date(now.getTime() - days * 86_400_000)
    .toISOString()
    .slice(0, 10);
  const removed: string[] = [];
  let names: string[] = [];
  try {
    names = readdirSync(dir);
  } catch {
    return removed;
  }
  for (const name of names) {
    const m = /^(\d{4}-\d{2}-\d{2})\.jsonl$/.exec(name);
    if (m && m[1]! < cutoff) {
      unlinkSync(path.join(dir, name));
      removed.push(name);
    }
  }
  return removed;
}
