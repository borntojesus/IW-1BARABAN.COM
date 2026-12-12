import { randomBytes } from "node:crypto";
import { serve } from "@hono/node-server";
import { createApp } from "./app";
import { loadDataset, type Dataset } from "./data";
import {
  callCodex,
  codexLoginStatus,
  type CodexOptions,
} from "./engines/codex";
import { createEngine, parseEngine, Queue } from "./engines";
import { createNotifier, EngineHealth } from "./health";
import { DailyBudget, RateLimiter, TtlMap } from "./limits";
import { createLogger, pruneLogs } from "./logs";
import { createTurnstile } from "./turnstile";

const env = process.env;
const production = env.NODE_ENV === "production";
const port = Number(env.PORT ?? 8787);
const logDir = env.LOG_DIR ?? (production ? "/var/log/1baraban-api" : "logs");
const logger = createLogger(logDir);

if (production && !env.TURNSTILE_SECRET) {
  logger.log({
    event: "fatal",
    msg: "TURNSTILE_SECRET is required in production",
  });
  process.exit(1);
}

// Facts go stale by date, so the dataset is rebuilt once per UTC day (and on restart after a data deploy).
let data: Dataset = loadDataset();
let dataDay = new Date().toISOString().slice(0, 10);
const cache = new TtlMap<string>(24 * 3_600_000);
function currentData(): Dataset {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== dataDay) {
    const next = loadDataset();
    if (next.data_version !== data.data_version) cache.clear();
    data = next;
    dataDay = today;
  }
  return data;
}

const engineName = parseEngine(env.ENGINE);
const codexOptions: CodexOptions = {
  ...(env.CODEX_MODEL ? { model: env.CODEX_MODEL } : {}),
  ...(env.CODEX_REASONING ? { reasoning: env.CODEX_REASONING } : {}),
  timeoutMs: Number(env.CODEX_TIMEOUT_MS ?? 120_000),
};
const engine = createEngine(engineName, codexOptions);
const notify = createNotifier(env.NOTIFY_URL, logger);

let health: EngineHealth | null = null;
if (engineName === "codex") {
  health = new EngineHealth(
    async () => {
      const login = await codexLoginStatus(codexOptions);
      if (!login.ok) return { ok: false, detail: `login: ${login.detail}` };
      const run = await callCodex(
        'Return {"text":"ok","operator_ids":[],"links":[],"refused":false} exactly.',
        { ...codexOptions, timeoutMs: 60_000 },
      );
      return run.ok
        ? { ok: true, detail: "ok" }
        : { ok: false, detail: `exec: ${run.error}` };
    },
    notify,
    logger,
  );
  health.start();
} else if (engineName === "api") {
  logger.warn(
    "ENGINE=api is a stub (plan decision 4): answers stay on templates",
  );
}

const rate = new RateLimiter(
  Number(env.RATE_PER_HOUR ?? 10),
  Number(env.RATE_PER_DAY ?? 30),
);
const app = createApp({
  data: currentData,
  engineName,
  engine,
  queue: new Queue(
    Math.max(1, Number(env.CODEX_CONCURRENCY ?? 1)),
    Number(env.QUEUE_DEPTH ?? 5),
  ),
  health,
  budget: new DailyBudget(Number(env.LLM_DAILY_BUDGET ?? 150)),
  rate,
  cache,
  turns: new TtlMap(10 * 60_000),
  turnstile: createTurnstile(env.TURNSTILE_SECRET, logger.warn),
  logger,
  production,
  devCountry: (env.DEV_COUNTRY ?? "XX").toUpperCase(),
  // Fresh per process: hashes cannot be joined across restarts or back to an IP.
  salt: randomBytes(16).toString("hex"),
});

function housekeeping() {
  const removed = pruneLogs(logDir);
  if (removed.length) logger.log({ event: "logs_pruned", files: removed });
  rate.sweep();
}
housekeeping();
setInterval(housekeeping, 24 * 3_600_000).unref();

serve({ fetch: app.fetch, port, hostname: env.HOST ?? "127.0.0.1" }, () => {
  logger.log({
    event: "start",
    port,
    engine: engineName,
    data_version: data.data_version,
    data_checked: data.data_checked,
    gb_operators: data.gbOperators.length,
    dropped_facts: data.dropped.length,
  });
});
