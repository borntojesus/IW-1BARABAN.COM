import type { Dataset, Operator } from "./data";
import type { Card, Intent, Lang, Slots } from "./types";
import { sportName } from "./copy";

export const MAX_CARDS = 3;

export type Ranked = { operators: Operator[]; relaxed: boolean };

function paysWith(op: Operator, method: string): boolean {
  return (op.payment_methods?.value ?? []).some(
    (m) => m.toLowerCase() === method.toLowerCase(),
  );
}

/**
 * Deterministic choice, published on /methodology: only GB-eligible operators
 * (active UKGC licence with general betting, fresh facts). Hard filters for
 * what the visitor asked, then count of matched criteria, then freshness of
 * the licence check, then the fixed editorial order. Commission is not an input.
 */
export function rank(
  data: Dataset,
  intent: Exclude<Intent, "refused">,
  slots: Slots,
): Ranked {
  if (intent === "clarify" || slots.blocked_operator_id)
    return { operators: [], relaxed: false };
  const pool = data.gbOperators;
  if (slots.operator_id) {
    const op = pool.find((o) => o.operator_id === slots.operator_id);
    return { operators: op ? [op] : [], relaxed: false };
  }

  const wantsApp = intent === "which_app" || slots.platform !== undefined;
  const filters: ((op: Operator) => boolean)[] = [];
  if (slots.sport) filters.push((op) => op.sports[slots.sport!] !== undefined);
  if (wantsApp)
    filters.push((op) =>
      slots.platform
        ? op.apps[slots.platform] !== undefined
        : !!(op.apps.ios || op.apps.android),
    );
  if (slots.payment_method)
    filters.push((op) => paysWith(op, slots.payment_method!));

  const score = (op: Operator) => filters.filter((f) => f(op)).length;
  const order = (list: Operator[]) =>
    [...list].sort(
      (a, b) =>
        score(b) - score(a) ||
        b.gb!.status.checked.localeCompare(a.gb!.status.checked) ||
        a.editorial_order - b.editorial_order,
    );

  const strict = pool.filter((op) => filters.every((f) => f(op)));
  if (strict.length > 0)
    return { operators: order(strict).slice(0, MAX_CARDS), relaxed: false };
  // Nobody matches every criterion: licensed operators, best partial match first, and the text says what is unverified.
  return {
    operators: order(pool).slice(0, MAX_CARDS),
    relaxed: filters.length > 0,
  };
}

export function cardHref(op: Operator): string | null {
  if (op.go_slug) return `/go/${op.go_slug}?src=chat`;
  if (op.review_slug) return `/reviews/${op.review_slug}`;
  return null;
}

export function toCard(op: Operator, slots: Slots, lang: Lang): Card {
  const uk = lang === "uk";
  const gb = op.gb!;
  const reason: string[] = [
    uk
      ? `Ліцензія UK Gambling Commission ${gb.account.value}, перевірено ${gb.status.checked}`
      : `UK Gambling Commission licence ${gb.account.value}, checked ${gb.status.checked}`,
  ];
  if (slots.sport && op.sports[slots.sport]) {
    const f = op.sports[slots.sport]!;
    reason.push(
      uk
        ? `${sportName(slots.sport, lang)} у списку видів спорту, перевірено ${f.checked}`
        : `${sportName(slots.sport, lang)} on the sports list, checked ${f.checked}`,
    );
  }
  const app = slots.platform
    ? op.apps[slots.platform]
    : (op.apps.ios ?? op.apps.android);
  if (app) {
    const which =
      slots.platform === "android" || (!slots.platform && !op.apps.ios)
        ? "Android"
        : "iOS";
    reason.push(
      uk
        ? `Офіційний застосунок ${which}, перевірено ${app.checked}`
        : `Official ${which} app, checked ${app.checked}`,
    );
  }
  if (slots.payment_method && paysWith(op, slots.payment_method)) {
    reason.push(
      uk
        ? `${slots.payment_method} підтверджено, перевірено ${op.payment_methods!.checked}`
        : `${slots.payment_method} confirmed, checked ${op.payment_methods!.checked}`,
    );
  }
  const app_links: Card["app_links"] = {};
  if (op.apps.ios) app_links.ios = op.apps.ios.value;
  if (op.apps.android) app_links.android = op.apps.android.value;
  return {
    operator_id: op.operator_id,
    name: op.name,
    reason,
    licence: {
      regulator: gb.regulator,
      number: gb.account.value,
      status: gb.status.value,
      checked: gb.status.checked,
    },
    app_links,
    href: cardHref(op),
    ad_label: "Ad",
  };
}
