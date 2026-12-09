# Admin, Telegram and promotional banners

## Intended workflow

```text
Admin selects a fixture and saves a draft
        ↓
Admin reviews the match, Amharic copy and match-day sponsors
        ↓
Publish game → public score challenge and countdown begin

Verified result + successful prediction
        ↓
Admin selects the winner
        ↓
System generates a winner-announcement banner
        ↓
Telegram sends the admin:
  • the public PNG
  • winner name and private phone number
  • match/result/prediction details
        ↓
Admin calls winner and posts the PNG to Facebook manually
```

Facebook is intentionally manual in the first release. This avoids Meta page-token setup and keeps the admin in control of wording and timing. Direct publishing can be added later without changing the banner generator.

## Language and copy-safety rules

The public website supports Amharic and English, with Amharic as the initial default and an explicit language switcher. Facebook promotional artwork is stricter: template `v3-am` renders in `am-ET` using the bundled `Noto Sans Ethiopic` font, the all sport logo and approved copy version `am-ET-v1`.

- Fixed headings, labels and calls to action come only from versioned constants; the admin cannot accidentally retype or alter them per banner.
- The winner name is reproduced exactly as stored. It is never translated, transliterated, normalized or converted to Amharic.
- Game title, competition, team names, date labels, prize title and optional sponsor display name use separate reviewed Amharic fields.
- The generator rejects Latin letters in those Amharic-only fields. It will not silently fall back to English or machine-transliterate a proper name.
- An admin reviews the dynamic Amharic names in the preview and records approval before the final Facebook PNG is released to Telegram.
- Phone numbers and internal identifiers remain private and never enter public artwork.

Approved fixed winner-announcement copy:

| Purpose | Amharic copy |
| --- | --- |
| Heading | `የውድድሩ አሸናፊ` |
| Congratulations | `እንኳን ደስ አለዎት!` |
| Final score | `የጨዋታው ውጤት` |
| Winning prediction | `የአሸናፊው ግምት` |
| Prize | `ሽልማት` |
| Follow-up | `ለቀጣዩ የውጤት ግምት ውድድር ይከተሉን` |
| Sponsor band | `የዕለቱ ስፖንሰሮች` |

## Facebook winner announcement

Default canvas: 1080×1350 portrait.

Required public content:

- Approved Amharic winner heading and congratulations line.
- Winner display name.
- Match and final score.
- Winning predicted score.
- Prize title.
- The same match-day sponsor logo rule at the bottom, ordered Title → Gold → Silver.
- Follow/play-again call to action.

The public artwork must never contain a phone number, Telegram chat ID, internal winner ID, or eligibility notes. The phone number is sent only in the private Telegram message and remains encrypted in PostgreSQL at rest.

## Telegram connection

Create the bot through `@BotFather`, then enter its username and complete token in the protected administrator Telegram workspace. The backend validates the token with Telegram's `getMe` method and confirms that it belongs to the entered username before saving. The token is encrypted at rest with a purpose-derived server key and is never returned to the browser; only its configured status and verified bot username are returned.

The administrator opens the configured bot and sends `/start`, then enters their personal Telegram username in the protected Telegram workspace. The backend validates the BotFather token with `getMe`, finds the matching private `/start` update, and stores the confirmed numeric `telegram_chat_id` automatically. Administrators never need to find or copy a numeric Chat ID themselves. Each staff recipient also has a confirmed `telegram_username` and `telegram_enabled` flag.

The first release uses outbound notifications only—Telegram cannot publish games, select winners, or change results. A bot cannot initiate a private conversation, so the `/start` step is required before connection.

Notification events:

| Event | Telegram content |
| --- | --- |
| Winner selected | Winner name, decrypted phone, result and predicted score. |
| Winner banner ready | Downloadable/public PNG and suggested Facebook caption. |
| Generation/delivery failure | Admin link, safe error summary and retry status. |

Winner details, the ready-banner message and the suggested Facebook caption use reviewed Amharic labels. The winner name and phone remain unchanged. All sends pass through `admin_notifications`. A worker retries failures with backoff, preventing a Telegram outage from breaking publication or winner selection.

## Generation boundary

After winner selection, the backend stores a versioned `BannerRenderSpec`; a rendering worker loads every snapshotted ready sponsor logo, converts the winner artwork to PNG and uploads it to object storage/CDN. The spec records `locale`, `copyVersion`, `templateVersion`, `fontFamily` and the ordered sponsor identities, keeping language, branding, typography and privacy checks deterministic while allowing the visual template to evolve. The builder lives in `apps/api/src/modules/banners/banner-spec.ts`.

