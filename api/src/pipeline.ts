import type { Dataset, Operator } from "./data";
import {
  DISCLAIMER,
  HELP_LINKS_GB,
  HELP_LINKS_INTL,
  SAFER_LINE,
  refusalText,
  sportName,
  templateText,
} from "./copy";
import { rank, toCard, cardHref } from "./rank";
import { route } from "./router";
import type {
  ChatInput,
  ChatResponse,
  Intent,
  Lang,
  RefusalReason,
  Slots,
} from "./types";

/** Countries that get operator cards. Plan decision 3: GB only at launch. */
export const CARD_COUNTRIES = new Set(["GB"]);

/** What the model is allowed to see. Built from data only; the visitor's words never go in. */
export type ModelFacts = {
  lang: Lang;
  intent: Exclude<Intent, "refused">;
  slots: {
    event?: string;
    sport?: string;
    platform?: string;
    payment_method?: string;
    operator?: string;
  };
  event?: {
    name: string;
    date?: string;
    venue?: string;
    status?: string;
    checked: string;
  };
  operators: {
    operator_id: string;
    name: string;
    licence: { regulator: string; account: string; checked: string };
    sports: string[];
    apps: { ios: boolean; android: boolean };
    payment_methods?: string[];
    href: string | null;
  }[];
  unverified_criteria: boolean;
  safer_line: string;
  template_text: string;
};

export type Decision = {
  response: Omit<ChatResponse, "id" | "engine" | "text_pending">;
  slots: Slots;
  /** Present when the answer is in topic, has operators, and a model may rephrase it. */
  facts?: ModelFacts;
  cacheKey?: string;
};

function helpLinks(country: string) {
  return CARD_COUNTRIES.has(country) ? HELP_LINKS_GB : HELP_LINKS_INTL;
}

function refused(
  reason: RefusalReason,
  lang: Lang,
  country: string,
  slots: Slots,
): Decision {
  return {
    response: {
      intent: "refused",
      refused: true,
      refusal_reason: reason,
      text: refusalText(reason, lang),
      cards: [],
      disclaimer: DISCLAIMER[lang],
      help_links: helpLinks(country),
    },
    slots,
  };
}

function modelFacts(
  data: Dataset,
  intent: Exclude<Intent, "refused">,
  slots: Slots,
  ops: Operator[],
  relaxed: boolean,
  lang: Lang,
  text: string,
): ModelFacts {
  const event = slots.event_id
    ? data.events.find((e) => e.event_id === slots.event_id)
    : undefined;
  const opName = slots.operator_id
    ? data.gbOperators.find((o) => o.operator_id === slots.operator_id)?.name
    : undefined;
  return {
    lang,
    intent,
    slots: {
      ...(event ? { event: event.name } : {}),
      ...(slots.sport ? { sport: sportName(slots.sport, "en") } : {}),
      ...(slots.platform ? { platform: slots.platform } : {}),
      ...(slots.payment_method ? { payment_method: slots.payment_method } : {}),
      ...(opName ? { operator: opName } : {}),
    },
    ...(event
      ? {
          event: {
            name: event.name,
            ...(event.date ? { date: event.date.value } : {}),
            ...(event.venue ? { venue: event.venue.value } : {}),
            ...(event.status ? { status: event.status.value } : {}),
            checked: (event.status ?? event.date)?.checked ?? "",
          },
        }
      : {}),
    operators: ops.map((op) => ({
      operator_id: op.operator_id,
      name: op.name,
      licence: {
        regulator: "UKGC",
        account: op.gb!.account.value,
        checked: op.gb!.status.checked,
      },
      sports: Object.keys(op.sports).map((s) => sportName(s as never, "en")),
      apps: { ios: !!op.apps.ios, android: !!op.apps.android },
      ...(op.payment_methods
        ? { payment_methods: op.payment_methods.value }
        : {}),
      href: cardHref(op),
    })),
    unverified_criteria: relaxed,
    safer_line: SAFER_LINE[lang],
    template_text: text,
  };
}

export function cacheKey(
  intent: string,
  slots: Slots,
  country: string,
  lang: Lang,
  dataVersion: string,
): string {
  return [
    intent,
    slots.event_id ?? slots.sport ?? "-",
    slots.operator_id ?? slots.blocked_operator_id ?? "-",
    slots.payment_method ?? "-",
    slots.platform ?? "-",
    country,
    lang,
    dataVersion,
  ].join("|");
}

/**
 * The whole deterministic turn: guards, intent, ranking, template text.
 * Same input, same output. Engines only ever rephrase `facts.template_text`.
 */
export function decide(
  input: ChatInput,
  data: Dataset,
  today = new Date(),
): Decision {
  const { question, country, lang } = input;
  const r = route(question, data);
  if (r.kind === "refuse") return refused(r.reason, lang, country, r.slots);
  const { intent, slots } = r;

  if (!CARD_COUNTRIES.has(country) && intent !== "clarify")
    return refused("jurisdiction", lang, country, slots);

  const ranked = rank(data, intent, slots);
  const todayIso = today.toISOString().slice(0, 10);
  const text = templateText({
    intent,
    slots,
    operators: ranked.operators,
    relaxed: ranked.relaxed,
    data,
    lang,
    today: todayIso,
  });
  const cards = CARD_COUNTRIES.has(country)
    ? ranked.operators.map((op) => toCard(op, slots, lang))
    : [];
  const decision: Decision = {
    response: {
      intent,
      refused: false,
      text,
      cards,
      disclaimer: DISCLAIMER[lang],
      help_links: helpLinks(country),
    },
    slots,
    cacheKey: cacheKey(intent, slots, country, lang, data.data_version),
  };
  if (intent !== "clarify" && ranked.operators.length > 0) {
    decision.facts = modelFacts(
      data,
      intent,
      slots,
      ranked.operators,
      ranked.relaxed,
      lang,
      text,
    );
  }
  return decision;
}
