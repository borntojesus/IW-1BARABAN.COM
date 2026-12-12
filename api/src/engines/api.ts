import type { EngineResult } from "./index";

/**
 * ENGINE=api: a paid model API (plan decision 4, still open).
 *
 * TODO(plan decision 4): pick the provider once the Codex subscription limit is
 * measured in P3. Then: read the key from the env file (stored via gateway
 * secret_put first, never in the repo), send the same facts prompt with the
 * same OUTPUT_SCHEMA as structured output, cap tokens, and return the parsed
 * ModelOutput. Until then every call fails and the template answer stays.
 */
export async function callApi(_prompt: string): Promise<EngineResult> {
  return { ok: false, error: "api engine not implemented (plan decision 4)" };
}
