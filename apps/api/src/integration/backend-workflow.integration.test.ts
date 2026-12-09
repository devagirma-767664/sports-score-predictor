import assert from 'node:assert/strict';
import test from 'node:test';
import { getPool } from '../db/pool.js';
import { BannerWorker } from '../modules/banners/banner.worker.js';
import { PostgresBannerWorkerRepository } from '../modules/banners/banner-worker.repository.js';
import type { BannerRendererPort, BannerStoragePort } from '../modules/banners/banner-worker.types.js';
import { PostgresNotificationOutboxRepository } from '../modules/notifications/notification-outbox.repository.js';
import { TelegramNotificationWorker, type TelegramDeliveryPort } from '../modules/notifications/notification-outbox.worker.js';
import { encryptPhoneNumber, hashPhoneNumber } from '../modules/participants/phone-identity.js';
import { PostgresPrizeRepository } from '../modules/prizes/prize.repository.js';
import { PrizeService } from '../modules/prizes/prize.service.js';
import { PostgresGameRecordRepository } from '../modules/records/game-record.repository.js';
import { PostgresResultRepository } from '../modules/results/result.repository.js';
import { ResultService } from '../modules/results/result.service.js';

const runIntegration = process.env.RUN_DATABASE_INTEGRATION === '1';

test('completes the score-to-announcement workflow transactionally in PostgreSQL', {
  skip: !runIntegration,
}, async () => {
  const pool = getPool();
  const phoneKey = Buffer.alloc(32, 8);
  const phoneKeyBase64 = phoneKey.toString('base64');
  try {
    await pool.query(
      'TRUNCATE staff_users, competitions, teams, participant_contacts, sponsors CASCADE',
    );
    const staff = await pool.query<{ id: string }>(
      `INSERT INTO staff_users (
         email, display_name, password_hash, role, telegram_chat_id, telegram_enabled
       ) VALUES ('admin@example.com', 'Admin', 'not-used', 'admin', '123456', TRUE)
       RETURNING id`,
    );
    const staffId = staff.rows[0]!.id;
    const competition = await pool.query<{ id: string }>(
      `INSERT INTO competitions (name, name_am) VALUES ('Premier League', 'ፕሪሚየር ሊግ') RETURNING id`,
    );
    const home = await pool.query<{ id: string }>(
      `INSERT INTO teams (name, name_am) VALUES ('Home', 'ቡድን አንድ') RETURNING id`,
    );
    const away = await pool.query<{ id: string }>(
      `INSERT INTO teams (name, name_am) VALUES ('Away', 'ቡድን ሁለት') RETURNING id`,
    );
    const match = await pool.query<{ id: string }>(
      `INSERT INTO matches (
         competition_id, home_team_id, away_team_id, kickoff_at, status
       ) VALUES ($1, $2, $3, '2026-10-16T15:00:00.000Z', 'finished_pending_verification')
       RETURNING id`,
      [competition.rows[0]!.id, home.rows[0]!.id, away.rows[0]!.id],
    );
    const game = await pool.query<{ id: string }>(
      `INSERT INTO prediction_games (
         match_id, title, title_am, status, opens_at, prediction_deadline_at, created_by,
         published_by, published_at, amharic_copy_reviewed_by, amharic_copy_reviewed_at, winner_limit
       ) VALUES (
         $1, 'Matchday', 'የጨዋታ ቀን', 'locked', '2026-10-15T10:00:00.000Z',
         '2026-10-16T14:55:00.000Z', $2, $2, '2026-10-15T10:00:00.000Z',
         $2, '2026-10-15T10:00:00.000Z', 2
       ) RETURNING id`,
      [match.rows[0]!.id, staffId],
    );
    const gameId = game.rows[0]!.id;

    const sponsorIds: string[] = [];
    for (const sponsor of [
      { name: 'Title Brand', level: 'title', priority: 100, target: 'game' },
      { name: 'Gold Brand', level: 'gold', priority: 60, target: 'competition' },
      { name: 'Silver Brand', level: 'silver', priority: 30, target: 'game' },
    ] as const) {
      const sponsorRow = await pool.query<{ id: string }>(
        `INSERT INTO sponsors (name, short_description)
         VALUES ($1, 'Integration sponsor') RETURNING id`,
        [sponsor.name],
      );
      const sponsorId = sponsorRow.rows[0]!.id;
      sponsorIds.push(sponsorId);
      await pool.query(
        `INSERT INTO sponsor_logos (
           sponsor_id, original_url, processed_url, mime_type, processing_status, source_size_bytes
         ) VALUES ($1, $2, $2, 'image/webp', 'ready', 100)`,
        [sponsorId, `https://assets.example.com/logos/${sponsorId}.webp`],
      );
      const campaign = await pool.query<{ id: string }>(
        `INSERT INTO sponsor_campaigns (
           sponsor_id, name, level, status, priority, starts_at, ends_at
         ) VALUES ($1, $2, $3, 'active', $4, '2026-10-15T00:00:00.000Z', '2026-10-17T00:00:00.000Z')
         RETURNING id`,
        [sponsorId, `${sponsor.name} matchday`, sponsor.level, sponsor.priority],
      );
      await pool.query(
        `INSERT INTO sponsor_campaign_targets (campaign_id, prediction_game_id, competition_id)
         VALUES ($1, $2, $3)`,
        [
          campaign.rows[0]!.id,
          sponsor.target === 'game' ? gameId : null,
          sponsor.target === 'competition' ? competition.rows[0]!.id : null,
        ],
      );
    }

    const predictions = [
      { name: 'Exact Winner', phone: '+251911111111', home: 2, away: 1, submittedAt: '2026-10-15T10:00:01.000Z' },
      { name: 'Exact Later', phone: '+251944444444', home: 2, away: 1, submittedAt: '2026-10-15T10:00:02.000Z' },
      { name: 'Outcome Winner', phone: '+251922222222', home: 3, away: 0, submittedAt: '2026-10-15T10:00:03.000Z' },
      { name: 'Wrong Guess', phone: '+251933333333', home: 0, away: 1, submittedAt: '2026-10-15T10:00:04.000Z' },
    ];
    for (const prediction of predictions) {
      const encrypted = encryptPhoneNumber(prediction.phone, phoneKey);
      const contact = await pool.query<{ id: string }>(
        `INSERT INTO participant_contacts (
           phone_hash, phone_ciphertext, phone_iv, phone_auth_tag, phone_last4
         ) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [
          hashPhoneNumber(prediction.phone, 'integration-phone-hash-secret-32-chars'),
          encrypted.ciphertext,
          encrypted.iv,
          encrypted.authTag,
          prediction.phone.slice(-4),
        ],
      );
      await pool.query(
        `INSERT INTO predictions (
           participant_id, prediction_game_id, participant_name, home_score, away_score,
           rules_version, privacy_version, consented_at, submitted_at
         ) VALUES ($1, $2, $3, $4, $5, 'integration-rules-v1', 'integration-privacy-v1', NOW(), $6)`,
        [contact.rows[0]!.id, gameId, prediction.name, prediction.home, prediction.away, prediction.submittedAt],
      );
    }

    const resultService = new ResultService(
      new PostgresResultRepository(),
      () => new Date('2026-10-16T17:00:00.000Z'),
    );
    const result = await resultService.verifyResult(gameId, { homeScore: 2, awayScore: 1 }, staffId);
    assert.equal(result.scoredPredictions, 4);
    assert.equal(result.exactPredictions, 2);
    assert.deepEqual(
      (await pool.query<{ points: number }>('SELECT points FROM predictions ORDER BY participant_name')).rows.map((row) => row.points),
      [3, 3, 1, 0],
    );

    const prizeService = new PrizeService(new PostgresPrizeRepository(), {
      now: () => new Date('2026-10-16T17:05:00.000Z'),
      phoneEncryptionKey: () => phoneKeyBase64,
    });
    const prize = await prizeService.createPrize({
      predictionGameId: gameId,
      sponsorId: sponsorIds[0]!,
      title: 'Coffee hamper',
      titleAm: 'የቡና ስጦታ',
      description: 'Sponsor-funded coffee hamper.',
    }, staffId);
    await prizeService.activatePrize(prize.id, staffId);
    const selection = await prizeService.selectWinner(prize.id, staffId);
    const winner = selection.winners[0]!;
    assert.equal(winner.displayName, 'Exact Winner');
    assert.equal(winner.phoneNumber, '+251911111111');
    assert.equal(selection.winnerLimit, 2);
    assert.deepEqual(selection.winners.map((item) => item.displayName), ['Exact Winner', 'Exact Later']);

    const bannerPayload = await pool.query<{
      render_payload: { payload: { sponsors: Array<{ sponsorId: string; level: string }> } };
    }>(
      `SELECT render_payload FROM generated_banners
       WHERE prize_winner_id = $1 AND banner_type = 'winner_announcement'`,
      [winner.id],
    );
    assert.deepEqual(
      bannerPayload.rows[0]?.render_payload.payload.sponsors.map(({ sponsorId, level }) => ({ sponsorId, level })),
      [
        { sponsorId: sponsorIds[0], level: 'title' },
        { sponsorId: sponsorIds[1], level: 'gold' },
        { sponsorId: sponsorIds[2], level: 'silver' },
      ],
    );

    let renderedSponsorIds: string[] = [];
    const renderer: BannerRendererPort = {
      render: async (_spec, assets = { sponsorLogos: [] }) => {
        renderedSponsorIds = assets.sponsorLogos.map((logo) => logo.sponsorId);
        return Buffer.from('png');
      },
    };
    const storage: BannerStoragePort = {
      readAsset: async () => Buffer.from('logo'),
      writeBanner: async ({ storageKey }) => ({ publicUrl: `https://assets.example.com/${storageKey}` }),
    };
    const bannerResult = await new BannerWorker(
      new PostgresBannerWorkerRepository(), renderer, storage,
    ).runOnce();
    assert.equal(bannerResult.kind, 'ready');
    assert.deepEqual(renderedSponsorIds, sponsorIds);
    await prizeService.shareWinnerToTelegram(winner.id, staffId);

    const sent: Array<{ kind: 'text' | 'photo'; content: string }> = [];
    const delivery: TelegramDeliveryPort = {
      sendText: async (_chat, text) => { sent.push({ kind: 'text', content: text }); },
      sendPhoto: async (_chat, photo) => { sent.push({ kind: 'photo', content: photo.body.toString() }); },
    };
    const outbox = new PostgresNotificationOutboxRepository();
    const notificationWorker = new TelegramNotificationWorker(
      outbox, delivery, () => phoneKeyBase64, storage, () => new Date('2026-10-16T17:06:00.000Z'),
    );
    assert.equal((await notificationWorker.runOnce()).kind, 'sent');
    assert.equal(sent.some((item) => item.kind === 'photo'), true);
    const archivedGame = await pool.query<{ archived_at: Date | null }>(
      'SELECT archived_at FROM prediction_games WHERE id = $1',
      [gameId],
    );
    assert.equal(archivedGame.rows[0]?.archived_at?.toISOString(), '2026-10-16T17:06:00.000Z');
    const records = await new PostgresGameRecordRepository().list(10, 0);
    assert.equal(records.records[0]?.gameId, gameId);
    assert.equal(records.records[0]?.participantCount, 4);
    assert.deepEqual(records.records[0]?.winnerNames, ['Exact Winner']);

    await prizeService.markContacted(winner.id, 'Reached by phone.', staffId);
    const announced = await prizeService.announceWinner(winner.id, staffId);
    assert.equal(announced.status, 'announced');
    const prizeState = await pool.query<{ status: string }>('SELECT status FROM prizes WHERE id = $1', [prize.id]);
    assert.equal(prizeState.rows[0]?.status, 'awarded');

    await assert.rejects(
      () => resultService.correctResult(gameId, { homeScore: 3, awayScore: 1 }, 'Provider corrected the result.', staffId),
      (error: unknown) => error instanceof Error && 'code' in error && error.code === 'WINNER_ALREADY_SELECTED',
    );
  } finally {
    await pool.end();
  }
});
