import type { LeaderboardPeriodWindow } from './result.types.js';

const addisAbabaOffsetMs = 3 * 60 * 60 * 1_000;
const dayMs = 24 * 60 * 60 * 1_000;

/** Ethiopia has used UTC+03:00 year-round since 1942, so no DST table is required. */
export function getLeaderboardPeriods(kickoffAt: Date): LeaderboardPeriodWindow[] {
  const local = new Date(kickoffAt.getTime() + addisAbabaOffsetMs);
  const localDayStart = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
  const mondayOffset = (local.getUTCDay() + 6) % 7;
  const weeklyLocalStart = localDayStart - (mondayOffset * dayMs);
  const monthlyLocalStart = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), 1);
  const nextMonthLocalStart = Date.UTC(local.getUTCFullYear(), local.getUTCMonth() + 1, 1);

  return [
    {
      periodType: 'weekly',
      startsAt: new Date(weeklyLocalStart - addisAbabaOffsetMs),
      endsAt: new Date(weeklyLocalStart + (7 * dayMs) - addisAbabaOffsetMs),
    },
    {
      periodType: 'monthly',
      startsAt: new Date(monthlyLocalStart - addisAbabaOffsetMs),
      endsAt: new Date(nextMonthLocalStart - addisAbabaOffsetMs),
    },
  ];
}
