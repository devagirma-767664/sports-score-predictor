import assert from 'node:assert/strict';
import test from 'node:test';
import { getLeaderboardPeriods } from './leaderboard-periods.js';

test('creates Addis Ababa weekly and monthly UTC boundaries', () => {
  const periods = getLeaderboardPeriods(new Date('2026-10-18T18:00:00.000Z'));
  assert.deepEqual(periods.map((period) => ({
    type: period.periodType,
    startsAt: period.startsAt.toISOString(),
    endsAt: period.endsAt.toISOString(),
  })), [
    { type: 'weekly', startsAt: '2026-10-11T21:00:00.000Z', endsAt: '2026-10-18T21:00:00.000Z' },
    { type: 'monthly', startsAt: '2026-09-30T21:00:00.000Z', endsAt: '2026-10-31T21:00:00.000Z' },
  ]);
});

test('moves a late Sunday Addis kickoff into the next week', () => {
  const weekly = getLeaderboardPeriods(new Date('2026-10-18T22:30:00.000Z'))[0]!;
  assert.equal(weekly.startsAt.toISOString(), '2026-10-18T21:00:00.000Z');
});
