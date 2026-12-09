import type { AdminPrize } from '@kickoff/shared';

/** Reuse an awarded prize first so a page reload returns its existing real winner. */
export function selectPrizeForWinnerLookup<T extends Pick<AdminPrize, 'status'>>(prizes: T[]): T | null {
  return prizes.find((prize) => prize.status === 'awarded')
    ?? prizes.find((prize) => prize.status === 'active')
    ?? prizes.find((prize) => prize.status === 'draft')
    ?? null;
}
