# Deploy: 1baraban.com

> **Current host (since the 2026-12 migration): Cloudflare Pages**, project `1baraban-com`
> (account borntojesus), custom domain 1baraban.com. Netlify is no longer the host;
> everything below about Netlify is history. Do not deploy to Netlify.
>
> ```sh
> cd web && pnpm install --frozen-lockfile && pnpm generate   # web/dist, 45 routes, 0 link errors
> wrangler pages deploy web/dist --project-name 1baraban-com --branch main
> deploy/post-deploy-check.sh 1baraban.com prod
> ```
>
> Deployed 2026-12-04: main `d3acd52` (og image, favicon.ico, /contact, llms.txt). Smoke test:
> `/` 200, `/contact/` 200, `/llms.txt` 200, favicon 200, canonical set, robots `index, follow`.
> Helper scripts for the Pages bundle and cutover: `deploy/pages-*.mjs`.

## Chat API (`api.1baraban.com`, since 2026-12-12)

- **Host:** homelab CT 276 `1baraban-api` on node `pve` (192.168.31.182), IP 192.168.31.196, systemd `1baraban-api` on `127.0.0.1:8787`, `ENGINE=template`.
- **Public path:** tunnel `1baraban-homelab` (`4a0e3ad6-b66a-44cc-a7ac-9a4cc14f8342`, account borntojesus), connector in the CT. No Cloudflare Access.
- **Not live yet:** the proxied CNAME `api` -> `<tunnel_id>.cfargotunnel.com` and the Turnstile widget are owner actions.
- **Deploy:** by hand from `git archive origin/main api data` (CI key not set up). Runbook, status and owner actions: `deploy/api/RUNBOOK.md`; tunnel: `deploy/api/cloudflared.md`.
- **Monitoring:** Prometheus CT 206 job `baraban_api` (blackbox `/health` via Cloudflare).

## Legacy (Netlify, retired)

- **Target:** Netlify, full static (`nuxi generate`, nitro preset `netlify_static`)
- **Team:** Dmytro Team (slug `dmytro-team`, owner borntojesus@gmail.com). Pass `NETLIFY_AUTH_TOKEN` per command; never `netlify switch`. The old free team is closing, never use it.
- **Site:** project `1baraban` (site id `1a0d34e9-863a-4890-bb55-7a264591c4db`), domain 1baraban.com + www alias
- **Prod URL:** https://1baraban.com (www.1baraban.com as alias)
- **Previous host:** Vercel, project disabled (402 DEPLOYMENT_DISABLED) on 2026-11-06

## Build (local only, never a Netlify or Vercel remote build)

```sh
cd web && pnpm install --frozen-lockfile && pnpm generate   # output: web/dist
```

Expect 49 prerendered routes and `Total errors: 0` from the link checker.
`/go/<slug>` redirects are written into `web/dist/_redirects` by a nitro hook in
`nuxt.config.ts` (every operator in `data/operators.ts` with a non-null `affiliateUrl`, to that URL); they are excluded from prerender
and the link checker. Query strings (`?src=chat`) do not affect matching and are not passed on; see
`web/README.md`, "Outbound /go links and partner tracking".

## Deploy (prebuilt)

```sh
# draft first (free plan: each prod deploy costs ~15 credits)
NETLIFY_AUTH_TOKEN=<token> netlify deploy --no-build --dir "$PWD/web/dist" --site <site-id>
# then prod
netlify deploy --prod --no-build --dir "$PWD/web/dist" --site <site-id>
deploy/post-deploy-check.sh 1baraban.com prod
```

## DNS (Cloudflare zone, not in our accounts, owner sets it)

| Type  | Name | Target                        | Proxy    |
| ----- | ---- | ----------------------------- | -------- |
| CNAME | @    | apex-loadbalancer.netlify.com | DNS only |
| CNAME | www  | 1baraban.netlify.app      | DNS only |

Remove the old Vercel records (A 76.76.21.21 / CNAME cname.vercel-dns.com).

## Verify

`curl -sI https://1baraban.com/` 200, `/sitemap.xml`, `/robots.txt`, and
`<meta name="robots" content="index, follow` on content pages (no page is noindex).

## Status

2026-11-06: static build verified locally. Netlify site not created: the
logged-in CLI user (borntojesus@gmail.com) only sees team `alpina`. Note: team
`alpina` already holds an old site named `1baraban`.

2026-11-07: finish pass (see docs/PLAN.md). Mock data replaced with sourced facts,
hub/compare/authors/trust pages added. Draft verified; prod publish is a manual
`netlify api restoreSiteDeploy` by Dmytro.

2026-11-07: deploy ef087bc published to prod by Dmytro. Registry NS are
howard/stella (Netlify records). The previous zone's NS (monroe/jay, pointing at
Vercel) were cached by some resolvers with a 48h TTL, so a few ISPs may still
show the old Vercel 404 until about 2026-11-08 21:00 UTC. Check with
`curl --resolve 1baraban.com:443:75.2.60.5 https://1baraban.com/`.

## UAT

VPN-only UAT since 2026-11-20: check every fix here before production. Reachable only from the home LAN (192.168.31.x) or Tailscale; no password.

| What | Where |
| --- | --- |
| URL | https://uat-1baraban.antonyuk.org |
| Command | `deploy/publish.sh uat` (runs `deploy/uat.sh`: production build of the current HEAD, refuses uncommitted tracked changes) |
| Backend | Caddy CT 213, block `https://uat-1baraban.antonyuk.org` (cert via DNS-01) in `/etc/caddy/Caddyfile`, webroot `/var/www/uat-1baraban` |
| Access | AdGuard CT 204 rewrite `uat-1baraban.antonyuk.org` to `192.168.31.213`; no Cloudflare tunnel rule, no public DNS record. Snippet `uat_gate` answers 403 to anything outside 192.168.31.0/24, 100.64.0.0/10 and to requests carrying `Cf-Connecting-Ip` |
| Redirects | `deploy/netlify-to-caddy.mjs` converts the build's Netlify rules into `/etc/caddy/uat/1baraban.caddy`; Caddy restarts only when that file changed (validated first, old file restored on failure) |

No noindex: the HTML is the production build. `/__uat.json` shows the published commit. The Caddy block adds `try_files {path} {path}/index.html {path}.html` so slash-less URLs serve without a redirect, like Netlify with pretty URLs off. Affiliate links: `curl -s -o /dev/null -w '%{http_code} %{redirect_url}' https://uat-1baraban.antonyuk.org/go/leovegas` (302).

Verified 2026-11-20: from the LAN `/` is 200 with the production `<title>`; `dig @1.1.1.1 uat-1baraban.antonyuk.org` gives no answer (NXDOMAIN, nothing public to reach); a request with `Cf-Connecting-Ip` set gets 403.

```bash
deploy/publish.sh uat
curl -s https://uat-1baraban.antonyuk.org/__uat.json
```
