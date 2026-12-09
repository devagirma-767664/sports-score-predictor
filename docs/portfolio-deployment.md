# Portfolio preview deployment

The Vercel frontend can present a sample-data walkthrough at `/?preview=1` and `/admin?preview=1` when `VITE_PORTFOLIO_PREVIEW_MODE=true` is set at build time. A visible notice says the data is sample-only and predictions are not saved. The normal `/` and `/admin` routes use the API and PostgreSQL.

The proposed free-tier stack is Vercel (React), Render (Express and private Redis-compatible Key Value), and Neon (PostgreSQL). The Render Blueprint in `render.yaml` asks for `DATABASE_URL` during creation and generates unrelated application secrets. The free Render filesystem is ephemeral; media uploads will be lost on restart. It is suitable only for this portfolio preview, not a launch with real participants or sponsors.

Before a real public launch, complete `docs/deployment-security.md`: use persistent private object storage, backups and restore test, separately supervised workers, a fresh administrator, and full end-to-end verification. Do not collect real phone numbers or announce a prize campaign from the free preview deployment.
