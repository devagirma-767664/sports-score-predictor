import type { AdminGameRecord } from '@kickoff/shared';

export function orderGameRecordsLatestFirst(records: AdminGameRecord[]): AdminGameRecord[] {
  return [...records].sort((left, right) => {
    const archivedDifference = Date.parse(right.archivedAt) - Date.parse(left.archivedAt);
    if (archivedDifference !== 0) return archivedDifference;
    const kickoffDifference = Date.parse(right.kickoffAt) - Date.parse(left.kickoffAt);
    if (kickoffDifference !== 0) return kickoffDifference;
    return right.gameId.localeCompare(left.gameId);
  });
}
