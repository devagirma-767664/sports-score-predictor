import assert from 'node:assert/strict';
import test from 'node:test';
import {
  competitionRulesVersion,
  privacyNoticeVersion,
} from '@kickoff/shared';
import { getPool } from '../db/pool.js';
import { ApiError } from '../middleware/api-error.js';
import { bootstrapAdmin } from '../modules/auth/admin-bootstrap.js';
import { PostgresStaffAuthRepository } from '../modules/auth/auth.repository.js';
import { StaffAuthService } from '../modules/auth/auth.service.js';
import { PostgresAdminGameRepository } from '../modules/games/admin-game.repository.js';
import { AdminGameService } from '../modules/games/admin-game.service.js';
import { PostgresPublicGameRepository } from '../modules/games/public-game-repository.js';
import { PostgresAdminFixtureRepository } from '../modules/matches/admin-fixture.repository.js';
import { AdminFixtureService } from '../modules/matches/admin-fixture.service.js';
import {
  encryptPhoneNumber,
  getPhoneLast4,
  hashPhoneNumber,
  normalizePhoneNumber,
} from '../modules/participants/phone-identity.js';
import { PostgresGuestPredictionRepository } from '../modules/predictions/guest-prediction.repository.js';
import { GuestPredictionService } from '../modules/predictions/guest-prediction.service.js';

const runIntegration = process.env.RUN_DATABASE_INTEGRATION === '1';

test('persists the core admin-to-public prediction journey in PostgreSQL', {
  skip: !runIntegration,
}, async () => {
  const pool = getPool();
  const now = new Date();
  const kickoffAt = new Date(now.getTime() + 48 * 60 * 60 * 1_000);
  const predictionDeadlineAt = new Date(now.getTime() + 24 * 60 * 60 * 1_000);
  const opensAt = new Date(now.getTime() - 60 * 60 * 1_000);
  const password = 'integration-admin-password';
  const phoneKey = Buffer.alloc(32, 17);
  const phoneHashSecret = 'integration-phone-hash-secret-32-chars';

  try {
    await pool.query(
      'TRUNCATE staff_users, competitions, teams, participant_contacts, sponsors CASCADE',
    );

    const bootstrapped = await bootstrapAdmin({
      email: 'operator@allsport.example',
      password,
      displayName: 'All Sport Operator',
      role: 'admin',
    });
    assert.equal(bootstrapped.created, true);
    const staffId = bootstrapped.id;

    const auth = new StaffAuthService(new PostgresStaffAuthRepository(), {
      accessTtlSeconds: 900,
      refreshTtlSeconds: 86_400,
      now: () => now,
    });
    const login = await auth.login({
      email: ' OPERATOR@ALLSPORT.EXAMPLE ',
      password,
      userAgent: 'integration-test',
    });
    assert.equal(login.staff.id, staffId);
    assert.equal(
      (await auth.authenticateAccessToken(login.tokens.accessToken)).staff.email,
      'operator@allsport.example',
    );

    const refreshed = await auth.refresh(login.tokens.refreshToken, 'integration-test/refresh');
    assert.equal(refreshed.sessionId, login.sessionId);
    await assert.rejects(
      () => auth.authenticateAccessToken(login.tokens.accessToken),
      isApiError('INVALID_SESSION'),
    );
    assert.equal(
      (await auth.authenticateAccessToken(refreshed.tokens.accessToken)).staff.id,
      staffId,
    );

    const fixtureService = new AdminFixtureService(
      new PostgresAdminFixtureRepository(),
      { now: () => now },
    );
    const fixture = await fixtureService.createManualFixture({
      competition: {
        name: 'Integration Premier League',
        nameAm: 'የሙከራ ፕሪሚየር ሊግ',
        country: 'Ethiopia',
      },
      homeTeam: {
        name: 'Integration Home',
        nameAm: 'የሙከራ ቤት',
        crestUrl: null,
      },
      awayTeam: {
        name: 'Integration Away',
        nameAm: 'የሙከራ እንግዳ',
        crestUrl: null,
      },
      kickoffAt,
    }, staffId);
    const fixtureSearch = await fixtureService.listFixtures({
      search: 'Integration Home',
      status: 'scheduled',
      limit: 20,
      offset: 0,
    });
    assert.equal(fixtureSearch.total, 1);
    assert.equal(fixtureSearch.fixtures[0]?.id, fixture.id);

    const gameService = new AdminGameService(
      new PostgresAdminGameRepository(),
      { now: () => now },
    );
    const draft = await gameService.createDraft({
      matchId: fixture.id,
      title: 'Integration score challenge',
      titleAm: 'የሙከራ ውጤት ግምት',
      opensAt,
      predictionDeadlineAt,
      isFeatured: true,
    }, staffId);

    const secondFixture = await fixtureService.createManualFixture({
      competition: {
        name: 'Integration Premier League',
        nameAm: 'የሙከራ ፕሪሚየር ሊግ',
        country: 'Ethiopia',
      },
      homeTeam: {
        name: 'Integration North',
        nameAm: 'የሙከራ ሰሜን',
        crestUrl: null,
      },
      awayTeam: {
        name: 'Integration South',
        nameAm: 'የሙከራ ደቡብ',
        crestUrl: null,
      },
      kickoffAt: new Date(kickoffAt.getTime() + 60 * 60 * 1_000),
    }, staffId);
    const hiddenDraft = await gameService.createDraft({
      matchId: secondFixture.id,
      title: 'Unpublished integration challenge',
      titleAm: 'ያልታተመ የሙከራ ግምት',
      opensAt,
      predictionDeadlineAt,
      isFeatured: false,
    }, staffId);
    const updatedHiddenDraft = await gameService.updateDraft(hiddenDraft.id, {
      title: 'Updated unpublished integration challenge',
    }, staffId);
    assert.equal(updatedHiddenDraft.title, 'Updated unpublished integration challenge');

    const published = await gameService.publishGame(draft.id, 1, staffId);
    assert.equal(published.status, 'published');
    assert.ok(published.amharicCopyReviewedAt);
    const editedPublished = await gameService.editPublishedGame(published.id, {
      competitionName: 'Integration Premier League',
      competitionNameAm: 'የሙከራ ፕሪሚየር ሊግ',
      homeTeamName: 'Integration Home Edited',
      homeTeamNameAm: 'የሙከራ ቤት ተስተካክሏል',
      homeTeamCrestUrl: null,
      awayTeamName: 'Integration Away Edited',
      awayTeamNameAm: 'የሙከራ እንግዳ ተስተካክሏል',
      awayTeamCrestUrl: null,
      kickoffAt,
    }, staffId);
    assert.equal(editedPublished.match.homeTeam.name, 'Integration Home Edited');

    const publicGames = new PostgresPublicGameRepository();
    const publicList = await publicGames.listPublicGames(20);
    assert.deepEqual(publicList.map((game) => game.id), [published.id]);
    assert.equal(await publicGames.findPublicGameById(hiddenDraft.id), null);
    assert.equal((await publicGames.findPublicGameById(published.id))?.titleAm, 'የሙከራ ቤት ተስተካክሏል ከ የሙከራ እንግዳ ተስተካክሏል የውጤት ግምት');
    const cancelledDraft = await gameService.cancelGame(
      updatedHiddenDraft.id,
      'Not selected for this week.',
      staffId,
    );
    assert.equal(cancelledDraft.status, 'cancelled');
    await gameService.deleteGame(cancelledDraft.id, staffId);

    const normalizedPhone = normalizePhoneNumber('0911 234 567');
    const protectPhone = () => ({
      hash: hashPhoneNumber(normalizedPhone, phoneHashSecret),
      encrypted: encryptPhoneNumber(normalizedPhone, phoneKey),
      last4: getPhoneLast4(normalizedPhone),
    });
    const predictions = new GuestPredictionService(
      new PostgresGuestPredictionRepository(),
      { protectPhone },
    );
    const predictionInput = {
      participantName: 'Integration Supporter',
      phoneNumber: '0911 234 567',
      homeScore: 2,
      awayScore: 1,
      acceptedRulesVersion: competitionRulesVersion,
      acceptedPrivacyVersion: privacyNoticeVersion,
    };
    const commands = [
      { gameId: published.id, idempotencyKey: 'integration-attempt-a', input: predictionInput },
      { gameId: published.id, idempotencyKey: 'integration-attempt-b', input: predictionInput },
    ];
    const concurrent = await Promise.allSettled(commands.map((command) => predictions.submit(command)));
    const fulfilled = concurrent.filter((result) => result.status === 'fulfilled');
    const rejected = concurrent.filter((result) => result.status === 'rejected');
    assert.equal(fulfilled.length, 1);
    assert.equal(rejected.length, 1);
    assert.equal(isApiError('ALREADY_PREDICTED')(rejected[0]!.reason), true);

    const winningCommandIndex = concurrent.findIndex((result) => result.status === 'fulfilled');
    assert.notEqual(winningCommandIndex, -1);
    const replay = await predictions.submit(commands[winningCommandIndex]!);
    assert.equal(replay.replayed, true);

    const storedPrediction = await pool.query<{
      prediction_count: string;
      participant_count: string;
      rules_version: string;
      privacy_version: string;
      consented_at: Date;
    }>(
      `SELECT
         COUNT(*)::text AS prediction_count,
         COUNT(DISTINCT participant_id)::text AS participant_count,
         MIN(rules_version) AS rules_version,
         MIN(privacy_version) AS privacy_version,
         MIN(consented_at) AS consented_at
       FROM predictions
       WHERE prediction_game_id = $1`,
      [published.id],
    );
    assert.equal(storedPrediction.rows[0]?.prediction_count, '1');
    assert.equal(storedPrediction.rows[0]?.participant_count, '1');
    assert.equal(storedPrediction.rows[0]?.rules_version, competitionRulesVersion);
    assert.equal(storedPrediction.rows[0]?.privacy_version, privacyNoticeVersion);
    assert.ok(storedPrediction.rows[0]?.consented_at instanceof Date);

    const lockedGame = await gameService.lockGame(published.id, staffId);
    assert.equal(lockedGame.status, 'locked');
    assert.equal((await publicGames.findPublicGameById(published.id))?.status, 'locked');
    const deactivatedGame = await gameService.cancelGame(published.id, 'Admin changed the published fixture.', staffId);
    assert.equal(deactivatedGame.status, 'cancelled');
    assert.equal(await publicGames.findPublicGameById(published.id), null);

    const auditActions = await pool.query<{ action: string }>(
      `SELECT action
       FROM audit_logs
       WHERE actor_id = $1
       ORDER BY occurred_at, id`,
      [staffId],
    );
    assert.deepEqual(
      new Set(auditActions.rows.map((row) => row.action)),
      new Set([
        'staff.bootstrap_created',
        'fixture.created',
        'game.created',
        'game.updated',
        'game.published',
        'game.edited_after_publication',
        'game.cancelled',
        'game.deleted',
        'game.locked',
      ]),
    );

    await auth.logout(refreshed.tokens.accessToken, refreshed.tokens.refreshToken);
    await assert.rejects(
      () => auth.authenticateAccessToken(refreshed.tokens.accessToken),
      isApiError('INVALID_SESSION'),
    );
  } finally {
    await pool.end();
  }
});

function isApiError(code: string): (error: unknown) => boolean {
  return (error: unknown): boolean => error instanceof ApiError && error.code === code;
}
