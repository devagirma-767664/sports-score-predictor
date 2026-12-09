import assert from 'node:assert/strict';
import test from 'node:test';
import type { AdminGameRecord } from '@kickoff/shared';
import { orderGameRecordsLatestFirst } from './record-order.js';

function record(gameId: string, archivedAt: string, kickoffAt = archivedAt): AdminGameRecord {
  return {
    gameId, archivedAt, kickoffAt, title: gameId, titleAm: null,
    competitionName: 'Premier League', competitionNameAm: null,
    homeTeam: { name: 'Home', nameAm: null, crestUrl: null, score: 1 },
    awayTeam: { name: 'Away', nameAm: null, crestUrl: null, score: 0 },
    participantCount: 1, exactPredictionCount: 1, winnerNames: ['Winner'], winnerBannerUrl: null,
  };
}

test('orders completed game records from latest archive to earliest', () => {
  const records = [
    record('oldest', '2026-10-01T10:00:00.000Z'),
    record('latest', '2026-10-19T10:00:00.000Z'),
    record('middle', '2026-10-10T10:00:00.000Z'),
  ];

  assert.deepEqual(orderGameRecordsLatestFirst(records).map((item) => item.gameId), ['latest', 'middle', 'oldest']);
  assert.deepEqual(records.map((item) => item.gameId), ['oldest', 'latest', 'middle']);
});
