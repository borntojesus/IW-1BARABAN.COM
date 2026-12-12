import { randomUUID } from "node:crypto";
import { Hono } from "hono";
import { cors } from "hono/cors";
import type { Dataset } from "./data";
import type { Queue, ModelEngine } from "./engines";
import type { EngineHealth } from "./health";
import type { DailyBudget, RateLimiter, TtlMap } from "./limits";
import { hashId, type Logger } from "./logs";
import { decide } from "./pipeline";
import { buildPrompt, PROMPT_VERSION } from "./prompt";
import type { TurnstileVerifier } from "./turnstile";
import type { ChatResponse, Engine, Lang, ResponseEngine } from "./types";
import { validate } from "./validator";

export const MAX_QUESTION = 300;
export const PROD_ORIGINS = [
  "https://1baraban.com",
  "https://www.1baraban.com",
];
export const DEV_ORIGINS = ["http://localhost:1121"];

export type Turn = { text: string; engine: ResponseEngine; done: boolean };

export type AppDeps = {
  data: () => Dataset;
  engineName: Engine;
  engine: ModelEngine | null;
  queue: Queue;
  health: EngineHealth | null;
  budget: DailyBudget;
  rate: RateLimiter;
  /** Model answers by cache key (24h). */
  cache: TtlMap<string>;
  /** Turn state by response id, for GET /v1/chat/:id. */
  turns: TtlMap<Turn>;
  turnstile: TurnstileVerifier;
  logger: Logger;
  production: boolean;
  devCountry: string;
  /** Salt for hashing IPs and sessions; never logged. */
  salt: string;
  now?: () => Date;
};

export function allowedOrigins(production: boolean): string[] {
  return production ? PROD_ORIGINS : [...PROD_ORIGINS, ...DEV_ORIGINS];
}

function parseLang(value: unknown): Lang {
  return value === "uk" ? "uk" : "en";
}

function clientIp(header: (name: string) => string | undefined): string {
  return (
    header("cf-connecting-ip") ??
    header("x-forwarded-for")?.split(",")[0]?.trim() ??
    "local"
  );
}

/** Effective engine: the configured one unless the probe switched us to templates. */
export function activeEngine(deps: AppDeps): ModelEngine | null {
  if (!deps.engine) return null;
  if (deps.health?.degraded) return null;
  return deps.engine;
}

export function createApp(deps: AppDeps) {
  const app = new Hono();
  const origins = allowedOrigins(deps.production);
  const now = deps.now ?? (() => new Date());

  app.use(
    "*",
    cors({
      origin: (origin) => (origins.includes(origin) ? origin : null),
      allowMethods: ["GET", "POST", "OPTIONS"],
      allowHeaders: ["content-type"],
      maxAge: 600,
    }),
  );
  // Browsers always send Origin on these calls. A foreign Origin is refused; no Origin (curl, health checks) passes.
  app.use("/v1/*", async (c, next) => {
    const origin = c.req.header("origin");
    if (origin && !origins.includes(origin))
      return c.json({ error: "origin not allowed" }, 403);
    await next();
  });

  app.onError((err, c) => {
    deps.logger.log({ event: "error", msg: String(err).slice(0, 300) });
    return c.json({ error: "unavailable" }, 503);
  });

  app.get("/health", (c) => {
    const engine = activeEngine(deps)?.name ?? "template";
    return c.json({ ok: true, engine, data_checked: deps.data().data_checked });
  });

  app.post("/v1/chat", async (c) => {
    let body: Record<string, unknown>;
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: "body must be JSON" }, 400);
    }
    const question =
      typeof body.question === "string" ? body.question.trim() : "";
    const session = typeof body.session_id === "string" ? body.session_id : "";
    if (!question || question.length > MAX_QUESTION)
      return c.json(
        { error: `question must be 1 to ${MAX_QUESTION} characters` },
        400,
      );
    if (!session || session.length > 100)
      return c.json({ error: "session_id required" }, 400);
    const token =
      typeof body.turnstile_token === "string"
        ? body.turnstile_token
        : undefined;

    const header = (n: string) => c.req.header(n);
    const ip = clientIp(header);
    if (!(await deps.turnstile(token, ip === "local" ? undefined : ip)))
      return c.json({ error: "turnstile failed" }, 403);

    const limit = deps.rate.hit(hashId(ip, deps.salt), now().getTime());
    if (!limit.ok) {
      c.header("retry-after", String(limit.retry_after));
      return c.json({ retry_after: limit.retry_after }, 429);
    }

    // Country only from Cloudflare. Absent in dev: DEV_COUNTRY, default XX (unknown).
    const country = (header("cf-ipcountry") ?? deps.devCountry).toUpperCase();
    const lang = parseLang(body.lang);
    const data = deps.data();
    const decision = decide({ question, country, lang }, data, now());
    const id = randomUUID();
    const key = decision.cacheKey
      ? `${decision.cacheKey}|${PROMPT_VERSION}`
      : undefined;

    let text = decision.response.text;
    let engine: ResponseEngine = "template";
    let pending = false;
    const engineNow = activeEngine(deps);
    const cached = key && decision.facts ? deps.cache.get(key) : undefined;

    if (cached) {
      text = cached;
      engine = "cache";
    } else if (engineNow && decision.facts && key && deps.budget.take(now())) {
      const facts = decision.facts;
      const started = Date.now();
      const job = deps.queue.push(() => engineNow.run(buildPrompt(facts)));
      if (job) {
        pending = true;
        deps.turns.set(id, { text, engine: "template", done: false });
        void job
          .then((result) => {
            const verdict = result.ok
              ? validate(result.output, facts, data)
              : { ok: false as const, reason: result.error };
            deps.logger.log({
              event: "model",
              id,
              engine: engineNow.name,
              ok: verdict.ok,
              reason: verdict.ok ? undefined : verdict.reason,
              ms: Date.now() - started,
            });
            if (verdict.ok) {
              deps.cache.set(key, verdict.output.text);
              deps.turns.set(id, {
                text: verdict.output.text,
                engine: engineNow.name,
                done: true,
              });
            } else {
              deps.turns.set(id, { text, engine: "template", done: true });
            }
          })
          .catch((e) => {
            deps.logger.log({
              event: "model",
              id,
              ok: false,
              reason: String(e).slice(0, 200),
            });
            deps.turns.set(id, { text, engine: "template", done: true });
          });
      } else {
        deps.logger.log({ event: "queue_full", id });
      }
    }
    if (!pending) deps.turns.set(id, { text, engine, done: true });

    const response: ChatResponse = {
      id,
      ...decision.response,
      text,
      text_pending: pending,
      engine,
    };
    deps.logger.log({
      event: "chat",
      id,
      session: hashId(session, deps.salt),
      country,
      lang,
      intent: response.intent,
      refusal_reason: response.refusal_reason,
      slots: decision.slots,
      cards: response.cards.map((card) => card.operator_id),
      engine,
      pending,
      question,
    });
    return c.json(response);
  });

  app.get("/v1/chat/:id", (c) => {
    const id = c.req.param("id");
    const turn = deps.turns.get(id);
    if (!turn) return c.json({ error: "not found" }, 404);
    return c.json({
      id,
      text: turn.text,
      engine: turn.engine,
      done: turn.done,
    });
  });

  app.post("/v1/click", async (c) => {
    let body: Record<string, unknown>;
    try {
      body = JSON.parse(await c.req.text());
    } catch {
      return c.json({ error: "body must be JSON" }, 400);
    }
    const { id, operator_id } = body;
    if (
      typeof id !== "string" ||
      typeof operator_id !== "string" ||
      id.length > 64 ||
      operator_id.length > 64
    )
      return c.json({ error: "id and operator_id required" }, 400);
    deps.logger.log({ event: "click", id, operator_id });
    return c.body(null, 204);
  });

  return app;
}
