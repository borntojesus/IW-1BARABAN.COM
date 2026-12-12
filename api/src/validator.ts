import type { Dataset } from "./data";
import type { ModelFacts } from "./pipeline";
import { matchBrand, normalize } from "./router";

/** What the model must return (also passed to `codex exec --output-schema`). */
export type ModelOutput = {
  text: string;
  operator_ids: string[];
  links: { operator_id: string; href: string }[];
  refused: boolean;
};

export const OUTPUT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["text", "operator_ids", "links", "refused"],
  properties: {
    text: { type: "string" },
    operator_ids: { type: "array", items: { type: "string" } },
    links: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["operator_id", "href"],
        properties: {
          operator_id: { type: "string" },
          href: { type: "string" },
        },
      },
    },
    refused: { type: "boolean" },
  },
} as const;

export const MAX_MODEL_WORDS = 90;

/** Numbers always allowed: age limit and the helpline. */
const NUMBER_WHITELIST = new Set(["18", "0808", "8020", "133"]);
const DOMAIN_WHITELIST = new Set([
  "begambleaware.org",
  "gamstop.co.uk",
  "gamcare.org.uk",
  "1baraban.com",
]);

/** Superlatives, certainty and advice words that never appear in a model answer. */
const FORBIDDEN = new RegExp(
  "(?<![\\p{L}])(?:best|top|guaranteed?|guarantees|risk[- ]free|sure|surest|tips?|tipster|predictions?|predict|free|winner|win big|easy money|fastest|instant|cheapest|найкращ|гарантов|безкоштовн|прогноз|виграш)(?![\\p{L}])",
  "iu",
);
/** No bonus or offer talk: we never pass bonus facts to the model. */
const OFFER_WORDS =
  /(?<![\p{L}])(?:bonus|bonuses|offer|offers|promo|promotion|free bets?|бонус|акці)(?![\p{L}])/iu;
const DASHES = /[—–]| - |--/u;
const URLISH =
  /\b(?:https?:\/\/)?(?:www\.)?([a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|co\.uk|org|uk|net|io|bet))\b/giu;

/** Capitalised words a rewrite may use mid sentence without them being in the facts. */
const CAPITALISED_OK = new Set([
  "I", "UK", "GB", "UKGC", "Great", "Britain", "British", "England", "Gambling", "Commission", "Ad",
  "App", "Store", "Apple", "Google", "Play", "Android", "iOS", "iPhone", "National", "Helpline",
  "BeGambleAware", "BeGambleAware.org", "GAMSTOP", "GAMSTOP.co.uk", "GamCare",
]);

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export type Verdict =
  { ok: true; output: ModelOutput } | { ok: false; reason: string };

export function parseModelOutput(raw: unknown): ModelOutput | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.text !== "string" || typeof o.refused !== "boolean") return null;
  if (
    !Array.isArray(o.operator_ids) ||
    !o.operator_ids.every((x) => typeof x === "string")
  )
    return null;
  if (
    !Array.isArray(o.links) ||
    !o.links.every(
      (l) =>
        l &&
        typeof l === "object" &&
        typeof (l as never)["operator_id"] === "string" &&
        typeof (l as never)["href"] === "string",
    )
  )
    return null;
  return o as unknown as ModelOutput;
}

/**
 * Any doubt keeps the template. Rejections are logged with the reason so the
 * eval (P4) can tune the prompt.
 */
export function validate(
  output: ModelOutput,
  facts: ModelFacts,
  data: Dataset,
): Verdict {
  if (output.refused) return { ok: false, reason: "model refused" };
  const text = output.text.trim();
  if (!text) return { ok: false, reason: "empty text" };

  const given = facts.operators.map((o) => o.operator_id);
  // operator_ids: subset of the given ones, in rank order.
  let cursor = 0;
  for (const id of output.operator_ids) {
    const at = given.indexOf(id, cursor);
    if (at === -1)
      return { ok: false, reason: `operator_ids not a ranked subset: ${id}` };
    cursor = at + 1;
  }
  for (const link of output.links) {
    const op = facts.operators.find((o) => o.operator_id === link.operator_id);
    if (!op || op.href === null || op.href !== link.href)
      return {
        ok: false,
        reason: `unknown link ${link.operator_id} ${link.href}`,
      };
  }

  if (!text.includes(facts.safer_line))
    return { ok: false, reason: "safer gambling line missing" };
  const body = text.replace(facts.safer_line, " ");
  const words = body.split(/\s+/).filter(Boolean).length;
  if (words > MAX_MODEL_WORDS)
    return { ok: false, reason: `too long (${words} words)` };
  if (DASHES.test(text))
    return { ok: false, reason: "dash used as punctuation" };
  const forbidden = body.match(FORBIDDEN);
  if (forbidden)
    return { ok: false, reason: `forbidden word: ${forbidden[0]}` };
  const offer = body.match(OFFER_WORDS);
  if (offer && facts.intent !== "bonus_terms")
    return { ok: false, reason: `offer talk: ${offer[0]}` };
  if (/https?:\/\//i.test(body))
    return { ok: false, reason: "raw URL in text" };

  const factsText = JSON.stringify(facts);
  const allowedNumbers = new Set([
    ...NUMBER_WHITELIST,
    ...(factsText.match(/\d+/g) ?? []),
  ]);
  for (const n of body.match(/\d+/g) ?? []) {
    if (!allowedNumbers.has(n))
      return { ok: false, reason: `number not in facts: ${n}` };
  }
  for (const m of body.matchAll(URLISH)) {
    const domain = m[1]!.toLowerCase();
    if (
      !DOMAIN_WHITELIST.has(domain) &&
      !factsText.toLowerCase().includes(domain)
    )
      return { ok: false, reason: `domain not in facts: ${domain}` };
  }

  // Any known brand that was not given is a hallucination or a leak of the not-listed set.
  const normalized = normalize(body);
  const givenSet = new Set(given);
  for (const op of data.operators) {
    if (givenSet.has(op.operator_id)) continue;
    if (matchBrand(normalized, [op.name, ...op.aliases])) {
      // Shared words like "BetMGM UK (LeoVegas)" vs given names are fine only if a given op has the same alias.
      const sharedWithGiven = facts.operators.some((g) =>
        matchBrand(normalize(g.name), [op.name]),
      );
      if (!sharedWithGiven)
        return {
          ok: false,
          reason: `operator not in facts: ${op.operator_id}`,
        };
    }
  }
  for (const b of data.blocked) {
    if (givenSet.has(b.operator_id)) continue;
    if (matchBrand(normalized, b.aliases.length ? b.aliases : [b.name]))
      return { ok: false, reason: `blocked brand named: ${b.operator_id}` };
  }
  // Offshore names written as brands ("Stake", "BC.Game"): case sensitive, so the word "stake" stays usable.
  for (const b of data.blocked) {
    if (givenSet.has(b.operator_id)) continue;
    if (new RegExp(`(?<![\\p{L}])${escape(b.name)}(?![\\p{L}])`, "u").test(body))
      return { ok: false, reason: `blocked brand named: ${b.operator_id}` };
  }
  // Any other capitalised Latin word mid sentence must come from the facts: unknown brands are hallucinations.
  const factsLower = factsText.toLowerCase();
  for (const m of body.matchAll(/(?<=[\p{Ll}\p{N},;:)] +)([A-Z][\p{L}\p{N}.']+)/gu)) {
    const word = m[1]!.replace(/[.']+$/, "");
    if (!CAPITALISED_OK.has(word) && !factsLower.includes(word.toLowerCase()))
      return { ok: false, reason: `name not in facts: ${word}` };
  }
  return { ok: true, output: { ...output, text } };
}
