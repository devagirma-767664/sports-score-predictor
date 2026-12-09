import assert from 'node:assert/strict';
import test from 'node:test';
import type { SponsorReport } from '@kickoff/shared';
import { ApiError } from '../../middleware/api-error.js';
import type { SponsorReportRepository } from './sponsor-report.repository.js';
import { SponsorReportService } from './sponsor-report.service.js';
import type { SponsorReportQuery } from './sponsor-report.types.js';

const emptyReport: SponsorReport = {
  from: '2026-09-16T12:00:00.000Z',
  to: '2026-10-16T12:00:00.000Z',
  totals: { impressions: 0, clicks: 0, uniqueViewers: 0, clickThroughRatePercent: 0 },
  campaigns: [],
  placements: [],
};

class FakeReportRepository implements SponsorReportRepository {
  received: SponsorReportQuery | null = null;

  async getReport(query: SponsorReportQuery): Promise<SponsorReport> {
    this.received = query;
    return { ...emptyReport, from: query.from.toISOString(), to: query.to.toISOString() };
  }
}

function service(repository: SponsorReportRepository) {
  return new SponsorReportService(repository, {
    now: () => new Date('2026-10-16T12:00:00.000Z'),
  });
}

test('defaults sponsor reporting to the previous 30 days', async () => {
  const repository = new FakeReportRepository();
  const report = await service(repository).getReport({
    from: null,
    to: null,
    sponsorId: null,
    campaignId: null,
    predictionGameId: null,
  });

  assert.equal(report.from, '2026-09-16T12:00:00.000Z');
  assert.equal(report.to, '2026-10-16T12:00:00.000Z');
});

test('passes campaign and game filters to the aggregate repository', async () => {
  const repository = new FakeReportRepository();
  await service(repository).getReport({
    from: new Date('2026-10-01T00:00:00.000Z'),
    to: new Date('2026-10-16T00:00:00.000Z'),
    sponsorId: '11111111-1111-4111-8111-111111111111',
    campaignId: '22222222-2222-4222-8222-222222222222',
    predictionGameId: '33333333-3333-4333-8333-333333333333',
  });

  assert.equal(repository.received?.campaignId, '22222222-2222-4222-8222-222222222222');
  assert.equal(repository.received?.predictionGameId, '33333333-3333-4333-8333-333333333333');
});

test('rejects reversed and excessively large report windows', async () => {
  const reportService = service(new FakeReportRepository());
  await assert.rejects(
    () => reportService.getReport({
      from: new Date('2026-10-16T00:00:00.000Z'),
      to: new Date('2026-10-01T00:00:00.000Z'),
      sponsorId: null,
      campaignId: null,
      predictionGameId: null,
    }),
    (error: unknown) => error instanceof ApiError && error.code === 'INVALID_SPONSOR_REPORT_WINDOW',
  );
  await assert.rejects(
    () => reportService.getReport({
      from: new Date('2025-01-01T00:00:00.000Z'),
      to: new Date('2026-10-01T00:00:00.000Z'),
      sponsorId: null,
      campaignId: null,
      predictionGameId: null,
    }),
    (error: unknown) => error instanceof ApiError && error.code === 'INVALID_SPONSOR_REPORT_WINDOW',
  );
});
