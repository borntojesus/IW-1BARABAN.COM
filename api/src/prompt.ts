import type { ModelFacts } from "./pipeline";
import { MAX_MODEL_WORDS } from "./validator";

/** Bump when the wording changes: it is part of the cache key. */
export const PROMPT_VERSION = "p1";

/**
 * The model sees the facts JSON and these rules. Never the visitor's words:
 * intent and slots were already extracted by the deterministic router.
 */
export function buildPrompt(facts: ModelFacts): string {
  const language = facts.lang === "uk" ? "Ukrainian" : "British English";
  return [
    "You rewrite a short answer for a UK sports betting information site.",
    `Write in ${language}. At most ${MAX_MODEL_WORDS} words before the safer gambling line.`,
    "Use only the FACTS below. Do not add operators, numbers, dates, URLs, odds, bonuses or claims that are not in FACTS.",
    "Never call any operator best, top, safest, guaranteed, sure or free. Never predict results or give tips.",
    "Do not use dashes as punctuation. Plain sentences, no markdown, no headings.",
    "Mention operators in the order given. If unverified_criteria is true, say the filter could not be confirmed for every operator.",
    "If the event status is completed, say it has already taken place.",
    "End the text with the safer_line exactly as given, on its own line.",
    "operator_ids: the ids you mentioned, in the given order. links: only operator_id and href pairs copied from FACTS where href is not null.",
    "Set refused to false. If the FACTS are not enough to answer, return template_text unchanged.",
    "",
    "FACTS:",
    JSON.stringify(facts),
  ].join("\n");
}
