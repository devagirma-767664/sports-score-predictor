# Legal pages and versioned participant consent

The public client exposes two bilingual documents:

- `/rules` — operational score-challenge, exact-score and winner-selection rules.
- `/privacy` — collected data, use, protection, sharing, sponsor measurement and participant-request information.

Both pages are deliberately marked as pre-launch drafts. They do not claim that the promotion is licensed or legally exempt. The final legal entity, eligibility limits, licence position, prize-claim terms, retention schedule and participant-rights process require approval before public launch.

## Consent contract

The current versions are exported from `packages/shared/src/domain.ts` as `competitionRulesVersion` and `privacyNoticeVersion`. The guest form links directly to both documents and sends the accepted versions with the prediction.

The API:

1. requires both version fields;
2. rejects stale versions with `CONSENT_VERSION_OUTDATED` before protecting or storing the phone;
3. includes the versions in the idempotency fingerprint; and
4. stores `rules_version`, `privacy_version` and the database-generated `consented_at` timestamp on the immutable prediction row.

Migration `012_prediction_consent_versions.sql` backfills historical rows as `legacy-v0`. Historical backfill identifies the record as pre-versioning evidence; it must not be presented as proof that a participant accepted the newer documents.

When counsel approves a revision, publish both language versions together, change the corresponding shared version constant, build the API and client from the same commit, and retain the prior document text for audit.

## Pre-launch legal gates

The Ethiopian Ministry of Justice lists the [Personal Data Protection Proclamation No. 1321/2024](https://justice.gov.et/en/law/personal-data-protection-proclamation/) as in force. Final privacy wording, controller identity, rights handling, retention and security operations must be reviewed against the full proclamation.

The Ministry’s overview of the [legal framework for lottery operations in Ethiopia](https://justice.gov.et/en/article/the-legal-framework-of-lottery-operations-in-ethiopia/) describes a broad lottery definition that includes promotional lotteries and states that lottery activity requires a valid licence. Ethiopian counsel should classify this exact free score-prediction and prize model and confirm any required approval before entries open.

The platform must not remove the draft warning or change the version names from `*-draft-*` until these gates are closed.
