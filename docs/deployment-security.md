# Production deployment and security gate

This checklist is required before the public All Sport site is exposed to real participants.

## 1. Use separate production infrastructure

- Run PostgreSQL and Redis on private networks. Do not expose ports `5432` or `6379` to the internet.
- Use a managed database or encrypted database volume, daily backups, and a tested restore procedure.
- Terminate HTTPS at a trusted reverse proxy. Redirect HTTP to HTTPS.
- Serve the React build and `/api` from the same HTTPS origin where possible. If they are separate, set `CORS_ORIGIN` to the exact public frontend origin.
- Persist `ASSET_STORAGE_DIRECTORY` outside the application release directory, or use the private AletCloud S3-compatible bucket. In S3 mode, the API proxies only `/assets` objects; the bucket itself remains private.

## 2. Required production environment

The API refuses to start in production unless all of these are present:

- `DATABASE_URL` and `REDIS_URL`
- `RATE_LIMIT_KEY_SECRET`, `PHONE_HASH_SECRET`, `PHONE_ENCRYPTION_KEY`, and `SPONSOR_EVENT_SECRET`
- an HTTPS `PUBLIC_ASSET_BASE_URL`, plus either `ASSET_STORAGE_DIRECTORY` (filesystem mode) or the Alet S3 bucket settings (S3 mode)
- an HTTPS `CORS_ORIGIN`

Generate unrelated random secrets. `PHONE_ENCRYPTION_KEY` must be a base64-encoded 32-byte AES-256-GCM key. Never reuse local `.env` values or the administrator password shared during development; create a fresh production administrator using the stdin bootstrap command.

## 3. Release sequence

1. Build and test: `npm run typecheck`, `npm run test`, `npm run build`.
2. Back up PostgreSQL, then run `npm run db:migrate -w @kickoff/api` with production environment variables.
3. Start the API plus the banner, Telegram, sponsor-logo, fixture, and match workers as separately supervised processes.
4. Confirm `/api/v1/health` through the public HTTPS domain.
5. Sign in as a production administrator, register one test sponsor, upload the correct-shape logo/banner, assign it to a draft game, and verify that publishing fills the selected board.
6. Confirm a test winner banner and the private Telegram contact message before accepting real predictions.

## 4. Controls verified in the application

- Admin sessions are HttpOnly, Secure-in-production, SameSite=Strict cookies backed by hashed server-side session tokens.
- Admin mutations require both an authenticated role and the configured browser origin; unknown browser origins receive `403`.
- Staff login, guest predictions, sponsor events, and public endpoints use scoped rate limits. Production requires Redis.
- Winner phone numbers are encrypted at rest and are only decrypted inside the Telegram delivery worker.
- Sponsor uploads are size-limited, signature-checked, decoded by Sharp with pixel limits, normalized to WebP, and served as non-executable static assets with `nosniff`.
- Sponsor campaigns snapshot the saved artwork and contact link when assigned, preserving historical game records.
- API responses include anti-framing, content-type, referrer, permissions, opener, CSP, and production HSTS headers.

## 5. Operational checks

- Restrict database/Redis/firewall access to application hosts only.
- Keep bot tokens, database URLs, and `.env` files out of Git and deployment logs.
- Review audit logs and failed Telegram deliveries daily during the launch period.
- Rotate the BotFather token, admin credentials, and application secrets immediately after any suspected exposure.
- Subscribe to dependency alerts and run `npm audit --omit=dev --audit-level=high` before each release.
