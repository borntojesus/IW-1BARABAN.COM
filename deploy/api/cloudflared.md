# Cloudflare Tunnel for api.1baraban.com

A tunnel of its own, `1baraban-homelab`, so this service never touches `homelab-trinity`.
No Cloudflare Access in front of it (fleet rule): the API is public and guarded by Turnstile, CORS and rate limits.

## Ingress (`/etc/cloudflared/config.yml` on the API CT)

```yaml
tunnel: 1baraban-homelab
credentials-file: /etc/cloudflared/1baraban-homelab.json
ingress:
  - hostname: api.1baraban.com
    service: http://localhost:8787
    originRequest:
      connectTimeout: 10s
  - service: http_status:404
```

## Steps (owner runs them, see RUNBOOK.md)

1. `cloudflared tunnel login` with the account that holds the `1baraban.com` zone.
2. `cloudflared tunnel create 1baraban-homelab`; store the credentials JSON with the gateway (`secret_put`) before anything else.
3. `cloudflared tunnel route dns 1baraban-homelab api.1baraban.com` (proxied CNAME).
4. `cloudflared service install` and `systemctl enable --now cloudflared`.

## Headers the API relies on

- `CF-IPCountry`: the only source of the visitor country. Cloudflare adds it on proxied hostnames.
- `CF-Connecting-IP`: hashed in memory for the rate limit, never logged.

The API listens on 127.0.0.1 only, so nothing reaches it except through the tunnel.
