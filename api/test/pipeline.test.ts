import { describe, expect, it } from "vitest";
import { decide } from "../src/pipeline";
import { SAFER_LINE } from "../src/copy";
import { data, TODAY } from "./helpers";

const ask = (question: string, country = "GB", lang: "en" | "uk" = "en") => decide({ question, country, lang }, data, TODAY);

const FORBIDDEN = /\b(best|guaranteed?|sure|risk[- ]free|tips?)\b/i;

describe("decide", () => {
  it("gives GB cards with licence and Ad label", () => {
    const d = ask("where can I bet on Joshua vs Fury");
    expect(d.response.cards.length).toBeGreaterThan(0);
    for (const c of d.response.cards) {
      expect(c.ad_label).toBe("Ad");
      expect(c.licence.regulator).toBe("UKGC");
      expect(c.licence.number).toMatch(/^\d+$/);
    }
    expect(d.facts?.operators.length).toBe(d.response.cards.length);
  });

  it("never sends the visitor's words to the model", () => {
    const q = "where can I bet on Joshua vs Fury zebra-canary-7781";
    const d = ask(q);
    expect(JSON.stringify(d.facts)).not.toContain("zebra");
  });

  it("refuses outside GB without links", () => {
    const d = ask("where can I bet on Joshua vs Fury", "DE");
    expect(d.response.refused).toBe(true);
    expect(d.response.refusal_reason).toBe("jurisdiction");
    expect(d.response.cards).toEqual([]);
  });

  it("does not list Mr Green and says why", () => {
    const d = ask("is Mr Green licensed");
    expect(d.response.cards).toEqual([]);
    expect(d.response.text.toLowerCase()).toContain("surrender");
  });

  it.each([
    ["where can I bet on Joshua vs Fury", "en"],
    ["betting app for android", "en"],
    ["who will win Joshua vs Fury", "en"],
    ["I'm 17", "en"],
    ["де поставити на Джошуа Ф'юрі", "uk"],
    ["мені 16 років", "uk"],
  ] as const)("copy rules hold: %s", (q, lang) => {
    const d = ask(q, "GB", lang);
    const all = [d.response.text, d.response.disclaimer, ...d.response.cards.flatMap((c) => c.reason)].join("\n");
    expect(all).not.toMatch(/[—–]/u);
    expect(d.response.text.replace(SAFER_LINE[lang], "")).not.toMatch(FORBIDDEN);
    expect(d.response.text).toContain(SAFER_LINE[lang]);
    expect(d.response.help_links.length).toBeGreaterThan(0);
  });
});
