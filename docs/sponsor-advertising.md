# Sponsor advertising system

## Admin experience

The first release uses finished banner artwork supplied by the graphics designer. The system validates, fits and delivers that artwork; it does not redesign it. A sponsor profile is reusable across games and contains:

- sponsor name and a short description;
- sponsor contact details and an optional website;
- optional brand color and private contact details;
- one PNG, JPEG or WebP logo up to 5 MiB;
- one PNG, JPEG or WebP logo up to 5 MiB.

For each game, the admin creates a commercial booking with the sponsor, package, agreed ETB price, payment state and preferred click action (phone, Telegram, WhatsApp, website or map). After saving the booking, the admin uploads one finished package-shaped banner: a horizontal 1200×400 image for Title/Gold or a vertical 400×1200 image for Silver. The server verifies the raster, orientation, minimum size and aspect ratio, strips metadata and stores a bounded WebP without cropping.

A booking becomes ready only when payment is marked paid, the reusable logo is processed, and the package banner is valid. Saving a game opens this workflow with that draft preselected. Publishing the game activates complete bookings atomically; incomplete bookings stay hidden.

## Package presets

| Level | Rank | Default priority | Rotation weight | Automatic positions |
| --- | ---: | ---: | ---: | --- |
| Title Sponsor | 3 | 100 | 1 | Exclusive main match partner |
| Gold Sponsor | 2 | 60 | 2 | Upper and lower full-width sponsor boards |
| Silver Partner | 1 | 30 | 1 | Vertical partner rail beside the prediction form |

Title is exclusive per prediction game for overlapping campaign dates. Every active Title, Gold and Silver sponsor is also included in the continuous moving trail and at the bottom of the winner-announcement banner, in that order. These shared recognition areas are not separate packages.

## Preset positions

| Position key | Page location | Allowed levels | Capacity | System template |
| --- | --- | --- | ---: | --- |
| `home_hero` | Main partner board and score-challenge card | Title | 1 | `hero-brand-panel` |
| `match_native_card` | Full-width board above How it works | Gold | 1 | `native-sponsor-card` |
| `prize_sponsor` | Full-width board below How it works | Gold | 1 | `inline-prize-brand` |
| `partner_rail` | Thin vertical board beside the prediction form | Silver | 2 | `compact-vertical-logo` |
| `partner_strip` | Continuous shared trail below the match card | Title, Gold, Silver | Unlimited | `compact-horizontal-logo` |
| `winner_announcement_brand` | Bottom of generated Facebook winner artwork | Title, Gold, Silver | Unlimited | `generated-banner-logo-band` |

The position definition, not the admin, controls capacity, spacing, disclosure and responsive fit. The supplied creative uses `object-fit: contain`, so the website never stretches or crops it. The shared trail and generated logo bands use processed sponsor logos, return every unique active sponsor, add no `Advertise here` filler and sort Title → Gold → Silver. Generated artwork evaluates campaign dates at the selected match kickoff, so the winner banner still credits the correct match day.

## Automatic workflow

```text
admin saves a game draft
                         ↓
register/reuse sponsor and upload its reusable logo
                         ↓
book Title/Gold/Silver, price, payment and click action
                         ↓
upload designer-supplied horizontal or vertical artwork
                         ↓
server checks capacity, payment, logo and artwork readiness
                         ↓
publish game; complete bookings activate together
                         ↓
viewable impressions and outbound clicks are recorded
```

Inventory allows one Title booking, one Gold booking and two Silver bookings per game. A transaction reserves these positions and returns a stable conflict if the chosen package is full. When a logo is replaced, the existing ready logo continues serving until the replacement succeeds; activation never exposes a broken image.

## Admin API contract

Authenticated moderators may list sponsor profiles and campaigns. Only administrators may mutate them:

```text
GET  /api/v1/admin/sponsors
POST /api/v1/admin/sponsors
GET  /api/v1/admin/sponsors/:sponsorId/logo
POST /api/v1/admin/sponsors/:sponsorId/logo-upload
POST /api/v1/admin/sponsors/:sponsorId/logos
GET  /api/v1/admin/sponsor-campaigns
POST /api/v1/admin/sponsor-campaigns
GET  /api/v1/admin/sponsor-campaigns/:campaignId/preview
POST /api/v1/admin/sponsor-campaigns/:campaignId/creative-upload
POST /api/v1/admin/sponsor-campaigns/:campaignId/mark-paid
POST /api/v1/admin/sponsor-campaigns/:campaignId/activate
GET  /api/v1/admin/sponsor-reports
```

The logo-upload endpoint accepts PNG, JPEG or WebP bytes up to 5 MiB and queues reusable-logo processing. The creative-upload endpoint accepts finished artwork up to 8 MiB, validates its package-specific shape and synchronously normalizes it to WebP. Local development uses bounded filesystem storage; production replaces that adapter with object storage and malware scanning. Campaign name, dates, priority, rotation weight, capacity and positions remain system-owned package defaults.

The worker does not trust registered metadata alone. It rechecks the actual object size and raster signature, rejects mismatched formats and animation, limits decoded pixels, applies orientation, strips EXIF/other uploaded metadata, preserves transparency and outputs an aspect-ratio-preserving WebP no larger than 1024×1024. Concurrent workers claim safely, and work abandoned for more than 15 minutes can be reclaimed. A failed replacement never removes an older ready master. Object-storage access and malware scanning are injected provider interfaces and must be bound before deployment.

The preview endpoint returns all automatically assigned templates and their renderability without activating the campaign. The report endpoint defaults to 30 days, supports explicit ISO date windows and optional sponsor, campaign or prediction-game filters, and returns impressions, clicks, unique viewers and click-through rate as totals and campaign/placement breakdowns. It never returns raw anonymous viewer identifiers.

The aggregate reporting API remains available for a future interface, but the first-release admin workspace does not include a dedicated Reports page. Reporting responses contain only server-counted aggregates and exclude participant names, phone numbers and visitor-level activity.

## Public API response

Each selected item supplies display data rather than raw layout decisions:

```json
{
  "placement": "partner_rail",
  "items": [
    {
      "campaignId": "…",
      "level": "silver",
      "sponsorName": "Example Trading",
      "sponsorDescription": "Local logistics partner",
      "logoUrl": "https://cdn.example/logo-master.webp",
      "creativeUrl": "https://cdn.example/silver-campaign.webp",
      "altText": "Example Trading logo",
      "destinationUrl": "https://example.com",
      "template": "compact-vertical-logo",
      "impressionId": "…"
    }
  ]
}
```

The server signs or otherwise binds impression identifiers to the selected campaign and position. The client renders only the supplied template key, displays `Sponsored`, and never decides which package or sponsor deserves a position.

Requests are personalized by an opaque first-party `HttpOnly` viewer cookie and therefore return `Cache-Control: private, no-store`. A direct-sponsor item includes a signed, expiring `impressionId`; a house promotion does not. After a direct sponsor becomes viewable, or immediately before its outbound link opens, the client submits:

```json
{
  "eventKind": "impression",
  "impressionId": "signed-token-from-the-placement-response"
}
```

to `POST /api/v1/sponsor-events`. The API verifies the signature and viewer binding and accepts retries idempotently. It derives campaign, logo, game, placement and slot context from the token rather than the request body.

## Failure and fallback rules

- A pending or failed logo is never eligible for public selection.
- Every unfilled paid public-page position displays a system `Advertise here` promotion linking to `/contact?interest=sponsorship&placement={key}&slot={number}`. The shared sponsor trail is omitted when empty and never shows sales filler.
- Generated winner artwork omits the sponsor band when that match day has no assigned sponsor because an image cannot provide the required clickable contact action.
- House promotions contain no campaign or impression identifier and are excluded from sponsor reporting.
- A broken destination URL disables the click action but does not hide required sponsor recognition.
- The same sponsor cannot appear twice inside one multi-item position.
- If more eligible sponsors exist than a position can hold, stable daily weighted ordering rotates visibility without causing every refresh to reshuffle.
- Direct sponsors and any future Google ad inventory use different position keys and reporting, so one can never be disguised as the other.
