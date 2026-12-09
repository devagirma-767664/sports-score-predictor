# Automated fixture and winner workflow

## Provider decision

Google's public match cards are a consumer search feature, not a supported football-data API. The platform therefore does not scrape Google. Match data is obtained through the `FootballFixtureProvider` interface, with `football-data.org` as the first implementation. The initial competition allow-list is deliberately small:

- `PL` — Premier League
- `CL` — UEFA Champions League

The adapter boundary keeps competition expansion or a future provider change out of the game, scoring, winner and banner domains.

## End-to-end flow

```text
fixture-sync-worker
  -> import/update PL + CL fixtures, teams and kickoff times
  -> admin selects a fixture, reviews Amharic names and publishes
  -> prediction game becomes automation-enabled
  -> match-automation-worker polls the selected match
       before kickoff: keep countdown and rescheduling current
       at kickoff: lock the prediction game
       live: poll provider state
       final: verify score + score every prediction in one transaction
       winner: earliest exact prediction by submitted_at, then prediction id
       banner: queue the reviewed Amharic winner specification
  -> banner-worker renders the PNG
  -> Telegram outbox sends the private winner notice and ready PNG to admin
```

Prize fulfilment and the Facebook post remain outside the system. The system sends the generated asset to the connected admin Telegram account; it does not post to Facebook.

## Safety and correctness rules

- Provider English names never count as reviewed Amharic. A game cannot be published until the game, competition and both team names have approved Amharic copy.
- The prediction deadline is the provider kickoff timestamp. The public API still rejects submissions by server/database time even if a worker is delayed.
- Provider results use the existing atomic result transaction, including scoring, result revision and weekly/monthly leaderboard rebuilds.
- Winner selection is deterministic: exact score (`points = 3`), earliest `submitted_at`, then prediction UUID as the final tie-breaker.
- A game needs an active prize before it finishes to produce a winner banner. A final game with no active prize or no exact prediction is recorded as `completed_no_winner`.
- Work is claimed with a database lease and `SKIP LOCKED`, so multiple worker processes do not handle the same game concurrently.
- Provider failures are recorded on the prediction game and retried. The Games workspace exposes the failure instead of silently claiming success.

## Runtime configuration

Required for live provider operation:

```text
FOOTBALL_DATA_API_KEY=...
FOOTBALL_DATA_BASE_URL=https://api.football-data.org/v4
FIXTURE_SYNC_INTERVAL_SECONDS=21600
MATCH_AUTOMATION_POLL_INTERVAL_SECONDS=15
MATCH_LIVE_REFRESH_SECONDS=45
MATCH_SCHEDULED_REFRESH_SECONDS=900
```

The workers are separate long-running processes:

```text
npm run worker:fixtures -w @kickoff/api
npm run worker:matches -w @kickoff/api
npm run worker:banner -w @kickoff/api
npm run worker:telegram -w @kickoff/api
```

The sponsor-logo worker remains independent. Production supervision must restart failed workers and retain their logs.

## Operations

The admin Games page reads provider health from `GET /api/v1/admin/fixtures/provider-status`. An administrator can request an immediate refresh with `POST /api/v1/admin/fixtures/sync`; scheduled refreshes remain the responsibility of `fixture-sync-worker`.

The initial deployment intentionally uses the provider's free plan. Scores can be delayed, so “as soon as the game ends” means as soon as that feed reports `FINISHED` and supplies a complete full-time score. The automation does not guess or scrape a result while it waits. A live-score plan can be substituted later without changing the workflow.
