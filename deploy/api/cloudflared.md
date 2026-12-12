# Cloudflare Tunnel for api.1baraban.com

A tunnel of its own, `1baraban-homelab`, so this service never touches `homelab-trinity`.
No Cloudflare Access in front of it (fleet rule): the API is public and guarded by Turnstile, CORS and rate limits.

## As built (2026-12-12)

| item      | value                                                                                                                                                                 |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| tunnel    | `1baraban-homelab`, id `4a0e3ad6-b66a-44cc-a7ac-9a4cc14f8342`, remotely managed (`config_src: cloudflare`)                                                            |
| account   | `6bdf0f7918b89392f43859b4d6aec9a8` (borntojesus, same account as the `1baraban.com` zone)                                                                             |
| ingress   | `api.1baraban.com` -> `http://localhost:8787`, catch-all `http_status:404` (config version 1)                                                                         |
| connector | CT 276 `1baraban-api`, `cloudflared.service` (apt `pkg.cloudflare.com`, `--no-autoupdate`), `tunnel run --token-file /etc/cloudflared/token` (0600 root)              |
| metrics   | `:9306` on the CT (`/ready`, `/metrics`)                                                                                                                              |
| token     | gateway vault, item `cloudflare-1baraban tunnel 1baraban-homelab (connector token)` (id `myyq5jqrw2tgjgsu5lklanaqlu`), fields `credential`, `tunnel_id`, `account_id` |
| DNS       | **not created yet** (owner action, see RUNBOOK)                                                                                                                       |

Ingress is edited through the API (or Zero Trust dashboard), not a local `config.yml`:

```sh
# T = wrangler OAuth token (pnpm dlx wrangler whoami refreshes it), A = account id, ID = tunnel id
curl -X PUT -H "Authorization: Bearer $T" -H 'content-type: application/json' \
  https://api.cloudflare.com/client/v4/accounts/$A/cfd_tunnel/$ID/configurations \
  -d '{"config":{"ingress":[{"hostname":"api.1baraban.com","service":"http://localhost:8787"},{"service":"http_status:404"}]}}'
curl -H "Authorization: Bearer $T" https://api.cloudflare.com/client/v4/accounts/$A/cfd_tunnel/$ID   # status, connections
```

## Headers the API relies on

- `CF-IPCountry`: the only source of the visitor country. Cloudflare adds it on proxied hostnames.
- `CF-Connecting-IP`: hashed in memory for the rate limit, never logged.

The API listens on 127.0.0.1 only, so nothing reaches it except through the tunnel.
