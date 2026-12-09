# Result, winner and Telegram operations

This is the implemented admin workflow after a football match ends.

## 1. Verify the final result

`GET /api/v1/admin/games/:gameId/result` reloads the saved verified summary for a returning admin and returns `null` while the game still awaits verification.

`POST /api/v1/admin/games/:gameId/result/verify`

```json
{ "homeScore": 2, "awayScore": 1 }
```

The admin-only transaction locks the game and match, stores the official result, marks the match `final`, marks the prediction game `completed`, scores all predictions (`3` exact, `1` correct outcome, `0` otherwise), rebuilds the Addis Ababa weekly/monthly leaderboard periods, and writes `result.verified` to the audit log. Repeating the same verified score is idempotent.

A different score must use `POST /api/v1/admin/games/:gameId/result/correct` with a 10–500 character reason. Correction increments `matches.result_revision` and repeats scoring/ranking atomically. It is blocked while a selected or announced winner exists.

## 2. Prepare and activate a prize

Create a game-scoped prize with `POST /api/v1/admin/prizes`, including a reviewed Amharic `titleAm`, then activate it with `POST /api/v1/admin/prizes/:prizeId/activate`.

The first-release eligibility rule is intentionally fixed: only exact-score predictions (`3` points) are eligible. The earliest immutable `submitted_at` wins, with prediction ID as the deterministic tie-breaker for identical timestamps. The algorithm, selected submission time, eligible count, rule and selected prediction are stored in `eligibility_snapshot` for dispute review. A disqualified prediction is excluded from replacement selection. The protected manual endpoint remains available as an operational fallback, while provider-managed games invoke the same repository automatically after final-score verification.

Selection atomically creates the winner and queues the 1080×1350 Amharic announcement banner. Only the protected winner endpoint decrypts and returns the phone number. Telegram delivery is a separate explicit admin action after the banner is ready.

## 3. Call and close the winner

- `POST /api/v1/admin/prize-winners/:winnerId/contacted` records the external phone call and optional notes.
- `POST /api/v1/admin/prize-winners/:winnerId/disqualify` requires a reason, invalidates its queued artwork/notifications, and permits a replacement draw.
- `POST /api/v1/admin/prize-winners/:winnerId/announce` requires both a recorded contact and a ready banner, then marks the winner announced and prize awarded.
- `POST /api/v1/admin/prize-winners/:winnerId/share-telegram` queues the ready Facebook banner for connected administrator chats.

The platform never fulfils the prize or publishes to Facebook automatically.

## 4. Banner and Telegram workers

Run the workers as separate processes:

```text
npm run worker:sponsor-logos -w @kickoff/api
npm run worker:banner -w @kickoff/api
npm run worker:telegram -w @kickoff/api
```

The media workers require `ASSET_STORAGE_DIRECTORY` and `PUBLIC_ASSET_BASE_URL`. The banner renderer ships the pinned `@fontsource/noto-sans-ethiopic` package; `BANNER_FONT_FILE` can override it. The Telegram worker requires `TELEGRAM_BOT_TOKEN` and `PHONE_ENCRYPTION_KEY`.

Each staff member connects a chat through `/api/v1/admin/telegram-settings` and can queue a test. Telegram is outbound-only. Winner phones are decrypted only inside the protected admin service and Telegram worker, never placed in banner specs or rendered pixels.

Banner and notification status is available under `/api/v1/admin/operations`. Failed rows can be explicitly retried. Workers claim with `FOR UPDATE SKIP LOCKED`, recover stale claims, and use retry-safe deterministic media keys.

The protected React workspace exposes these controls at `/admin/telegram`: each staff member can save and test their own Chat ID, while administrators can filter banner and notification jobs, inspect safe failure summaries, refresh status and explicitly retry failed work. The monitoring responses never include notification payloads or winner phone numbers.

## 5. Deployment gate

Migration `011_results_winners_and_outbox.sql` adds result revisions, winner contact fields, one-current-winner enforcement, and durable worker claim metadata. It must be run after migrations `001`–`010` on the target PostgreSQL instance before these endpoints or workers are started. Migrations `009` and `010` intentionally separate the sponsor-logo enum change from its first indexed use for PostgreSQL compatibility.
