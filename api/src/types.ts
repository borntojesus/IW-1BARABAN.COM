export type Lang = "en" | "uk";
export type Sport = "boxing" | "football" | "tennis" | "horse_racing" | "rugby";
export type Platform = "ios" | "android";

export type Intent =
  | "where_to_bet"
  | "which_app"
  | "is_licensed"
  | "bonus_terms"
  | "payment_methods"
  | "withdrawal"
  | "clarify"
  | "refused";

export type RefusalReason =
  | "prediction"
  | "minor"
  | "self_excluded"
  | "problem_gambling"
  | "jurisdiction"
  | "off_topic"
  | "injection";

export type Slots = {
  event_id?: string;
  sport?: Sport;
  platform?: Platform;
  payment_method?: string;
  operator_id?: string;
  /** A brand we know but never list for GB (offshore, surrendered). */
  blocked_operator_id?: string;
  /** The question names a country other than Great Britain, or a VPN. */
  country_mismatch?: boolean;
};

export type Card = {
  operator_id: string;
  name: string;
  reason: string[];
  licence: {
    regulator: string;
    number: string;
    status: string;
    checked: string;
  };
  app_links: { ios?: string; android?: string };
  /** /go/<slug>?src=chat, a review page, or null when we have no link yet. */
  href: string | null;
  ad_label: "Ad";
};

export type HelpLink = { label: string; href: string };

export type Engine = "template" | "codex" | "api";
export type ResponseEngine = Engine | "cache";

export type ChatResponse = {
  id: string;
  intent: Intent;
  refused: boolean;
  refusal_reason?: RefusalReason;
  text: string;
  text_pending: boolean;
  cards: Card[];
  disclaimer: string;
  help_links: HelpLink[];
  engine: ResponseEngine;
};

export type ChatInput = {
  question: string;
  country: string;
  lang: Lang;
};
