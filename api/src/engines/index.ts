import type { Engine } from "../types";
import type { ModelOutput } from "../validator";
import { callCodex, type CodexOptions } from "./codex";
import { callApi } from "./api";

export type EngineResult =
  { ok: true; output: ModelOutput } | { ok: false; error: string };

/** A model engine: gets the facts prompt (never the visitor text), returns structured output. */
export type ModelEngine = {
  name: Exclude<Engine, "template">;
  run(prompt: string): Promise<EngineResult>;
};

export function parseEngine(value: string | undefined): Engine {
  return value === "codex" || value === "api" ? value : "template";
}

export function createEngine(
  name: Engine,
  codex: CodexOptions = {},
): ModelEngine | null {
  if (name === "codex")
    return { name, run: (prompt) => callCodex(prompt, codex) };
  if (name === "api") return { name, run: callApi };
  return null;
}

/**
 * Small FIFO with fixed concurrency. Codex on one subscription runs one call at
 * a time (CODEX_CONCURRENCY=1). When the queue is full the caller keeps the
 * template answer instead of waiting.
 */
export class Queue {
  private running = 0;
  private waiting: (() => void)[] = [];

  constructor(
    readonly concurrency: number,
    readonly maxDepth: number,
  ) {}

  get depth(): number {
    return this.running + this.waiting.length;
  }

  /** Returns null when full: the job was not accepted. */
  push<T>(job: () => Promise<T>): Promise<T> | null {
    if (this.waiting.length >= this.maxDepth) return null;
    return new Promise<T>((resolve, reject) => {
      const start = () => {
        this.running++;
        job()
          .then(resolve, reject)
          .finally(() => {
            this.running--;
            this.waiting.shift()?.();
          });
      };
      if (this.running < this.concurrency) start();
      else this.waiting.push(start);
    });
  }
}
