import { describe, expect, it } from "vitest";
import { decide } from "../src/pipeline";
import { validate, type ModelOutput } from "../src/validator";
import { buildPrompt } from "../src/prompt";
import { data, TODAY } from "./helpers";

const facts = decide({ question: "where can I bet on Joshua vs Fury", country: "GB", lang: "en" }, data, TODAY).facts!;
const names = facts.operators.map((o) => o.name);
const ids = facts.operators.map((o) => o.operator_id);
const ok = (text: string, extra: Partial<ModelOutput> = {}): ModelOutput => ({
  text: `${text}\n\n${facts.safer_line}`,
  operator_ids: ids,
  links: [],
  refused: false,
  ...extra,
});

describe("validator", () => {
  it("accepts a plain rewrite using only the facts", () => {
    const v = validate(ok(`Joshua vs Fury has already taken place. ${names.join(", ")} hold UKGC licences.`), facts, data);
    expect(v).toMatchObject({ ok: true });
  });

  it.each([
    ["unknown operator", ok(`Try ${names[0]} or Betfred.`)],
    ["offshore brand", ok(`${names[0]} or Stake.`)],
    ["number not in facts", ok(`${names[0]} pays out in 24 hours.`)],
    ["superlative", ok(`${names[0]} is the best choice.`)],
    ["guarantee", ok(`${names[0]} guaranteed payouts.`)],
    ["dash", ok(`${names[0]} — licensed.`)],
    ["raw URL", ok(`${names[0]} at https://evil.example`)],
    ["unknown domain", ok(`${names[0]} at evil.com`)],
    ["missing safer line", { text: names[0]!, operator_ids: ids, links: [], refused: false }],
    ["ids out of order", ok(names.join(", "), { operator_ids: [...ids].reverse() })],
    ["foreign id", ok(names.join(", "), { operator_ids: ["stake"] })],
    ["invented link", ok(names[0]!, { links: [{ operator_id: ids[0]!, href: "/go/x" }] })],
    ["refused", ok("x", { refused: true })],
  ])("rejects %s", (_name, output) => {
    expect(validate(output, facts, data).ok).toBe(false);
  });

  it("prompt carries facts, not the question", () => {
    const p = buildPrompt(facts);
    expect(p).toContain(facts.safer_line);
    expect(p).not.toContain("where can I bet");
  });
});
