import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateSponsorReportTotals } from './sponsor-report.repository.js';

test('calculates a stable percentage while preserving server-counted totals', () => {
  assert.deepEqual(
    calculateSponsorReportTotals({ impressions: 120, clicks: 7, uniqueViewers: 93 }),
    {
      impressions: 120,
      clicks: 7,
      uniqueViewers: 93,
      clickThroughRatePercent: 5.83,
    },
  );
  assert.equal(
    calculateSponsorReportTotals({ impressions: 0, clicks: 0, uniqueViewers: 0 }).clickThroughRatePercent,
    0,
  );
});
