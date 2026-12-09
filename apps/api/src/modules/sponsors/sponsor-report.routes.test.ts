import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import test from 'node:test';
import type { SponsorReport, StaffRole } from '@kickoff/shared';
import express from 'express';
import { ApiError } from '../../middleware/api-error.js';
import { errorHandler } from '../../middleware/error-handler.js';
import { ACCESS_COOKIE_NAME } from '../auth/auth.cookies.js';
import type { StaffAuthServicePort } from '../auth/auth.service.js';
import { createSponsorReportRouter } from './sponsor-report.routes.js';
import type { SponsorReportServicePort } from './sponsor-report.service.js';
import type { SponsorReportRequest } from './sponsor-report.types.js';

const report: SponsorReport = {
  from: '2026-10-01T00:00:00.000Z',
  to: '2026-10-16T00:00:00.000Z',
  totals: { impressions: 120, clicks: 7, uniqueViewers: 93, clickThroughRatePercent: 5.83 },
  campaigns: [],
  placements: [],
};

function authService(role: StaffRole): StaffAuthServicePort {
  return {
    async login() { throw new Error('Not used.'); },
    async refresh() { throw new Error('Not used.'); },
    async authenticateAccessToken(token) {
      if (token !== 'valid-token') throw new ApiError(401, 'AUTH_REQUIRED', 'A staff session is required.');
      return {
        sessionId: 'session-1',
        staff: {
          id: '11111111-1111-4111-8111-111111111111',
          email: 'staff@example.com',
          displayName: 'Staff User',
          role,
        },
      };
    },
    async logout() {},
  };
}

class FakeReportService implements SponsorReportServicePort {
  received: SponsorReportRequest | null = null;

  async getReport(request: SponsorReportRequest): Promise<SponsorReport> {
    this.received = request;
    return report;
  }
}

async function startTestServer(
  service: SponsorReportServicePort,
  auth: StaffAuthServicePort,
): Promise<{ server: Server; baseUrl: string }> {
  const app = express();
  app.use('/api/v1/admin/sponsor-reports', createSponsorReportRouter(service, auth));
  app.use(errorHandler);
  const server = await new Promise<Server>((resolve) => {
    const listeningServer = app.listen(0, '127.0.0.1', () => resolve(listeningServer));
  });
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Test server did not bind to a TCP port.');
  return { server, baseUrl: `http://127.0.0.1:${address.port}` };
}

async function stopTestServer(server: Server): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
}

test('an authenticated moderator can read aggregate sponsor performance', async () => {
  const service = new FakeReportService();
  const { server, baseUrl } = await startTestServer(service, authService('moderator'));
  try {
    const response = await fetch(
      `${baseUrl}/api/v1/admin/sponsor-reports?from=2026-10-01T00%3A00%3A00.000Z&to=2026-10-16T00%3A00%3A00.000Z&campaignId=22222222-2222-4222-8222-222222222222`,
      { headers: { cookie: `${ACCESS_COOKIE_NAME}=valid-token` } },
    );
    const body = await response.json() as { data: { report: SponsorReport } };

    assert.equal(response.status, 200);
    assert.equal(body.data.report.totals.clickThroughRatePercent, 5.83);
    assert.equal(service.received?.campaignId, '22222222-2222-4222-8222-222222222222');
    assert.equal(service.received?.from?.toISOString(), '2026-10-01T00:00:00.000Z');
    assert.equal(response.headers.get('cache-control'), 'no-store');
  } finally {
    await stopTestServer(server);
  }
});

test('rejects malformed filters before querying sponsor analytics', async () => {
  const service = new FakeReportService();
  const { server, baseUrl } = await startTestServer(service, authService('admin'));
  try {
    const response = await fetch(
      `${baseUrl}/api/v1/admin/sponsor-reports?campaignId=not-a-uuid`,
      { headers: { cookie: `${ACCESS_COOKIE_NAME}=valid-token` } },
    );
    const body = await response.json() as { error: { code: string } };

    assert.equal(response.status, 400);
    assert.equal(body.error.code, 'INVALID_SPONSOR_REPORT_QUERY');
    assert.equal(service.received, null);
  } finally {
    await stopTestServer(server);
  }
});
