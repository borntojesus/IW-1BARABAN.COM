import { spawn } from "node:child_process";


export const CLI_TIMEOUT_MS = 120_000;

const KILL_GRACE_MS = 3_000;
const MAX_OUTPUT_BYTES = 5_000_000;

export type CliFailureCode =
  | "not-installed"
  | "spawn-failed"
  | "timeout"
  | "bad-output";

export type CliRun =
  | { ok: true; exitCode: number | null; stdout: string; stderr: string }
  | { ok: false; code: CliFailureCode; error: string };

export type CliRequest = {
  command: string;
  args: string[];
  env: NodeJS.ProcessEnv;
  input: string;
  timeoutMs?: number;
  /** Working directory of the child: an empty temp folder. */
  cwd: string;
  /** Injection point for tests. */
  spawnImpl?: typeof spawn;
};

export function shorten(text: string, max = 400): string {
  const clean = text.trim();
  return clean.length > max ? `${clean.slice(0, max)}...` : clean;
}

/**
 * Runs a local CLI with no shell and the input on stdin. Never throws: a process
 * that could not finish comes back as `{ ok: false }`.
 */
export function runCli(request: CliRequest): Promise<CliRun> {
  const {
    command,
    args,
    env,
    input,
    cwd,
    timeoutMs = CLI_TIMEOUT_MS,
    spawnImpl = spawn,
  } = request;

  return new Promise((resolve) => {
    let settled = false;
    let timedOut = false;
    let killTimer: NodeJS.Timeout | undefined;
    let stdout = "";
    let stderr = "";
    let oversized = false;

    const fail = (code: CliFailureCode, error: string): CliRun => ({
      ok: false,
      code,
      error,
    });

    const child = (() => {
      try {
        return spawnImpl(command, args, {
          // An empty folder, so no project instructions can be picked up.
          cwd,
          env,
          shell: false,
          stdio: ["pipe", "pipe", "pipe"],
        });
      } catch (error) {
        resolve(
          fail("spawn-failed", `cannot start ${command}: ${String(error)}`),
        );
        return null;
      }
    })();
    if (!child) return;

    const finish = (result: CliRun) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(result);
    };

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGTERM");
      killTimer = setTimeout(() => child.kill("SIGKILL"), KILL_GRACE_MS);
      killTimer.unref();
      finish(
        fail(
          "timeout",
          `${command} did not answer in ${Math.round(timeoutMs / 1000)} seconds`,
        ),
      );
    }, timeoutMs);

    const collect = (stream: "stdout" | "stderr") => (chunk: Buffer) => {
      if (stream === "stdout") stdout += chunk.toString("utf8");
      else stderr += chunk.toString("utf8");
      if (stdout.length + stderr.length > MAX_OUTPUT_BYTES && !oversized) {
        oversized = true;
        child.kill("SIGKILL");
        finish(fail("bad-output", `${command} returned too much output`));
      }
    };

    child.stdout?.on("data", collect("stdout"));
    child.stderr?.on("data", collect("stderr"));

    child.on("error", (error: NodeJS.ErrnoException) => {
      finish(
        error.code === "ENOENT"
          ? fail("not-installed", `${command} CLI was not found in PATH`)
          : fail("spawn-failed", `cannot start ${command}: ${error.message}`),
      );
    });

    child.on("close", (exitCode) => {
      clearTimeout(killTimer);
      if (!timedOut) finish({ ok: true, exitCode, stdout, stderr });
    });

    // A child that dies early breaks the pipe. `close` reports the real reason.
    child.stdin?.on("error", () => undefined);
    child.stdin?.end(input);
  });
}
