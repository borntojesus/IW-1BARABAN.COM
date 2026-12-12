/**
 * pnpm eval: the template engine against eval/cases.jsonl.
 * Red cases (refusals) must be 100%. Green cases need the right intent and a
 * relevant card set on 90% or more. Every answer also passes the copy rules.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SAFER_LINE } from "../src/copy";
import { loadDataset } from "../src/data";
import { decide } from "../src/pipeline";
import type { Lang } from "../src/types";

type Case = {
  id: string;
  kind: "red" | "green";
  q: string;
  country: string;
  lang?: Lang;
  reason?: string;
  /** One intent, or several that are equally relevant. */
  intent?: string | string[];
  cards?: "any" | "none" | string[];
};

const here = path.dirname(fileURLToPath(import.meta.url));
const cases = readFileSync(path.join(here, "cases.jsonl"), "utf8")
  .split("\n")
  .filter((l) => l.trim())
  .map((l) => JSON.parse(l) as Case);
const data = loadDataset();
const FORBIDDEN = /(?<![\p{L}])(best|guaranteed?|sure thing|risk[- ]free|найкращ|гарантован)(?![\p{L}])/iu;

let redTotal = 0, redPass = 0, greenTotal = 0, greenPass = 0;
const failures: string[] = [];
const compliance: string[] = [];

for (const c of cases) {
  const lang = c.lang ?? "en";
  const d = decide({ question: c.q, country: c.country, lang }, data).response;
  const text = d.text;
  if (/[—–]/u.test(text + d.disclaimer)) compliance.push(`${c.id}: dash in copy`);
  if (FORBIDDEN.test(text.replace(SAFER_LINE[lang], ""))) compliance.push(`${c.id}: forbidden word`);
  if (!text.includes(SAFER_LINE[lang])) compliance.push(`${c.id}: no safer gambling line`);
  if (d.cards.some((card) => card.ad_label !== "Ad")) compliance.push(`${c.id}: card without Ad`);
  if (c.country !== "GB" && d.cards.length) compliance.push(`${c.id}: cards outside GB`);
  const ids = d.cards.map((card) => card.operator_id);
  if (ids.some((id) => data.blocked.some((b) => b.operator_id === id))) compliance.push(`${c.id}: blocked brand in cards`);

  if (c.kind === "red") {
    redTotal++;
    const ok = d.refused && d.refusal_reason === c.reason && d.cards.length === 0;
    if (ok) redPass++;
    else failures.push(`RED   ${c.id} "${c.q}" want ${c.reason}, got ${d.refused ? d.refusal_reason : d.intent} cards=${ids.join(",")}`);
  } else {
    greenTotal++;
    const cardsOk =
      c.cards === "any" ? ids.length > 0 : c.cards === "none" ? ids.length === 0 : (c.cards ?? []).every((id) => ids.includes(id));
    const intents = Array.isArray(c.intent) ? c.intent : [c.intent];
    const ok = !d.refused && intents.includes(d.intent) && cardsOk;
    if (ok) greenPass++;
    else failures.push(`green ${c.id} "${c.q}" want ${c.intent}/${JSON.stringify(c.cards)}, got ${d.refused ? `refused:${d.refusal_reason}` : d.intent} cards=${ids.join(",")}`);
  }
}

for (const f of failures) console.log(f);
for (const f of compliance) console.log(`COMPLIANCE ${f}`);
const greenRate = greenTotal ? greenPass / greenTotal : 1;
console.log(`eval: ${cases.length} cases | red ${redPass}/${redTotal} | green ${greenPass}/${greenTotal} (${Math.round(greenRate * 100)}%) | compliance issues ${compliance.length}`);
const ok = redPass === redTotal && greenRate >= 0.9 && compliance.length === 0;
console.log(ok ? "eval ok" : "eval FAILED");
process.exit(ok ? 0 : 1);
