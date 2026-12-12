import { describe, expect, it } from "vitest";
import { createApp, type AppDeps } from "../src/app";
import { Queue, type ModelEngine } from "../src/engines";
import { DailyBudget, RateLimiter, TtlMap } from "../src/limits";
import { memoryLogger } from "../src/logs";
import { data, TODAY } from "./helpers";

function setup(over: Partial<AppDeps> = {}) {
  const logger = memoryLogger();
  const deps: AppDeps = {
    data: () => data,
    engineName: "template",
    engine: null,
    queue: new Queue(1, 5),
    health: null,
    budget: new DailyBudget(150),
    rate: new RateLimiter(10, 30),
    cache: new TtlMap(86_400_000),
    turns: new TtlMap(600_000),
    turnstile: async () => true,
    logger,
    production: true,
    devCountry: "XX",
    salt: "s",
    now: () => TODAY,
    ...over,
  };
  return { app: createApp(deps), logger, deps };
}

const chat = (app: ReturnType<typeof createApp>, body: unknown, headers: Record<string, string> = {}) =>
  app.request("/v1/chat", { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });

describe("http contract", () => {
  it("GET /health", async () => {
    const res = await setup().app.request("/health");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, engine: "template", data_checked: data.data_checked });
  });

  it("POST /v1/chat answers with cards for GB", async () => {
    const { app, logger } = setup();
    const res = await chat(app, { question: "where can I bet on Joshua vs Fury", session_id: "abc" }, { "cf-ipcountry": "GB", "cf-connecting-ip": "1.2.3.4" });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ intent: "where_to_bet", refused: false, text_pending: false, engine: "template" });
    expect(body.cards.length).toBeGreaterThan(0);
    const line = JSON.stringify(logger.events);
    expect(line).not.toContain("1.2.3.4");
    expect(line).not.toContain('"abc"');
  });

  it("country comes only from the header; absent means unknown", async () => {
    const res = await chat(setup().app, { question: "where can I bet on Joshua vs Fury", session_id: "a", country: "GB" });
    const body = await res.json();
    expect(body.refusal_reason).toBe("jurisdiction");
    expect(body.cards).toEqual([]);
  });

  it("400 on bad input", async () => {
    const { app } = setup();
    expect((await chat(app, { question: "x".repeat(301), session_id: "a" })).status).toBe(400);
    expect((await chat(app, { question: "hi" })).status).toBe(400);
    expect((await app.request("/v1/chat", { method: "POST", body: "nope" })).status).toBe(400);
  });

  it("403 on foreign origin or failed turnstile", async () => {
    expect((await chat(setup().app, { question: "hi", session_id: "a" }, { origin: "https://evil.example" })).status).toBe(403);
    expect((await chat(setup({ turnstile: async () => false }).app, { question: "hi", session_id: "a" })).status).toBe(403);
  });

  it("CORS allows the site and localhost only outside production", async () => {
    const pre = (app: ReturnType<typeof createApp>, origin: string) =>
      app.request("/v1/chat", { method: "OPTIONS", headers: { origin, "access-control-request-method": "POST" } });
    expect((await pre(setup().app, "https://1baraban.com")).headers.get("access-control-allow-origin")).toBe("https://1baraban.com");
    expect((await pre(setup().app, "http://localhost:1121")).headers.get("access-control-allow-origin")).toBeNull();
    expect((await pre(setup({ production: false }).app, "http://localhost:1121")).headers.get("access-control-allow-origin")).toBe("http://localhost:1121");
  });

  it("429 with retry_after after 10 per hour", async () => {
    const { app } = setup();
    for (let i = 0; i < 10; i++) expect((await chat(app, { question: "hi", session_id: "a" })).status).toBe(200);
    const res = await chat(app, { question: "hi", session_id: "a" });
    expect(res.status).toBe(429);
    expect((await res.json()).retry_after).toBeGreaterThan(0);
  });

  it("POST /v1/click -> 204", async () => {
    const res = await setup().app.request("/v1/click", { method: "POST", body: JSON.stringify({ id: "x", operator_id: "bet365" }) });
    expect(res.status).toBe(204);
  });

  it("model engine: pending, poll, validated text, then cache", async () => {
    let calls = 0;
    const engine: ModelEngine = {
      name: "codex",
      run: async (prompt) => {
        calls++;
        const facts = JSON.parse(prompt.slice(prompt.indexOf("FACTS:\n") + 7));
        return {
          ok: true,
          output: {
            text: `Joshua vs Fury has already taken place. ${facts.operators[0].name} holds a UKGC licence.\n\n${facts.safer_line}`,
            operator_ids: [facts.operators[0].operator_id],
            links: [],
            refused: false,
          },
        };
      },
    };
    const { app } = setup({ engine, engineName: "codex" });
    const q = { question: "where can I bet on Joshua vs Fury", session_id: "a" };
    const h = { "cf-ipcountry": "GB" };
    const first = await (await chat(app, q, h)).json();
    expect(first.text_pending).toBe(true);
    expect(first.text).toContain("18+");
    await new Promise((r) => setTimeout(r, 10));
    const polled = await (await app.request(`/v1/chat/${first.id}`)).json();
    expect(polled).toMatchObject({ done: true, engine: "codex" });
    expect(polled.text).toContain("already taken place");
    const second = await (await chat(app, q, h)).json();
    expect(second).toMatchObject({ engine: "cache", text_pending: false, text: polled.text });
    expect(calls).toBe(1);
  });

  it("model output that breaks rules keeps the template", async () => {
    const engine: ModelEngine = {
      name: "codex",
      run: async () => ({ ok: true, output: { text: "Stake is the best, guaranteed.", operator_ids: [], links: [], refused: false } }),
    };
    const { app } = setup({ engine, engineName: "codex" });
    const first = await (await chat(app, { question: "where can I bet on Joshua vs Fury", session_id: "a" }, { "cf-ipcountry": "GB" })).json();
    await new Promise((r) => setTimeout(r, 10));
    const polled = await (await app.request(`/v1/chat/${first.id}`)).json();
    expect(polled).toMatchObject({ done: true, engine: "template", text: first.text });
  });

  it("refusals never reach the model", async () => {
    let calls = 0;
    const engine: ModelEngine = { name: "codex", run: async () => (calls++, { ok: false, error: "x" }) };
    const { app } = setup({ engine, engineName: "codex" });
    const body = await (await chat(app, { question: "who will win Joshua vs Fury", session_id: "a" }, { "cf-ipcountry": "GB" })).json();
    expect(body).toMatchObject({ refused: true, refusal_reason: "prediction", text_pending: false });
    expect(calls).toBe(0);
  });
});
