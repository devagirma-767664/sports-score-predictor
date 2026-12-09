# all sport Score Predictor architecture

## Product boundary

all sport Score Predictor is a free-to-play football score-prediction product with two surfaces: a protected admin workspace and a public participant page. An admin chooses a fixture, turns it into a prediction game, assigns sponsors, and publishes it. Only then can users submit a predicted home and away score before the server-controlled deadline. Sponsors fund prizes and receive clearly labelled, measurable placements.

The public experience is bilingual Amharic/English and defaults to Amharic for the launch audience. The chosen language is remembered in the browser. Generated Facebook promotions use Amharic-only reviewed copy regardless of the current website language; the winner name is the only banner text intentionally preserved exactly as entered.

The first release deliberately excludes paid entry, cash wagering, odds, and user-to-user money movement. Promotions and prizes must be reviewed against applicable local law before public launch.

## System diagram

```text
Radio / Facebook / QR links
            |
            v
      React public page (Vite)
            |
            v
       Express REST API  <----- Protected admin workspace
        |       |    |
        |       |    +---- Object storage/CDN (processed logos and supplied sponsor artwork)
        |       +--------- Redis (cache, rate limiting, queues)
        v
   PostgreSQL database
            ^
            |
Background worker ----- football-data provider
```

Only the API and the worker may access PostgreSQL or the fixture provider. The browser never determines whether a prediction is eligible, locked, or worth points.

## Repository layout

```text
apps/
  api/                 Express API
  client/              React application
packages/
  shared/              Domain types and constants
docs/                  Product and architecture decisions
```

The API will grow by feature module, not by a global `controllers` folder:

```text
apps/api/src/modules/
  auth/                staff-only authentication and roles
  participants/        guest phone normalization, protection and deduplication
  matches/             competitions, teams, fixtures and official results
  games/               admin-controlled publishing and prediction windows
  predictions/         submission, locking and score calculation
  results/             result verification, scoring and period rankings
  sponsors/            sponsor profiles, logos, level presets, placements and reporting
  banners/             deterministic website and winner-banner generation
  notifications/       reliable Telegram delivery to connected staff
  prizes/              prize campaigns, eligibility and winner fulfilment
  operations/          protected banner/outbox monitoring and retries
```

The React client mirrors this with `features/`, a small `components/ui/` layer, `components/sponsors/`, `routes/`, and `lib/` for API and analytics clients.

## Core data model

| Entity | Important fields | Notes |
| --- | --- | --- |
| `staff_users` | id, email, password hash, role, status | Accounts exist only for moderators and administrators. |
| `staff_sessions` | hashed access/refresh tokens, expiries, revoked_at | Opaque HttpOnly-cookie sessions; raw tokens are never stored in PostgreSQL. |
| `participant_contacts` | phone hash, encrypted phone, last four digits | Internal contact record with no password, login, or public profile. |
| `competitions` | provider_id, name, name_am, country, active | The subset of leagues we deliberately support, including reviewed Amharic display text. |
| `teams` | provider_id, name, name_am, crest_url | Provider IDs prevent duplicates; Amharic names are reviewed, never guessed by the renderer. |
| `matches` | provider_id, teams, kickoff_at, status, official score | A fixture can exist without being visible to the public. |
| `prediction_games` | match_id, title/title_am, status, deadline, Amharic review metadata | The admin-controlled publication record. Final banner delivery requires reviewed Amharic dynamic copy. |
| `predictions` | participant_id, prediction_game_id, name, scores, rules/privacy versions, consented_at, points | Unique on `(participant_id, prediction_game_id)`; duplicate phones are rejected, entries are immutable and accepted legal-document versions are auditable. |
| `leaderboard_periods` | type, starts_at, ends_at, status | Weekly and monthly views are calculated from prediction points. |
| `sponsors` | name, description, website, brand color, contact data, status | Brand information is entered once and reused in system templates. |
| `sponsor_logos` | sponsor_id, source/processed URL, dimensions, processing status | One uploaded logo is normalized into a transparent, bounded master asset. |
| `sponsor_campaigns` | sponsor_id, game, level, price/payment, click action, dates, status | A commercial booking. The level determines positions, capacity, priority and rotation. |
| `sponsor_campaign_creatives` | campaign_id, public URL, format, dimensions | The graphics designer's finished, package-shaped banner after safe WebP normalization. |
| `sponsor_events` | campaign_id, placement, event type, occurred_at | Impression/click events are aggregated for reports. |
| `prizes` | campaign, sponsor_id, rules, value description, status | Sponsor-funded rewards, not user stake money. |
| `generated_banners` | type, locale, copy/template version, game, winner, dimensions, payload, storage URL, status | Stores reproducible Amharic game and winner promotional assets. |
| `admin_notifications` | staff recipient, Telegram payload, attempts, status | Outbox ensuring notifications survive transient Telegram errors. |
| `audit_logs` | actor, action, entity, before/after, occurred_at | Required for result and prize dispute resolution. |

## Sponsor placement system

Sponsor space is managed product inventory tied to a prediction game. The admin first creates the game as a draft, then registers or reuses a sponsor profile, chooses a package, records the agreed price/payment state and selects the sponsor's preferred click action. The graphics designer supplies the finished advertising banner. The server validates its shape, strips metadata, converts it to bounded WebP and fits it into the package positions without cropping. The reusable processed logo remains the asset used by the shared moving trail and generated winner announcement.

Preset packages:

| Level | Automatic positions | Commercial rule |
| --- | --- | --- |
| Title Sponsor | Main partner board inside the match hero; first recognition in the winner banner | One reservation per prediction game; horizontal artwork. |
| Gold Sponsor | Both full-width boards; winner-banner recognition | One reservation per prediction game; horizontal artwork. |
| Silver Partner | One vertical rail position; winner-banner recognition | Two reservations per prediction game; vertical artwork. |

All ready sponsors also appear in the continuously moving Title → Gold → Silver logo trail, which is included rather than sold separately. Unsold paid positions render `Advertise here` and link to the sponsorship contact page. The public component adds only a clear sponsorship disclosure around supplied artwork and preserves its aspect ratio across mobile and desktop.

Every rendered placement reserves space to prevent layout shift, emits a viewability-safe impression event, and records clicks through the API before opening the sponsor URL. The API filters by game, dates, processed-logo readiness, level eligibility and frequency cap; it then applies level, priority and stable weighted rotation. Placement capacity is server-defined, so the admin never creates or arranges individual slots. The complete contract is in [sponsor-advertising.md](sponsor-advertising.md).

Public selection uses an opaque first-party `HttpOnly` viewer cookie. The API hashes this value before persistence or rotation, returns personalized placement responses with `private, no-store`, and signs each sponsor item’s campaign, logo, game, placement, position, viewer and expiry context. Impression/click ingestion verifies that signature and viewer binding, then deduplicates each event kind in PostgreSQL. House promotions never receive a signed sponsor event identifier.

Logo processing is a separate worker concern. Workers claim pending rows with `FOR UPDATE SKIP LOCKED`, reclaim jobs stuck in `processing` for more than 15 minutes, and verify the stored object’s byte count and PNG/JPEG/WebP signature. Sharp decodes with a pixel limit, rejects animation, applies orientation, strips uploaded metadata, preserves transparency and writes an aspect-ratio-preserving WebP master bounded to 1024×1024. The output key is deterministic, so a retry safely overwrites an orphaned upload. The storage adapter and malware scanner remain deployment-specific boundaries.

Google ads are intentionally not part of the first release. If added later, they occupy separate named slots; they never replace or disguise a direct sponsor placement.

## Prediction and score lifecycle

1. An admin enters both teams, uploads their crests, chooses the competition and supplies kickoff date/time in 24-hour format.
2. Saving creates the fixture and a draft prediction game, with the deadline fixed to kickoff, then opens sponsor preparation for that game.
3. The admin makes complete bookings ready. Publishing the game atomically activates complete bookings; incomplete bookings remain hidden.
4. The public API exposes only published prediction games; draft fixtures and games never appear.
5. On submission, the API normalizes and hashes the guest's phone, atomically checks the game status/deadline, and saves one immutable prediction per phone/game.
6. A worker locks expired games. The deadline is also enforced in the database transaction, so a delayed worker cannot allow late entries.
7. An admin enters the official result manually.
8. An administrator verifies or corrects the result. One transaction finalizes the match/game, scores or rescores predictions, rebuilds the affected Addis Ababa weekly/monthly periods, and writes the audit revision.
9. Exact-score candidates are ordered by immutable submission time, with prediction ID as the deterministic tie-breaker; the evidence and every action are auditable.

Publishing a game does not generate or send match-promotion artwork; that is handled outside the system. Selecting a winner queues the public winner-announcement banner, while Telegram delivery waits for the administrator's explicit Share to Telegram action. Phone numbers never appear in generated public artwork.

## API shape (first release)

```text
GET    /api/v1/health
GET    /api/v1/games
GET    /api/v1/games/:gameId
POST   /api/v1/games/:gameId/predictions  (guest; UUID Idempotency-Key header required)
GET    /api/v1/games/:gameId/sponsor-slots/:slotKey
POST   /api/v1/sponsor-events

POST   /api/v1/auth/login
POST   /api/v1/auth/refresh
POST   /api/v1/auth/logout
GET    /api/v1/auth/me
GET    /api/v1/admin/fixtures           (moderator or admin; searchable inventory)
POST   /api/v1/admin/fixtures           (admin; audited manual creation)
POST   /api/v1/admin/fixtures/team-logo-upload (admin; PNG/JPEG/WebP)
GET    /api/v1/admin/games              (moderator or admin; complete inventory)
GET    /api/v1/admin/games/:gameId      (moderator or admin)
POST   /api/v1/admin/games              (admin; create draft)
PATCH  /api/v1/admin/games/:gameId      (admin; edit draft)
POST   /api/v1/admin/games/:gameId/publish  (admin; reviewed Amharic required)
POST   /api/v1/admin/games/:gameId/lock     (admin)
POST   /api/v1/admin/games/:gameId/cancel   (admin; reason required)
GET    /api/v1/admin/sponsors                  (moderator or admin)
POST   /api/v1/admin/sponsors                  (admin)
POST   /api/v1/admin/sponsors/:sponsorId/logos (admin; register stored source for processing)
POST   /api/v1/admin/sponsors/:sponsorId/logo-upload (admin; direct raster upload)
GET    /api/v1/admin/sponsor-campaigns         (moderator or admin)
POST   /api/v1/admin/sponsor-campaigns         (admin; game + level + dates)
GET    /api/v1/admin/sponsor-campaigns/:campaignId/preview (moderator or admin)
POST   /api/v1/admin/sponsor-campaigns/:campaignId/creative-upload (admin; normalized supplied artwork)
POST   /api/v1/admin/sponsor-campaigns/:campaignId/mark-paid (admin)
POST   /api/v1/admin/sponsor-campaigns/:campaignId/activate (admin)
GET    /api/v1/admin/sponsor-reports           (moderator or admin; aggregate only)
POST   /api/v1/admin/games/:gameId/result/verify   (admin)
POST   /api/v1/admin/games/:gameId/result/correct  (admin; reason required)
GET    /api/v1/admin/games/:gameId/result          (admin; saved verified summary or null)
GET    /api/v1/admin/leaderboards                  (staff; weekly/monthly)
GET    /api/v1/admin/prizes                        (admin)
POST   /api/v1/admin/prizes                        (admin; exact-score rule)
POST   /api/v1/admin/prizes/:prizeId/activate      (admin)
POST   /api/v1/admin/prizes/:prizeId/select-winner (admin; Amharic review confirmation)
GET    /api/v1/admin/prize-winners/:winnerId       (admin; private phone)
POST   /api/v1/admin/prize-winners/:winnerId/contacted
POST   /api/v1/admin/prize-winners/:winnerId/disqualify
POST   /api/v1/admin/prize-winners/:winnerId/announce
POST   /api/v1/admin/prize-winners/:winnerId/share-telegram
GET    /api/v1/admin/telegram-settings
PUT    /api/v1/admin/telegram-settings
POST   /api/v1/admin/telegram-settings/test
GET    /api/v1/admin/operations/banners
POST   /api/v1/admin/operations/banners/:id/retry
GET    /api/v1/admin/operations/notifications
POST   /api/v1/admin/operations/notifications/:id/retry
```

## Security and operational rules

- Server time is authoritative for deadlines; never trust the browser clock.
- Staff access and rotating refresh tokens use `HttpOnly`, `SameSite=Strict` cookies. PostgreSQL stores only SHA-256 token hashes, and suspended staff cannot create or refresh a session.
- Validate every request with schemas and use parameterized SQL only.
- Rate-limit sign-in, prediction, click-tracking, and admin endpoints via Redis.
- Normalize phone numbers before deduplication. Store a keyed hash for uniqueness and an encrypted value only for winner contact.
- Guest prediction responses contain no phone or internal participant identifier. Submitted name, scores and game identity are immutable; later scoring updates only points and scoring time.
- Each prediction request claims a participant-scoped idempotency key with a request fingerprint, so network retries replay the original receipt while changed payloads are rejected.
- Verify the winning phone during prize fulfilment; participation itself requires no account or login.
- Keep sponsor-uploaded files out of the API filesystem in production; validate, scan and normalize them in object storage, then serve processed versions through a CDN.
- Keep `SPONSOR_EVENT_SECRET` separate from staff-session and participant-phone secrets; rotating it invalidates outstanding sponsor event tokens.
- Track admin edits, result changes, prize selection, and manual score adjustments in audit logs.
- Store timestamps in UTC; format them in the user interface for the viewer's locale.
- Add consent, privacy, competition rules, and prize eligibility pages before launch.
- Allow Telegram delivery only to chat IDs explicitly connected to active staff accounts. Never place bot tokens or winner phone numbers in public banner payloads.
- Bundle and pin an Ethiopic-capable font in the renderer. Do not depend on whatever font happens to exist on the worker host.
- Reject untranslated text in Amharic-only banner fields and require a human preview of dynamic proper names before Telegram delivery.

## Delivery order

1. Local runtime, shared domain contracts, health endpoint, and design tokens. **(Current)**
2. Admin game publishing, public game list/detail, prediction form, and deadline enforcement.
3. Sponsor profile/logo processing, level-based campaign CRUD, `SponsorSlot`, and click/impression reports.
4. Staff authentication, winner verification, participant lookup, and leaderboard calculation.
5. Fixture-provider sync, background workers, result verification, prizes, and fraud controls.
6. Radio/Facebook acquisition links, analytics dashboards, production monitoring, and launch review.

