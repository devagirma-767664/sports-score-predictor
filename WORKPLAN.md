# all sport Score Predictor work plan

Last updated: 2026-10-19  
Status: active development  
Stack: PostgreSQL, Express, React, Node.js/TypeScript

## Product goal

Build a mobile-first, free football score-prediction platform for the radio programme’s Facebook audience. Visitors enter a name, phone number and predicted score without creating an account. One normalized phone number may submit one immutable prediction per game. Direct local sponsors fund the product through preset advertising packages. Administrators control games, sponsors, results, winners, Amharic promotional artwork and private Telegram notifications.

The first release does not include paid entry, betting odds, cash-out, automatic Facebook posting or automatic prize fulfilment.

## Locked decisions

- Public participation requires no account or password.
- A normalized phone number can submit once per prediction game.
- Predictions close using server/database time and cannot be edited.
- The admin enters both teams, uploads their logos and publishes a kickoff in 24-hour format. The system closes entries automatically at kickoff; after full time the admin enters the final score and asks the system to select the earliest exact prediction.
- Sponsor packages are Title, Gold and Silver. A reusable logo is used in the moving trail and winner announcement; a designer-supplied, package-shaped banner fills the paid website positions without cropping.
- Empty paid public sponsor positions promote `Advertise here` and link to the Contact Us page; the shared sponsor trail contains active sponsors only.
- The public site supports Amharic and English and defaults to Amharic.
- Facebook artwork uses reviewed Amharic copy; the winner name remains exactly as entered.
- Telegram is outbound-only in the first release. Facebook posting remains manual.

## Definition of done

A feature is complete only when:

- database constraints and server authorization enforce its important rules;
- request and response contracts are typed and validated;
- automated tests cover success, validation and important conflict paths;
- Amharic and English UI copy is complete where the feature is public;
- mobile layout, keyboard access and error states are checked;
- audit/privacy requirements are satisfied;
- type checking and the production build pass;
- relevant architecture and operator documentation is updated.

## Phase 0 — foundation and product rules

- [x] PERN workspace, shared contracts and API health endpoint.
- [x] Initial PostgreSQL schema and migration runner.
- [x] Prediction lifecycle, phone normalization/encryption and scoring rules.
- [x] Sponsor levels, preset positions, capacity and stable selection logic.
- [x] Empty sponsor-position Contact Us promotion.
- [x] Amharic/English public language layer.
- [x] Versioned Amharic banner copy and Telegram/Facebook caption contracts.
- [x] Title-sponsor exclusivity and banner-copy approval rules.
- [x] Run migrations `001`–`019` against local PostgreSQL 18 and replay the migration runner safely.

## Phase 1 — games and admin access

Objective: allow authorized staff to prepare a game and allow the public to read only published games.

- [x] Add the database-backed public game list and game-detail API, including PostgreSQL integration verification.
- [x] Add staff password hashing, login, refresh/logout, secure session cookies and Redis-backed sign-in throttling.
- [x] Add role middleware for moderator and admin capabilities.
- [x] Add admin fixture creation/import and searchable fixture inventory. Manual fallback plus licensed Premier League (`PL`) and Champions League (`CL`) synchronization are implemented behind a provider adapter.
- [x] Add create/edit/publish/lock/cancel game endpoints with repository/service tests and PostgreSQL lifecycle verification.
- [x] Require reviewed Amharic game/team/competition copy before publication.
- [x] Publish the game and countdown without generating or sending a match-promotion banner; match promotion is handled outside the system.
- [x] Record fixture and game admin state changes in `audit_logs`.

Acceptance criteria:

- Draft games never appear in public endpoints.
- Invalid transitions return stable error codes.
- Only an active authorized staff user can publish or cancel.
- Published responses include English and reviewed Amharic display fields.

## Phase 2 — guest prediction flow

Objective: let a visitor submit one valid score prediction without registering.

- [x] Build the mobile public game list/detail and countdown.
- [x] Build the name, phone and score form in Amharic and English.
- [x] Implement the transactional prediction endpoint with idempotency and PostgreSQL concurrency verification.
- [x] Normalize Ethiopian phone variants and encrypt the recoverable number.
- [x] Enforce the unique `(participant, prediction game)` rule in PostgreSQL.
- [x] Add server/database-time deadline, game-status and score validation.
- [x] Add Redis-backed address/phone rate limiting, privacy-safe keys and bilingual abuse-safe error messages.
- [x] Add confirmation and already-entered states.
- [x] Require the current rules/privacy versions on every submission and store both with a server-side consent timestamp.

Acceptance criteria:

- Concurrent submissions from the same phone create one prediction.
- The deadline is enforced even if the background lock job is delayed.
- Public/API responses never reveal whether a phone belongs to another game participant.

## Phase 3 — sponsor administration and delivery

Objective: let the admin register a reusable sponsor, book a level for a draft game, attach finished artwork and publish only ready advertising inventory.

- [ ] Build sponsor profile and logo-upload endpoints. Protected profile/list, direct browser upload, safe local source storage and trusted object-source registration APIs are implemented; production object storage and PostgreSQL verification remain.
- [ ] Validate/scan uploads and create the normalized 1024-pixel logo master. Safe concurrent claiming, stale-job recovery, actual size/signature verification, metadata stripping, static-image enforcement and bounded WebP generation are implemented and tested; malware scanning, object-storage adapter and PostgreSQL verification remain.
- [x] Build the guided sponsor-booking workflow with game, package, agreed ETB price, payment state and direct phone/Telegram/WhatsApp/web/location action.
- [x] Accept and normalize a designer-supplied horizontal or vertical package banner, preserving aspect ratio and rejecting the wrong shape before publication.
- [x] Enforce paid status, ready logo, ready artwork, Title/Gold exclusivity and two-position Silver capacity before activation.
- [x] Create games as drafts, open the selected game's sponsor setup, and atomically activate every complete booking when the game is published.
- [x] Add bilingual admin desktop/mobile placement previews for every package position, logo readiness and the included shared trail.
- [ ] Expose public placement responses with sponsor or house-promotion items. The game-scoped API, anonymous stable rotation, frequency-cap reads, signed impression IDs and fallback inventory are implemented; PostgreSQL integration remains.
- [ ] Record viewable impressions and outbound clicks without trusting browser counts. Signed viewer-bound event ingestion, database idempotency, frontend triggers and Redis-backed address/viewer throttling are implemented; PostgreSQL verification remains.
- [x] Build the protected sponsor reach/click aggregate API. The dedicated Reports page was removed from the first-release admin workspace.
- [ ] Verify sponsor reporting queries and filtering against production-shaped PostgreSQL data.

Acceptance criteria:

- The designer supplies one horizontal banner for Title/Gold or one vertical banner for Silver; responsive layouts reuse it without cropping.
- Pending or failed logos cannot be served.
- A sponsor cannot occupy the same multi-item board twice.
- House promotions do not create sponsor analytics events.

## Phase 4 — public and admin interfaces

Objective: replace the foundation screen with production user journeys.

- [x] Create the mobile match card, score picker, rules and submission states.
- [x] Integrate hero, vertical rail, horizontal strip, native card, prize and footer sponsor templates.
- [x] Complete the Contact Us page with configured phone, Telegram and email actions.
- [x] Build the protected admin navigation and dashboard with cookie-session login, bilingual UI and preview mode.
- [x] Build protected game-management screens, including provider health, PL/CL fixture cards, kickoff countdowns and automation state.
- [x] Build protected sponsor profiles, logo upload, package assignment, activation and placement-preview screens.
- [x] Build the protected result and winner workflow directly inside Games; the separate Winners page was removed.
- [x] Build Telegram settings, private test delivery, banner monitoring, notification monitoring and failed-job retry screens.
- [x] Keep sponsor reporting backend-ready without exposing a separate Reports page in the first release.
- [x] Add loading, empty, offline and retry states.
- [x] Perform initial 390-pixel responsive and accessibility-tree QA in Amharic and English.

## Phase 5 — results, winners, banners and Telegram

Objective: move a finished game safely from verified score to contacted winner and public artwork.

- [x] Make the first-release Games workflow fully manual: team names, crest uploads, competition and a 24-hour kickoff field. Keep the provider adapter isolated for possible future use.
- [x] Add leased background processing that updates kickoff changes, closes predictions at kickoff, polls live/final state and retries transient failures.
- [x] Let the admin enter the official final score from the game card; verify and score it transactionally before selecting the earliest exact prediction.
- [x] Build atomic result verification/correction and idempotent rescoring with audited revisions.
- [x] Rebuild weekly/monthly admin leaderboards in the result transaction.
- [x] Select the earliest exact-score prediction using immutable `submitted_at` plus prediction ID as the deterministic tie-breaker, and freeze the evidence in the eligibility snapshot.
- [x] Add winner contact/disqualification/announcement workflow; fulfilment remains outside the system.
- [x] Implement PNG rendering with pinned Noto Sans Ethiopic assets.
- [x] Render the 1080×1350 winner artwork only after a winner is selected and the admin requests it.
- [x] Snapshot every active kickoff-day sponsor and render the ordered Title → Gold → Silver logo band on the winner artwork.
- [x] Require staff approval of dynamic Amharic names before final rendering.
- [x] Display the private phone in the protected workspace and deliver the ready PNG only after the admin presses Share to Telegram.
- [x] Add per-staff Telegram configuration/test delivery and admin job monitoring/retry APIs.
- [x] Ensure no phone or internal identifier is rendered into public artwork.
- [x] Pass a repeatable PostgreSQL integration test from verified result through scoring, ranking, winner selection, banner readiness, Telegram delivery, contact and announcement.

## Phase 6 — reliability and launch

- [ ] Add Redis-backed queues, retries and job monitoring. Redis-backed request rate limiting is complete.
- [ ] Add backups, structured logs, health/readiness checks and error reporting.
- [x] Add mobile-first bilingual draft privacy notice, competition rules, linked form consent and prize-selection explanations.
- [ ] Finalize controller identity, retention schedule, eligibility, licensing and prize-claim terms after Ethiopian legal review; then release non-draft document versions.
- [ ] Review promotion/prize rules against applicable Ethiopian law.
- [ ] Add analytics consent and Facebook/radio campaign attribution links.
- [ ] Run security, load, mobile-device and recovery testing.
- [ ] Configure production PostgreSQL, object storage/CDN, domain and TLS.
- [ ] Complete an admin rehearsal from game creation through winner call.
- [ ] Launch with manual Facebook posting and monitor the first campaigns.

## Active implementation order

1. Add the production football-data.org credential and run a live PL/CL sync-and-result rehearsal. **Active external gate**
2. Review and approve the refreshed Amharic winner-announcement banner preview.
3. Bind the implemented media workers to production object storage/CDN and malware scanning. **Active external gate**
4. Complete PostgreSQL verification for sponsor profiles, campaigns, placement delivery, event ingestion and reporting.
5. Add backups, structured operational logging, readiness checks and recovery testing.
6. Obtain legal/policy decisions, replace draft document versions and configure the final retention workflow. **Active product gate**

## Quality gates

Run before marking a slice complete:

```text
npm run test
npm run typecheck
npm run build
```

Database slices additionally require migration and integration tests against PostgreSQL. Visual slices require mobile-width browser review in both Amharic and English. The result-to-winner, Telegram operations and sponsor-performance screens passed 390-pixel Amharic workflow checks and English-copy checks on 2026-10-17.

## Verification status

PostgreSQL 18 is available locally even though Docker and Redis are not. On 2026-10-17, migrations `001`–`013` applied cleanly to a new isolated database. Two serial PostgreSQL integration workflows pass: the core staff-login/fixture/game/public-prediction path (including concurrent one-phone enforcement and consent persistence), and the complete result-to-winner/banner/Telegram path. Provider parsing and the automated final-score-to-winner state machine have dedicated tests. Production still needs its own migration rehearsal, backup/restore test, object-storage/CDN binding, malware scanner, live Redis deployment/recovery rehearsal and a licensed fixture-provider credential.

The API now has an atomic Redis fixed-window limiter for staff login, prediction submission and sponsor-event ingestion. Sensitive limit subjects are HMAC-pseudonymized, production refuses to start without Redis and a dedicated key secret, and a configured Redis outage fails protected operations closed. A live Redis deployment/recovery rehearsal remains part of the production infrastructure gate.

The administrator login and stdin-only account bootstrap were verified end-to-end against the local PostgreSQL database. Passwords remain out of source and environment files, account rotation revokes existing sessions, and bootstrap activity is audited without secrets. On 2026-10-19 the full 177-test backend suite, client tests, typecheck and production build passed after the sponsor-booking workflow was added.
