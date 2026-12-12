import { mkdtemp, readFile, rm, writeFile, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { spawn } from "node:child_process";
import { runCli, shorten } from "./cli";
import {
  OUTPUT_SCHEMA,
  parseModelOutput,
  type ModelOutput,
} from "../validator";

/**
 * Codex CLI on the ChatGPT subscription (plan section 3). The child gets only
 * the facts prompt on stdin, an empty folder, no tools, no web, no user config.
 */

/** Anything that would move the child off the subscription login. */
export const STRIPPED_ENV = [
  "OPENAI_API_KEY",
  "OPENAI_BASE_URL",
  "CODEX_API_KEY",
];

/** Every way out of the model stays closed. Same list as LB-INTERVIEW-LAB. */
export const DISABLED_FEATURES = [
  "shell_tool",
  "unified_exec",
  "code_mode_host",
  "apps",
  "plugins",
  "remote_plugin",
  "hooks",
  "multi_agent",
  "skill_search",
  "tool_suggest",
  "image_generation",
  "browser_use",
  "browser_use_external",
  "computer_use",
  "view_image",
  "goals",
  "sleep_tool",
];

export const CODEX_TIMEOUT_MS = 120_000;

export function codexArgs(
  cwd: string,
  schemaPath: string,
  outputPath: string,
  model?: string,
  reasoning = "medium",
): string[] {
  return [
    "exec",
    "--ephemeral",
    "--skip-git-repo-check",
    // Skips config.toml with any MCP servers. Auth still comes from CODEX_HOME.
    "--ignore-user-config",
    "--ignore-rules",
    "--sandbox",
    "read-only",
    "--cd",
    cwd,
    ...(model ? ["--model", model] : []),
    "--config",
    'web_search="disabled"',
    "--config",
    "project_doc_max_bytes=0",
    "--config",
    `model_reasoning_effort="${reasoning}"`,
    "--enable",
    "skip_host_skill_discovery",
    ...DISABLED_FEATURES.flatMap((feature) => ["--disable", feature]),
    "--color",
    "never",
    "--json",
    "--output-schema",
    schemaPath,
    "--output-last-message",
    outputPath,
    "-",
  ];
}

/** Strips API keys; keeps CODEX_HOME (the service's own auth.json) and PATH. */
export function codexEnv(
  env: NodeJS.ProcessEnv = process.env,
): NodeJS.ProcessEnv {
  const child = { ...env };
  for (const name of STRIPPED_ENV) delete child[name];
  return child;
}

/** With --json the failure reason is an event on stdout, not stderr. */
export function eventError(stdout: string): string {
  let reason = "";
  for (const line of stdout.split("\n")) {
    try {
      const event = JSON.parse(line) as {
        type?: string;
        message?: unknown;
        error?: { message?: unknown };
      };
      const message = event.error?.message ?? event.message;
      if (
        (event.type === "turn.failed" || event.type === "error") &&
        typeof message === "string"
      )
        reason = message;
    } catch {
      // Not every line is an event.
    }
  }
  return reason;
}

export type CodexResult =
  { ok: true; output: ModelOutput } | { ok: false; error: string };

export function interpretCodex(
  exitCode: number | null,
  stdout: string,
  stderr: string,
  lastMessage: string,
): CodexResult {
  if (exitCode !== 0) {
    const detail = shorten(eventError(stdout)) || shorten(stderr);
    return { ok: false, error: detail || `codex exited with code ${exitCode}` };
  }
  let payload: unknown;
  try {
    payload = JSON.parse(lastMessage);
  } catch {
    return { ok: false, error: "codex returned something other than JSON" };
  }
  const output = parseModelOutput(payload);
  return output
    ? { ok: true, output }
    : { ok: false, error: "codex returned a result of the wrong shape" };
}

export type CodexOptions = {
  model?: string;
  /** model_reasoning_effort; plan: medium, try low for this short text. */
  reasoning?: string;
  timeoutMs?: number;
  env?: NodeJS.ProcessEnv;
  spawnImpl?: typeof spawn;
};

/** One call. Never throws. A fresh empty folder per call is the child's cwd. */
export async function callCodex(
  prompt: string,
  opts: CodexOptions = {},
): Promise<CodexResult> {
  const folder = await mkdtemp(path.join(tmpdir(), "1baraban-codex-"));
  try {
    const work = path.join(folder, "cwd");
    await mkdir(work);
    const schemaPath = path.join(folder, "schema.json");
    const outputPath = path.join(folder, "last-message.json");
    await writeFile(schemaPath, JSON.stringify(OUTPUT_SCHEMA));
    const run = await runCli({
      command: "codex",
      args: codexArgs(work, schemaPath, outputPath, opts.model, opts.reasoning),
      env: codexEnv(opts.env),
      input: prompt,
      cwd: work,
      timeoutMs: opts.timeoutMs ?? CODEX_TIMEOUT_MS,
      ...(opts.spawnImpl ? { spawnImpl: opts.spawnImpl } : {}),
    });
    if (!run.ok) return { ok: false, error: `${run.code}: ${run.error}` };
    const lastMessage = await readFile(outputPath, "utf8").catch(() => "");
    return interpretCodex(run.exitCode, run.stdout, run.stderr, lastMessage);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

/** `codex login status`: is the subscription login alive. Never throws. */
export async function codexLoginStatus(
  opts: CodexOptions = {},
): Promise<{ ok: boolean; detail: string }> {
  const folder = await mkdtemp(path.join(tmpdir(), "1baraban-codex-"));
  try {
    const run = await runCli({
      command: "codex",
      args: ["login", "status"],
      env: codexEnv(opts.env),
      input: "",
      cwd: folder,
      timeoutMs: 20_000,
      ...(opts.spawnImpl ? { spawnImpl: opts.spawnImpl } : {}),
    });
    if (!run.ok) return { ok: false, detail: run.error };
    const detail = shorten(`${run.stdout}\n${run.stderr}`);
    return { ok: run.exitCode === 0 && !/not logged in/i.test(detail), detail };
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}
