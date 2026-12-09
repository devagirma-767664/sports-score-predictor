# Backend logic design

## Decisions locked for the first release

| Concern | Decision |
| --- | --- |
| Entry model | Free-to-play. There is no user stake, odds, cash-out, or payment workflow. |
| Game selection | Fixtures remain private inventory until an admin creates and publishes a `prediction_game`. The public page never chooses or publishes a match automatically. |
| Prediction window | A prediction game has explicit `opens_at` and `prediction_deadline_at` values, normally closing at kickoff. The API uses database time and closes the window exactly at that instant. |
| Participant identity | No account or profile. Every submission contains a name and phone number. |
| One-entry rule | The normalized phone may submit exactly once per prediction game. The database rejects duplicate `(participant, game)` entries. |
| Prediction changes | Guest predictions are immutable. A repeated phone receives `PHONE_ALREADY_ENTERED`; it cannot overwrite the original prediction. |
| Points | Exact final score = 3 points. Correct outcome (home win, draw, away win) = 1 point. Wrong outcome = 0. |
| Official results | The admin enters the official full-time score and asks the system to verify it and select the earliest exact prediction. |
| Winner trust | Only a provisional winner must prove access to the submitted phone before prize fulfilment. Selection and disqualification are audited. |
| Sponsor ads | The admin reuses a sponsor profile/logo, books Title, Gold or Silver for a draft game, records price/payment and uploads the designer's finished package-shaped banner. The server validates capacity/readiness and handles responsive placement. Google ads stay separate. |
| Winner fulfilment | The admin calls the winner and handles the prize outside the system. The platform records selection/announcement only. |
| Promotional banners | Match-promotion artwork is handled outside the system. The system generates only the Facebook-ready winner announcement after winner selection. |
| Telegram | The bot privately delivers banner previews and operational details to allowlisted admin chats. Facebook posting remains a manual admin action. |
| Language | The public UI supports Amharic and English and remembers the choice. Facebook banner copy is always reviewed Amharic; only the winner name is preserved verbatim in its original script. |

The implementation lives in [the initial SQL migration](../apps/api/db/migrations/001_initial_schema.sql), [prediction logic](../apps/api/src/modules/predictions/scoring.ts), and [sponsor selection logic](../apps/api/src/modules/sponsors/campaign-selection.ts).

## Actors and permissions

| Actor | Allowed work |
| --- | --- |
| Visitor | Browse published prediction games, assigned sponsors, public leaderboards, and rules. |
| Participant | Enter a name, phone and score once per published game without registering or signing in. |
| Moderator | Read operational inventory and reports. Result and prize mutations remain admin-only. |
| Admin | Choose fixtures, create/publish/cancel games, assign sponsors and prizes, verify results, manage users, and inspect reports. |
| Background worker | Imports fixtures/results, marks status transitions, calculates points, refreshes rankings, and closes campaigns. |

Role checks happen in the API, never in React alone. The admin dashboard only exposes capabilities the server also authorizes.

## Prediction write transaction

`POST /api/v1/games/:gameId/predictions` accepts `{ participantName, phoneNumber, homeScore, awayScore }` without participant authentication:

```text
BEGIN
  Normalize the phone to E.164 and derive its keyed hash.
  Read prediction_game and its match FOR UPDATE.
  Require game.status = published.
  Read database NOW(); reject if NOW() is outside opens_at/prediction_deadline_at.
  Reject cancelled/postponed fixtures and invalid score values.
  Create/reuse the protected participant contact by phone hash.
  Insert one prediction on (participant_id, prediction_game_id).
  If that unique key exists, return PHONE_ALREADY_ENTERED without changing it.
  Insert an audit log and save the idempotency response.
COMMIT
```

This prevents two tabs, a slow network request, or a delayed job from creating a late or duplicated prediction. The front-end countdown is only a convenience; it is not security. Without OTP at entry time, the system enforces phone uniqueness but cannot prove the submitter owns that number; rate limits reduce abuse and winners are verified before fulfilment.

The API returns a stable response for the same `Idempotency-Key` header. A retry after a flaky mobile connection therefore does not submit two predictions.

## Result and scoring workflow

```text
fixture provider reports finished result
        ↓
fixture may become finished_pending_verification
        ↓
provider verifies the final result automatically (admin correction remains available)
        ↓
one PostgreSQL transaction scores every prediction
        ↓
each prediction receives 0 / 1 / 3 points and can be explicitly rescored after a correction
        ↓
leaderboard entries and prize eligibility refresh
        ↓
fixture becomes final and game becomes completed; every change is audited
```

If a provider later corrects a score, an admin uses the separate correction action and supplies a reason. The transaction increments `result_revision`, rescores predictions, rebuilds weekly/monthly totals, and records old/new values in `audit_logs`. A correction is blocked while a selected or announced winner exists.

## Ranking and tie-break rules

The order for weekly/monthly leaderboards is:

1. Total points, descending.
2. Exact-score predictions, descending.
3. Correct-outcome predictions, descending.
4. Earlier last eligible prediction, ascending.
5. Shared rank if still tied; a prize campaign specifies whether a draw/lot is used.

The service persists the name and values used to rank a winner in `eligibility_snapshot`, so reporting remains explainable without a user profile.

## Sponsor delivery algorithm

The public page asks the API for a named slot in the context of a published prediction game, device, competition, and anonymous first-party viewer key. The API does this:

1. Consider only campaigns that are `active`, inside their dates, and have a successfully processed sponsor logo.
2. Exclude campaigns that have met that viewer's daily frequency cap.
3. Exclude levels that are not allowed in the requested preset position.
4. Prefer campaigns assigned to that prediction game, then competition-targeted campaigns, then general campaigns.
5. Within equal targeting, prefer the higher commercial level and then the level-derived priority.
6. Use stable weighted ordering per viewer/slot/day and fill up to the position's preset capacity without duplicating a sponsor.
7. Return placement payloads containing the processed logo, sponsor information, level, system template, disclosure, destination, and impression identifier.
8. Record a deduplicated impression only after the ad becomes viewable; record a click before redirecting/opening the partner site.

Title Sponsor inventory is exclusive: a campaign creation transaction takes a per-game PostgreSQL advisory lock and rejects another non-ended Title campaign with overlapping dates for the same prediction game. Draft and paused campaigns still reserve the package. Activation uses the same lock and requires an active sponsor, an unexpired campaign, and at least one processed ready logo. The browser does not choose a sponsor or report trusted counts.

The placement endpoint issues an opaque first-party viewer cookie and returns a signed `impressionId` only for direct sponsors. That token binds campaign, processed logo, public game, placement, slot index, viewer hash and expiry. `POST /api/v1/sponsor-events` accepts `impression` or `click`, verifies the signature and cookie binding, and stores at most one of each event kind per token. The client still decides when an element becomes viewable, but it cannot substitute campaign identity, submit a house promotion as a sponsor event, or directly supply frequency-cap totals.

Admin campaign previews are data-driven rather than uploaded artwork: the preview API expands the campaign level into its complete placement list, including the system template, location, capacity and whether the current processed logo is renderable. Reporting reads a repeatable PostgreSQL snapshot and returns aggregate totals plus campaign and placement breakdowns. Date windows are limited to 366 days, and raw viewer hashes are never returned to staff.

## Background jobs

| Job | Cadence | Safe retry behavior |
| --- | --- | --- |
| Fixture sync | Every 30–60 minutes | Upsert admin-selectable fixture inventory by provider fixture ID. Never auto-publish. |
| Game deadline/state transition | Every minute | Lock expired published games; API still validates in the transaction. |
| Result sync | Every 2–5 minutes for live/just-finished matches | Mark results pending verification, do not award points. |
| Scoring | Inside result verification | Score/rescore all game predictions and rebuild affected periods atomically. |
| Leaderboard refresh | After a scoring run | Rebuild the affected period in one transaction. |
| Campaign expiry | Hourly | State transition only; never delete campaign history. |
| Sponsor logo processing | Event-driven/polling fallback | Claim with `SKIP LOCKED`; reclaim stale work; write a deterministic master key; transition only `processing` rows to ready/failed. |
| Banner render | Event-driven | Render from a versioned payload; retry safely using the banner row. |
| Telegram delivery | Event-driven with retry | Send one outbox item per staff recipient and mark it sent only after Telegram accepts it. |

PostgreSQL currently coordinates the durable banner and Telegram outboxes with `SKIP LOCKED`, stale-claim recovery and retry backoff. Redis remains a deployment choice for distributed rate limits and higher-throughput queue wakeups; PostgreSQL remains the source of truth for every business decision.

## API error language

The API will return a predictable error envelope:

```json
{
  "error": {
    "code": "PREDICTION_LOCKED",
    "message": "Predictions for this match are closed.",
    "requestId": "..."
  }
}
```

Useful codes include `INVALID_PHONE_NUMBER`, `PHONE_ALREADY_ENTERED`, `MATCH_NOT_ELIGIBLE`, `PREDICTION_LOCKED`, `INVALID_SCORE`, `IDEMPOTENCY_CONFLICT`, `FORBIDDEN`, and `RATE_LIMITED`. `UNAUTHENTICATED` applies only to the admin workspace.

## Next backend implementation slice

1. Run all migrations and concurrency integration tests when PostgreSQL is available.
2. Bind presigned upload and the media workers to the selected object-storage/CDN and malware-scanning providers.
3. Select and bind the football fixture provider.
4. Add production Redis throttling to sign-in, prediction and sponsor-event endpoints.
5. Build the React public/admin surfaces and wire sponsor viewability events.

## Banner and Telegram workflow

The detailed rendering and delivery contract is documented in [admin-telegram-banners.md](admin-telegram-banners.md).
Sponsor package rules and the admin workflow are documented in [sponsor-advertising.md](sponsor-advertising.md).


