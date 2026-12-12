# 1baraban-api runbook

Plan: `docs/research/ai-chat-plan.md` (P1 to P3). Contract and engines: `api/README.md`.

## Status (P1 infra, 2026-12-12)

| item | state |
| --- | --- |
| CT | **276 `1baraban-api`** on node **`pve` (192.168.31.182)**, not pve2: this Mac's key is not authorised on pve2 (.183). Move later with vzdump + restore if wanted. |
| IP | **192.168.31.196/24** static (outside the DHCP pool .100 to .179), gw .1, DNS 1.1.1.1 |
| shape | Debian 12, unprivileged, `nesting=1` (systemd in Debian 12 needs it, as on CT 272/275), 1 vCPU, 768 MB, swap 256 MB, 8 GB `local-lvm`, onboot 1 |
| runtime | Node 22.24.0 (NodeSource), pnpm 11.5.2 via corepack, user `onebaraban` |
| code | `/opt/1baraban-api/{api,data}` = `git archive origin/main` at `924b065` (`/opt/1baraban-api/COMMIT`); no git and no secret on the CT |
| service | `1baraban-api.service` active, `127.0.0.1:8787`, `ENGINE=template`; `1baraban-api-restart.path` enabled |
| Turnstile | **on** since 2026-12-12: widget `1baraban-chat` (managed; 1baraban.com, www, localhost), site key `0x4AAAAAAGsoAiCBgfA9RNHc` in `web/nuxt.config.ts`, secret in gateway item `1baraban turnstile secret` and `/etc/1baraban-api.env`. Drop-in `pre-turnstile.conf` removed, service runs with `NODE_ENV=production`; a request without a token gets 403. |
| tunnel | `1baraban-homelab` `4a0e3ad6-b66a-44cc-a7ac-9a4cc14f8342`, healthy, 4 connections (waw); connector `cloudflared.service` in CT 276. Details: `cloudflared.md` |
| DNS | **on** since 2026-12-12: proxied CNAME `api.1baraban.com` -> tunnel `1baraban-homelab` (dashboard shows type Tunnel). Public `/health` ok, `/v1/chat` without a token 403, CORS allows `https://1baraban.com`. Web widget deployed to Pages prod the same day. |
| monitoring | Prometheus CT 206 job `baraban_api` (blackbox `http_2xx` on `https://api.1baraban.com/health`, 60 s); fails until DNS exists; no alert rule yet (TODO after DNS: `probe_success{job="baraban_api"} == 0` for 5m) |
| CI deploy | not set up (section 6): no deploy key, no runner registration yet |

Smoke on the CT, 2026-12-12: `GET /health` -> `{"ok":true,"engine":"template","data_checked":"2026-12-12"}`;
`POST /v1/chat` with `CF-IPCountry: GB`, `Origin: https://1baraban.com` ("where can I bet on Joshua vs Fury") -> 200, intent `where_to_bet`, 3 cards (bet365, Sky Bet, William Hill). Start log: 12 GB operators, 28 facts dropped.

### Redeploy by hand (until CI exists)

```sh
git archive --format=tar.gz -o /tmp/api.tgz origin/main api data
scp /tmp/api.tgz root@192.168.31.182:/root/1baraban-api-deploy/
ssh root@192.168.31.182 'pct push 276 /root/1baraban-api-deploy/api.tgz /root/api.tgz && pct exec 276 -- bash -c \
  "cd /opt/1baraban-api && rm -rf api data && tar xzf /root/api.tgz && chown -R onebaraban:onebaraban . && systemctl restart 1baraban-api"'
```

## Owner actions (Dmytro)

a. **DNS.** Done 2026-12-12. In zone `1baraban.com` (account borntojesus): CNAME `api` -> `4a0e3ad6-b66a-44cc-a7ac-9a4cc14f8342.cfargotunnel.com`, **Proxied** (orange cloud). Check: `curl -s https://api.1baraban.com/health` returns `{"ok":true,...}`; the Prometheus job `baraban_api` turns green.

b. **Turnstile.** Done 2026-12-12 (widget `1baraban-chat`). Cloudflare dashboard, Turnstile, add widget for `1baraban.com` (+ `www.1baraban.com`), mode Managed. The site key goes to the widget unit (web). The secret key: store with the gateway first (`secret_put`, item `1baraban turnstile secret`, tag agent-secret), then on CT 276:
   ```sh
   sed -i 's/^TURNSTILE_SECRET=.*/TURNSTILE_SECRET=<secret>/' /etc/1baraban-api.env
   rm /etc/systemd/system/1baraban-api.service.d/pre-turnstile.conf
   systemctl daemon-reload && systemctl restart 1baraban-api && journalctl -u 1baraban-api -n 5
   ```
   (An agent can do the CT part once the secret is in the gateway.)

c. **Codex (P2).** Create a dedicated ChatGPT account for this service (never the owner's). Then section 3 below: install the Codex CLI on CT 276 and run `sudo -u onebaraban env CODEX_HOME=/var/lib/1baraban-api/codex codex login --device-auth` (device code flow, approve in the browser with the dedicated account). Store `auth.json` with the gateway, then `ENGINE=codex` only after P2 is accepted.

## 1. Container

On `pve2`, unprivileged Debian 12 LXC:

| setting | value |
| --- | --- |
| hostname | `1baraban-api` |
| cores | 1 vCPU |
| memory | 768 MB (service capped at 512 MB) |
| disk | 8 GB |
| features | `nesting=1`, unprivileged (Debian 12 systemd) |
| network | LAN DHCP or static, no ports forwarded |

Record the CT id in the homelab map. Do not use CT 200/201. As built: CT 276, see Status.

## 2. User and Node

```sh
apt update && apt install -y curl ca-certificates rsync git
adduser --system --group --home /home/onebaraban --shell /bin/bash onebaraban
curl -fsSL https://deb.nodesource.com/setup_22.x | bash - && apt install -y nodejs
corepack enable && corepack prepare pnpm@11.5.2 --activate
install -d -o onebaraban -g onebaraban /opt/1baraban-api /var/lib/1baraban-api /var/lib/1baraban-api/codex /var/log/1baraban-api
```

## 3. Codex CLI (only when ENGINE=codex)

```sh
npm install -g @openai/codex   # or the pinned release binary
sudo -u onebaraban env CODEX_HOME=/var/lib/1baraban-api/codex codex login --device-auth
sudo -u onebaraban env CODEX_HOME=/var/lib/1baraban-api/codex codex login status
```

Then, first thing after login: store `/var/lib/1baraban-api/codex/auth.json` with the gateway
(`secret_put`, name `1baraban-api codex auth.json`, tag `agent-secret`). Mode 0600, owner onebaraban.
Never copy the owner's `~/.codex`.

## 4. Env file

```sh
install -m 0640 -o root -g onebaraban deploy/api/env.example /etc/1baraban-api.env
```

Fill `TURNSTILE_SECRET` (from the gateway, `secret_get`), keep `ENGINE=template` until P2 is accepted.

## 5. Code and service

```sh
# first deploy by hand, later CI does it
rsync -a --delete api data /opt/1baraban-api/ --exclude node_modules
chown -R onebaraban:onebaraban /opt/1baraban-api
cp deploy/api/1baraban-api.service deploy/api/1baraban-api-restart.path deploy/api/1baraban-api-restart.service /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now 1baraban-api.service 1baraban-api-restart.path
journalctl -u 1baraban-api -f
```

## 6. CI deploy key (restricted)

- Generate an ed25519 key pair; store the private key with the gateway (`secret_put`) and as the GitHub secret `API_DEPLOY_SSH_KEY`.
- On the CT, in `/home/onebaraban/.ssh/authorized_keys`:
  `command="/usr/bin/rrsync /opt/1baraban-api",restrict ssh-ed25519 AAAA... 1baraban-ci`
  (`rrsync` ships with rsync; the key can only write under `/opt/1baraban-api`).
- GitHub repo variables: `API_DEPLOY_HOST` (CT LAN address), `API_DEPLOY_ENABLED=true` when ready.
- The deploy rsyncs `api/` and `data/` and a new `.deployed` stamp; `1baraban-api-restart.path` restarts the service.
- The self hosted runner (`[self-hosted, homelab]`, CT 229) must be registered for this repo.

## 7. Tunnel and DNS

See `deploy/api/cloudflared.md`. Tunnel `1baraban-homelab`, never `homelab-trinity`.

## 8. Smoke

```sh
curl -s https://api.1baraban.com/health
curl -s -X POST https://api.1baraban.com/v1/chat -H 'content-type: application/json' \
  -d '{"question":"where can I bet on Joshua vs Fury","session_id":"smoke","turnstile_token":"<token from the widget>"}'
```

With `TURNSTILE_SECRET` set, a POST without a real widget token gets 403; that is the expected result from curl.
Local smoke without Turnstile: run on the CT with `NODE_ENV=development` and `curl -H 'CF-IPCountry: GB' http://127.0.0.1:8787/...`.

## 9. Rollback

`systemctl stop 1baraban-api` (the widget falls back to its static answer), remove the `api` CNAME if needed. The static site never depends on this CT.

## 10. Retention

Logs: `/var/log/1baraban-api/YYYY-MM-DD.jsonl`, question text included, no IP, session ids hashed with a per process salt.
The service deletes day files older than 30 days on start and every 24 hours.
