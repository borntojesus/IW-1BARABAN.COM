const SITEVERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export type TurnstileVerifier = (
  token: string | undefined,
  ip: string | undefined,
) => Promise<boolean>;

/**
 * Cloudflare Turnstile server check. Without TURNSTILE_SECRET (dev only) every
 * request passes and a warning is logged once; server.ts refuses to start in
 * production without the secret.
 */
export function createTurnstile(
  secret: string | undefined,
  warn: (msg: string) => void,
  fetchImpl: typeof fetch = fetch,
): TurnstileVerifier {
  if (!secret) {
    let warned = false;
    return async () => {
      if (!warned) {
        warned = true;
        warn("TURNSTILE_SECRET is not set: Turnstile check skipped (dev only)");
      }
      return true;
    };
  }
  return async (token, ip) => {
    if (!token || token.length > 2048) return false;
    const form = new URLSearchParams({ secret, response: token });
    if (ip) form.set("remoteip", ip);
    try {
      const res = await fetchImpl(SITEVERIFY, {
        method: "POST",
        body: form,
        signal: AbortSignal.timeout(5000),
      });
      const body = (await res.json()) as { success?: boolean };
      return body.success === true;
    } catch {
      return false;
    }
  };
}
