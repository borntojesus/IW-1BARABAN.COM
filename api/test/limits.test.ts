import { mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DailyBudget, RateLimiter } from "../src/limits";
import { pruneLogs } from "../src/logs";

describe("limits and retention", () => {
  it("30 per day per IP", () => {
    const r = new RateLimiter(100, 30);
    const t = Date.UTC(2026, 11, 12);
    for (let i = 0; i < 30; i++) expect(r.hit("k", t + i * 1000).ok).toBe(true);
    expect(r.hit("k", t + 40_000).ok).toBe(false);
    expect(r.hit("other", t).ok).toBe(true);
  });

  it("global daily budget resets by UTC day", () => {
    const b = new DailyBudget(2);
    const d = new Date("2026-12-12T10:00:00Z");
    expect([b.take(d), b.take(d), b.take(d)]).toEqual([true, true, false]);
    expect(b.take(new Date("2026-12-13T00:01:00Z"))).toBe(true);
  });

  it("prunes log files older than 30 days", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "logs-"));
    for (const n of ["2026-11-01.jsonl", "2026-11-20.jsonl", "2026-12-12.jsonl", "keep.txt"]) writeFileSync(path.join(dir, n), "");
    expect(pruneLogs(dir, new Date("2026-12-12T00:00:00Z"))).toEqual(["2026-11-01.jsonl"]);
    expect(readdirSync(dir).sort()).toEqual(["2026-11-20.jsonl", "2026-12-12.jsonl", "keep.txt"]);
  });
});
