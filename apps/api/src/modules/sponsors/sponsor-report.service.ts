import type { SponsorReport } from '@kickoff/shared';
import { ApiError } from '../../middleware/api-error.js';
import type { SponsorReportRepository } from './sponsor-report.repository.js';
import type { SponsorReportQuery, SponsorReportRequest } from './sponsor-report.types.js';

export interface SponsorReportServicePort {
  getReport(request: SponsorReportRequest): Promise<SponsorReport>;
}

export interface SponsorReportServiceOptions {
  now?: () => Date;
}

const defaultWindowMilliseconds = 30 * 24 * 60 * 60 * 1_000;
const maximumWindowMilliseconds = 366 * 24 * 60 * 60 * 1_000;

export class SponsorReportService implements SponsorReportServicePort {
  private readonly now: () => Date;

  constructor(
    private readonly repository: SponsorReportRepository,
    options: SponsorReportServiceOptions = {},
  ) {
    this.now = options.now ?? (() => new Date());
  }

  async getReport(request: SponsorReportRequest): Promise<SponsorReport> {
    const to = request.to ?? this.now();
    const from = request.from ?? new Date(to.getTime() - defaultWindowMilliseconds);
    if (
      Number.isNaN(from.getTime())
      || Number.isNaN(to.getTime())
      || from >= to
      || to.getTime() - from.getTime() > maximumWindowMilliseconds
    ) {
      throw new ApiError(
        400,
        'INVALID_SPONSOR_REPORT_WINDOW',
        'Choose a report window greater than zero and no longer than 366 days.',
      );
    }

    const query: SponsorReportQuery = {
      from,
      to,
      sponsorId: request.sponsorId,
      campaignId: request.campaignId,
      predictionGameId: request.predictionGameId,
    };
    return this.repository.getReport(query);
  }
}
