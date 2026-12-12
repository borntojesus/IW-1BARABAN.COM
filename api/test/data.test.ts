import { describe, expect, it } from "vitest";
import { buildDataset, factProblem, readRaw } from "../src/data";
import { data, TODAY } from "./helpers";

describe("data loader", () => {
  it("keeps 8 to 12 UKGC operators and no offshore or surrendered brand", () => {
    expect(data.gbOperators.length).toBeGreaterThanOrEqual(8);
    expect(data.gbOperators.length).toBeLessThanOrEqual(12);
    const ids = data.gbOperators.map((o) => o.operator_id);
    for (const bad of ["stake", "bcgame", "bitstarz", "mr-green"]) expect(ids).not.toContain(bad);
    expect(data.blocked.map((b) => b.operator_id)).toEqual(expect.arrayContaining(["stake", "mr-green"]));
  });

  it("drops null, unsourced, stale and future facts", () => {
    const fact = (value: unknown, checked = "2026-12-01", source: string | null = "https://x.test/") => ({ value, source, checked });
    expect(factProblem(fact(null), TODAY)).toMatch(/not verified/);
    expect(factProblem(fact("a", "2026-12-01", null), TODAY)).toMatch(/source/);
    expect(factProblem(fact("a", "2026-09-01"), TODAY)).toMatch(/stale/);
    expect(factProblem(fact("a", "2027-01-01"), TODAY)).toMatch(/future/);
    expect(factProblem({ ...fact("a"), note: "unverified snippet" }, TODAY)).toMatch(/not verified/);
    expect(factProblem(fact("a"), TODAY)).toBeNull();
  });

  it("removes an operator from GB once its licence facts are 61 days old", () => {
    const raw = readRaw();
    const later = new Date("2027-02-12T12:00:00Z");
    const stale = buildDataset(raw.sportsbooks, raw.events, later);
    expect(stale.gbOperators.length).toBe(0);
  });

  it("knows Joshua vs Fury with synonyms and never an invented date", () => {
    const ev = data.events.find((e) => e.event_id === "joshua-fury");
    expect(ev?.synonyms).toEqual(expect.arrayContaining(["aj vs fury"]));
    for (const e of data.events) if (e.date) expect(e.date.source).toMatch(/^https?:\/\//);
  });
});
