import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import { describe, expect, it } from "vitest";
import { callCodex, codexArgs, codexEnv, interpretCodex } from "../src/engines/codex";
import { Queue } from "../src/engines";

describe("codex engine", () => {
  it("runs exec locked down as plan section 3", () => {
    const args = codexArgs("/tmp/empty", "/tmp/s.json", "/tmp/o.json", "gpt-x");
    for (const flag of ["--ephemeral", "--skip-git-repo-check", "--ignore-user-config", "--ignore-rules", "--json"])
      expect(args).toContain(flag);
    expect(args.join(" ")).toContain("--sandbox read-only");
    expect(args.join(" ")).toContain("--cd /tmp/empty");
    expect(args.join(" ")).toContain('web_search="disabled"');
    expect(args.join(" ")).toContain("project_doc_max_bytes=0");
    expect(args.join(" ")).toContain("--disable shell_tool");
    expect(args.join(" ")).toContain("--model gpt-x");
    expect(args.at(-1)).toBe("-");
  });

  it("strips API keys and keeps CODEX_HOME", () => {
    const env = codexEnv({ OPENAI_API_KEY: "k", OPENAI_BASE_URL: "u", CODEX_API_KEY: "c", CODEX_HOME: "/var/lib/x", PATH: "/bin" });
    expect(env).toEqual({ CODEX_HOME: "/var/lib/x", PATH: "/bin" });
  });

  it("reads failures from json events", () => {
    const r = interpretCodex(1, '{"type":"turn.failed","error":{"message":"usage limit"}}\n', "", "");
    expect(r).toEqual({ ok: false, error: "usage limit" });
    expect(interpretCodex(0, "", "", "not json").ok).toBe(false);
  });

  it("sends the prompt on stdin with no shell and an empty cwd", async () => {
    let seen: { cmd?: string; args?: string[]; opts?: Record<string, unknown>; stdin?: string } = {};
    const spawnImpl = ((cmd: string, args: string[], opts: Record<string, unknown>) => {
      const child = new EventEmitter() as EventEmitter & Record<string, unknown>;
      const stdin = new PassThrough();
      let input = "";
      stdin.on("data", (c) => (input += c));
      stdin.on("finish", async () => {
        seen = { cmd, args, opts, stdin: input };
        const out = args[args.indexOf("--output-last-message") + 1]!;
        const { writeFile } = await import("node:fs/promises");
        await writeFile(out, JSON.stringify({ text: "hi", operator_ids: [], links: [], refused: false }));
        child.emit("close", 0);
      });
      Object.assign(child, { stdin, stdout: new PassThrough(), stderr: new PassThrough(), kill: () => true });
      return child;
    }) as never;
    const r = await callCodex("FACTS ONLY", { spawnImpl, env: { OPENAI_API_KEY: "x", PATH: "/bin" } });
    expect(r).toEqual({ ok: true, output: { text: "hi", operator_ids: [], links: [], refused: false } });
    expect(seen.cmd).toBe("codex");
    expect(seen.stdin).toBe("FACTS ONLY");
    expect(seen.opts?.shell).toBe(false);
    expect((seen.opts?.env as Record<string, string>).OPENAI_API_KEY).toBeUndefined();
    expect(seen.opts?.cwd).toBe(seen.args![seen.args!.indexOf("--cd") + 1]);
  });

  it("queue keeps concurrency and refuses when full", async () => {
    const q = new Queue(1, 1);
    let running = 0;
    let peak = 0;
    const job = () =>
      new Promise<void>((r) => {
        running++;
        peak = Math.max(peak, running);
        setTimeout(() => {
          running--;
          r();
        }, 10);
      });
    const a = q.push(job);
    const b = q.push(job);
    const c = q.push(job);
    expect(c).toBeNull();
    await Promise.all([a, b]);
    expect(peak).toBe(1);
  });
});
