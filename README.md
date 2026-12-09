# all sport Score Predictor

A sponsor-supported, free-to-play football score-prediction platform for the all sport live-programme audience.

## Architecture at a glance

- `apps/client` — React + Vite customer and admin interfaces.
- `apps/api` — Express REST API; the authority for predictions, scoring, campaigns, and reporting.
- `packages/shared` — domain contracts shared by the client and API.
- PostgreSQL — durable application data and audit history.
- Redis — cache, rate limits, and future background-job queues.

Read [the architecture document](docs/architecture.md) before adding product features.
For a recruiter-safe sample walkthrough and the Vercel/Render/Neon setup, see [portfolio deployment](docs/portfolio-deployment.md).
Read [the manual match workflow](docs/manual-match-workflow.md) before operating the score challenge. The earlier provider adapter remains isolated for possible future use, but it is not part of the active admin flow.
Track implementation in [the active work plan](WORKPLAN.md).

## Local setup

On Windows, the reliable local launcher starts PostgreSQL, applies pending migrations, and supervises the API, frontend, and background workers:

1. Install the JavaScript dependencies once: `npm install`.
2. Start everything with `npm run dev`, or double-click `Start All Sport.cmd`.
3. Open `http://127.0.0.1:5174`.

The launcher keeps the website and API on fixed ports and automatically restarts a child service if it exits or stops responding. Useful commands:

- `npm run dev:status` — check the supervisor, PostgreSQL, API, and frontend.
- `npm run dev:stop` — stop all local services cleanly.
- `npm run dev:foreground` — run only the API and frontend in the current terminal for focused debugging.

The API health endpoint is `http://127.0.0.1:4000/api/v1/health`. Runtime logs are stored in `.runtime/local-dev/logs`. An administrator configures the BotFather username and token from the protected Telegram workspace. The server verifies both values, encrypts the token at rest and never returns it to the browser. The administrator then sends `/start` to that bot and connects using their personal Telegram username.

Use the normal `/` and `/admin` pages for real operations. A `?preview=1` URL is ignored unless `VITE_ENABLE_DEMO_MODE=true` is deliberately configured; this prevents design-only sample games and sample winners from being mistaken for PostgreSQL participant records.

For a Docker-based setup or production-style configuration, copy `.env.example` to `.env`, replace every secret, start the supporting services with `docker compose up -d`, and use the individual workspace scripts. Provision the first administrator with the secure stdin workflow described in [Admin access](docs/admin-access.md).

## Current milestone

The modular backend and PostgreSQL structure now cover staff access, manual fixtures and games, guest predictions, reusable sponsor profiles and game-position assignments, result verification/correction, transactional scoring, multi-winner prize selection, winner contact/announcement, Amharic PNG generation, staff Telegram settings, a retrying Telegram outbox, and operational retry endpoints.

The bilingual Games workspace accepts team names, uploaded crests and a 24-hour kickoff time, publishes the game, locks public input at kickoff, and keeps result entry, winner selection, banner preparation and Telegram sharing in one place. Sponsors are registered once with their package, click-through address, logo, and designer-provided banner; publishing preparation then only requires choosing the saved sponsor and an available board. Redis-backed, privacy-safe request throttling protects staff login, prediction submission and sponsor-event ingestion. Read [the production deployment and security gate](docs/deployment-security.md) before launch.

