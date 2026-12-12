import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Sport } from "./types";

/** Facts older than this are treated as unverified and never passed on. */
export const MAX_FACT_AGE_DAYS = 60;

export type RawFact<T = unknown> = {
  value: T | null;
  source: string | null;
  checked: string;
  note?: string;
};

type RawGbLicence = {
  regulator: "UKGC";
  account: RawFact<string>;
  licensee: RawFact<string>;
  status: RawFact<string>;
  general_betting_real_event: RawFact<boolean>;
  gb_domain: RawFact<string>;
};

export type RawOperator = {
  operator_id: string;
  name: string;
  aliases: string[];
  editorial_order: number;
  go_slug: string | null;
  review_slug: string | null;
  licences: { GB?: RawGbLicence };
  apps: { ios: RawFact<string>; android: RawFact<string> };
  sports: Partial<Record<Sport, RawFact<boolean>>>;
  payment_methods: RawFact<string[]>;
};

export type RawSportsbooks = {
  data_version: string;
  note?: string;
  operators: RawOperator[];
  not_listed: {
    operator_id: string;
    name: string;
    aliases: string[];
    reason: RawFact<string>;
  }[];
};

export type RawEvents = {
  note?: string;
  events: {
    event_id: string;
    name: string;
    sport: Sport;
    synonyms: string[];
    date: RawFact<string>;
    end_date?: RawFact<string>;
    venue: RawFact<string>;
    status: RawFact<string>;
  }[];
};

/** A fact that passed the loader: value set, sourced, fresh. */
export type Fact<T> = { value: T; source: string; checked: string };

export type Operator = {
  operator_id: string;
  name: string;
  aliases: string[];
  editorial_order: number;
  go_slug: string | null;
  review_slug: string | null;
  gb?: {
    regulator: "UKGC";
    account: Fact<string>;
    status: Fact<string>;
    general_betting: Fact<boolean>;
  };
  apps: { ios?: Fact<string>; android?: Fact<string> };
  sports: Partial<Record<Sport, Fact<true>>>;
  payment_methods?: Fact<string[]>;
};

export type BlockedBrand = {
  operator_id: string;
  name: string;
  aliases: string[];
  reason?: Fact<string>;
};

export type EventInfo = {
  event_id: string;
  name: string;
  sport: Sport;
  synonyms: string[];
  date?: Fact<string>;
  end_date?: Fact<string>;
  venue?: Fact<string>;
  status?: Fact<string>;
};

export type Dataset = {
  data_version: string;
  /** Oldest licence check among operators eligible for GB. */
  data_checked: string;
  operators: Operator[];
  /** UKGC active + general betting, all facts fresh. Never offshore. */
  gbOperators: Operator[];
  blocked: BlockedBrand[];
  events: EventInfo[];
  /** How many facts the loader dropped, for logs and the linter. */
  dropped: { path: string; why: string }[];
};

const DAY_MS = 86_400_000;

export function daysBetween(fromIso: string, to: Date): number {
  const from = Date.parse(`${fromIso}T00:00:00Z`);
  const today = Date.UTC(
    to.getUTCFullYear(),
    to.getUTCMonth(),
    to.getUTCDate(),
  );
  return Math.floor((today - from) / DAY_MS);
}

/** Why a fact is unusable, or null when it may be passed on. */
export function factProblem(
  fact: RawFact | undefined,
  today: Date,
): string | null {
  if (!fact) return "missing";
  if (fact.value === null || fact.value === undefined)
    return "not verified (value null)";
  if (Array.isArray(fact.value) && fact.value.length === 0) return "empty list";
  if (!fact.source || !/^https?:\/\//.test(fact.source)) return "no source URL";
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(fact.checked) ||
    Number.isNaN(Date.parse(fact.checked))
  )
    return "bad checked date";
  const age = daysBetween(fact.checked, today);
  if (age < 0) return "checked date in the future";
  if (age > MAX_FACT_AGE_DAYS) return `stale (${age} days old)`;
  if (fact.note && /\bnot verified\b|\bunverified\b/i.test(fact.note))
    return "marked not verified";
  return null;
}

function keep<T>(
  fact: RawFact<T> | undefined,
  today: Date,
  where: string,
  dropped: Dataset["dropped"],
): Fact<T> | undefined {
  const problem = factProblem(fact as RawFact | undefined, today);
  if (problem) {
    dropped.push({ path: where, why: problem });
    return undefined;
  }
  const f = fact as RawFact<T>;
  return {
    value: f.value as T,
    source: f.source as string,
    checked: f.checked,
  };
}

export function buildDataset(
  raw: RawSportsbooks,
  rawEvents: RawEvents,
  today = new Date(),
): Dataset {
  const dropped: Dataset["dropped"] = [];
  const blockedIds = new Set(raw.not_listed.map((b) => b.operator_id));

  const operators: Operator[] = raw.operators.map((op) => {
    const at = (p: string) => `${op.operator_id}.${p}`;
    const gbRaw = op.licences.GB;
    let gb: Operator["gb"];
    if (gbRaw) {
      const account = keep(
        gbRaw.account,
        today,
        at("licences.GB.account"),
        dropped,
      );
      const status = keep(
        gbRaw.status,
        today,
        at("licences.GB.status"),
        dropped,
      );
      const general = keep(
        gbRaw.general_betting_real_event,
        today,
        at("licences.GB.general_betting_real_event"),
        dropped,
      );
      if (account && status && general)
        gb = { regulator: "UKGC", account, status, general_betting: general };
    }
    const sports: Operator["sports"] = {};
    for (const [sport, fact] of Object.entries(op.sports) as [
      Sport,
      RawFact<boolean>,
    ][]) {
      const kept = keep(fact, today, at(`sports.${sport}`), dropped);
      if (kept && kept.value === true) sports[sport] = kept as Fact<true>;
    }
    const apps: Operator["apps"] = {};
    const ios = keep(op.apps.ios, today, at("apps.ios"), dropped);
    if (ios) apps.ios = ios;
    const android = keep(op.apps.android, today, at("apps.android"), dropped);
    if (android) apps.android = android;
    const payment_methods = keep(
      op.payment_methods,
      today,
      at("payment_methods"),
      dropped,
    );
    return {
      operator_id: op.operator_id,
      name: op.name,
      aliases: op.aliases,
      editorial_order: op.editorial_order,
      go_slug: op.go_slug,
      review_slug: op.review_slug,
      gb,
      apps,
      sports,
      ...(payment_methods ? { payment_methods } : {}),
    };
  });

  const gbOperators = operators
    .filter(
      (op) =>
        !blockedIds.has(op.operator_id) &&
        op.gb !== undefined &&
        op.gb.status.value === "active" &&
        op.gb.general_betting.value === true,
    )
    .sort((a, b) => a.editorial_order - b.editorial_order);

  const blocked: BlockedBrand[] = raw.not_listed.map((b) => {
    const reason = keep(
      b.reason,
      today,
      `not_listed.${b.operator_id}.reason`,
      dropped,
    );
    return {
      operator_id: b.operator_id,
      name: b.name,
      aliases: b.aliases,
      ...(reason ? { reason } : {}),
    };
  });
  // An operator whose GB licence is not active behaves like a blocked brand for answers.
  for (const op of operators) {
    if (!gbOperators.includes(op) && !blockedIds.has(op.operator_id)) {
      blocked.push({
        operator_id: op.operator_id,
        name: op.name,
        aliases: op.aliases,
      });
    }
  }

  const events: EventInfo[] = rawEvents.events.map((e) => {
    const at = (p: string) => `events.${e.event_id}.${p}`;
    const date = keep(e.date, today, at("date"), dropped);
    const end_date = keep(e.end_date, today, at("end_date"), dropped);
    const venue = keep(e.venue, today, at("venue"), dropped);
    const status = keep(e.status, today, at("status"), dropped);
    return {
      event_id: e.event_id,
      name: e.name,
      sport: e.sport,
      synonyms: e.synonyms,
      ...(date ? { date } : {}),
      ...(end_date ? { end_date } : {}),
      ...(venue ? { venue } : {}),
      ...(status ? { status } : {}),
    };
  });

  const checks = gbOperators.map((op) => op.gb!.status.checked).sort();
  return {
    data_version: raw.data_version,
    data_checked: checks[0] ?? "1970-01-01",
    operators,
    gbOperators,
    blocked,
    events,
    dropped,
  };
}

/** Repo root data/ folder, or DATA_DIR. */
export function dataDir(): string {
  if (process.env.DATA_DIR) return process.env.DATA_DIR;
  let dir = path.dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 5; i++) {
    const candidate = path.join(dir, "data", "sportsbooks.json");
    if (existsSync(candidate)) return path.join(dir, "data");
    dir = path.dirname(dir);
  }
  throw new Error("data/sportsbooks.json not found; set DATA_DIR");
}

export function readRaw(dir = dataDir()): {
  sportsbooks: RawSportsbooks;
  events: RawEvents;
} {
  return {
    sportsbooks: JSON.parse(
      readFileSync(path.join(dir, "sportsbooks.json"), "utf8"),
    ) as RawSportsbooks,
    events: JSON.parse(
      readFileSync(path.join(dir, "events.json"), "utf8"),
    ) as RawEvents,
  };
}

export function loadDataset(today = new Date(), dir = dataDir()): Dataset {
  const raw = readRaw(dir);
  return buildDataset(raw.sportsbooks, raw.events, today);
}
