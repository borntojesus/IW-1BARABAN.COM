# 1baraban.com web app

Nuxt 3 static site (`pnpm generate`, output `web/dist`), hosted on Cloudflare Pages. Build and deploy steps: [../DEPLOY.md](../DEPLOY.md).

## Outbound /go links and partner tracking

**How the rules are generated.** The `nitro:init` hook in `nuxt.config.ts` writes one line per operator in `data/operators.ts` into `dist/_redirects`, ahead of the preset's own rules:

```
/go/leovegas  https://leovegas.com/?aff=1baraban  302
```

An operator with `affiliateUrl: null` gets no rule, so `/go/<slug>` returns 404, and the site shows a plain notice instead of the "Visit" button. Mr Green is set up this way because its UKGC licence was surrendered on 28 Oct 2024 (`docs/sources/ukgc.json`). `/go/` is excluded from prerender and from the link checker, and `robots.txt` disallows it.

**`?src=chat` still redirects.** The chat links to `/go/<slug>?src=chat`. Cloudflare Pages matches a `_redirects` source as a file path only; matching on query parameters is listed as not supported ([Pages redirects docs](https://developers.cloudflare.com/pages/configuration/redirects/)). So the query string does not affect the match and the existing rules work unchanged. Checked on prod on 2026-12-12: `curl -sI 'https://1baraban.com/go/leovegas?src=chat'` returns `302` to `https://leovegas.com/?aff=1baraban`.

**`src` does not reach the partner.** The docs do not say whether the incoming query is carried over. In practice, when the destination already has its own query (all our rules do), Cloudflare sends the destination exactly as written: `src=chat` is dropped. That is safe for partner tracking, since the partner always gets its own parameters untouched, but it also means the partner cannot tell chat clicks from page clicks.

**What to check once real tracking URLs arrive.** No partner programme is live yet (see `docs/PLAN.md`); the current `?aff=` style parameters are placeholders.

- Paste the exact tracking URL from the partner dashboard into `affiliateUrl`, then run `curl -sI https://1baraban.com/go/<slug>` and confirm the `location` header is that URL byte for byte.
- To split chat from page clicks, use the partner's own sub ID field (often `subid`, `sub1`, `clickref`, `btag` suffix) rather than our `src`. Since Cloudflare will not copy `src` across, that needs either a second rule per operator (for example `/go/<slug>/chat` to the tracking URL with `subid=chat`) or a small Pages Function; do not invent a parameter name the partner does not document.
- Never append our own parameters to a tracking URL without the partner confirming it, since unknown parameters can break some trackers' signature checks.
