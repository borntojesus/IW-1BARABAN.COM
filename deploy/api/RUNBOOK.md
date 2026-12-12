# 1baraban-api runbook

Plan: `docs/research/ai-chat-plan.md` (P1 to P3). Contract and engines: `api/README.md`.
Nothing here has been run yet: CT, tunnel, DNS and the Codex login are owner actions.

## 1. Container

On `pve2`, unprivileged Debian 12 LXC:

| setting | value |
| --- | --- |
| hostname | `1baraban-api` |
| cores | 1 vCPU |
| memory | 768 MB (service capped at 512 MB) |
| disk | 8 GB |
| features | `nesting=0`, unprivileged |
| network | LAN DHCP or static, no ports forwarded |

Record the CT id in the homelab map. Do not use CT 200/201.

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
