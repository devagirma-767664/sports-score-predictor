# Request rate limiting

The API uses one modular rate-limit service with a Redis-backed atomic fixed-window counter in production. Development and isolated unit tests may use the in-memory store when `REDIS_URL` is not configured.

## Protected operations

| Operation | Primary key | Limit | Window |
| --- | --- | ---: | ---: |
| Staff login | Client address | 30 | 15 minutes |
| Staff login | Client address + normalized email | 8 | 15 minutes |
| Guest prediction | Client address + game | 120 | 1 hour |
| Guest prediction | Normalized phone + game | 8 | 1 hour |
| Sponsor event | Client address | 1,200 | 1 minute |
| Sponsor event | Anonymous viewer token | 240 | 1 minute |

The second login bucket combines the address and email so one attacker cannot globally lock a known staff account. Prediction address limits are intentionally generous because mobile-network carrier NAT can place unrelated listeners behind one public IP.

## Privacy and failure behavior

- Redis keys contain an HMAC digest, never a raw IP address, email, phone number or viewer token.
- Use a dedicated `RATE_LIMIT_KEY_SECRET`; do not reuse phone, session or sponsor-event secrets.
- A configured Redis outage fails closed with `503 RATE_LIMIT_UNAVAILABLE` so throttling cannot be bypassed.
- Exceeded limits return `429`, a stable operation-specific error code, and `Retry-After` plus `RateLimit-*` response headers.
- Redis is mandatory when `NODE_ENV=production`. In-memory counters are only a local-development fallback and do not coordinate across API instances.

## Reverse proxy configuration

Express trusts no forwarding proxy by default. Set `TRUST_PROXY_HOPS` to the exact number of controlled reverse-proxy hops in production so rate limits use the originating client address. An incorrect value can group unrelated visitors or let clients spoof addresses.

## Deployment check

1. Set `REDIS_URL`, `RATE_LIMIT_KEY_SECRET` and the exact `TRUST_PROXY_HOPS` value.
2. Confirm Redis is private to the application network and requires authentication/TLS when the provider supports it.
3. Exercise each protected route until it returns `429` and verify the `Retry-After` header.
4. Stop Redis temporarily and verify protected writes fail with `503 RATE_LIMIT_UNAVAILABLE`.
5. Monitor 429 and 503 counts without logging raw rate-limit subjects.
