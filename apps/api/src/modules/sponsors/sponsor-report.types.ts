export interface SponsorReportQuery {
  from: Date;
  to: Date;
  sponsorId: string | null;
  campaignId: string | null;
  predictionGameId: string | null;
}

export interface SponsorReportRequest {
  from: Date | null;
  to: Date | null;
  sponsorId: string | null;
  campaignId: string | null;
  predictionGameId: string | null;
}

export interface SponsorMetricCounts {
  impressions: number;
  clicks: number;
  uniqueViewers: number;
}
