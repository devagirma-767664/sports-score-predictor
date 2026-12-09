import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import test from 'node:test';
import type { SponsorPlacementResponse } from '@kickoff/shared';
import express from 'express';
import { errorHandler } from '../../middleware/error-handler.js';
import { createPublicSponsorPlacementRouter } from './public-sponsor-placement.routes.js';
import type { PublicSponsorPlacementServicePort } from './public-sponsor-placement.service.js';
import type { PublicSponsorPlacementQuery } from './public-sponsor-placement.types.js';
import { SPONSOR_VIEWER_COOKIE_NAME } from './public-sponsor-viewer.js';

const gameId = '11111111-1111-4111-8111-111111111111';
const responseBody: SponsorPlacementResponse = {
  placement: 'partner_strip',
  items: [],
};

class FakePlacementService implements PublicSponsorPlacementServicePort {
  received: PublicSponsorPlacementQuery | null = null;

  async getPlacement(query: PublicSponsorPlacementQuery): Promise<SponsorPlacementResponse> {
    this.received = query;
    return responseBody;
  }
}

async function startTestServer(
  service: PublicSponsorPlacementServicePort,
): Promise<{ server: Server; baseUrl: string }> {
  const app = express();
  app.use('/api/v1/games/:gameId/sponsor-slots', createPublicSponsorPlacementRouter(service));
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

test('defaults to mobile inventory and issues a private anonymous viewer cookie', async () => {
  const service = new FakePlacementService();
  const { server, baseUrl } = await startTestServer(service);
  try {
    const response = await fetch(`${baseUrl}/api/v1/games/${gameId}/sponsor-slots/partner_strip`);
    const body = await response.json() as { data: SponsorPlacementResponse };

    assert.equal(response.status, 200);
    assert.deepEqual(body.data.items, []);
    assert.equal(service.received?.device, 'mobile');
    assert.match(service.received?.viewerToken ?? '', /^[A-Za-z0-9_-]{43}$/);
    assert.match(response.headers.get('set-cookie') ?? '', new RegExp(`${SPONSOR_VIEWER_COOKIE_NAME}=`));
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    assert.equal(response.headers.get('vary'), 'Cookie');
  } finally {
    await stopTestServer(server);
  }
});

test('reuses a valid viewer cookie for stable sponsor rotation', async () => {
  const service = new FakePlacementService();
  const { server, baseUrl } = await startTestServer(service);
  const viewerToken = 'a'.repeat(43);
  try {
    const response = await fetch(
      `${baseUrl}/api/v1/games/${gameId}/sponsor-slots/partner_strip?device=desktop`,
      { headers: { cookie: `${SPONSOR_VIEWER_COOKIE_NAME}=${viewerToken}` } },
    );

    assert.equal(response.status, 200);
    assert.equal(service.received?.device, 'desktop');
    assert.equal(service.received?.viewerToken, viewerToken);
    assert.equal(response.headers.get('set-cookie'), null);
  } finally {
    await stopTestServer(server);
  }
});

test('rejects generated-artwork positions from the public page endpoint', async () => {
  const service = new FakePlacementService();
  const { server, baseUrl } = await startTestServer(service);
  try {
    const response = await fetch(
      `${baseUrl}/api/v1/games/${gameId}/sponsor-slots/game_promo_brand`,
    );
    const body = await response.json() as { error: { code: string } };

    assert.equal(response.status, 400);
    assert.equal(body.error.code, 'INVALID_SPONSOR_PLACEMENT');
    assert.equal(service.received, null);
  } finally {
    await stopTestServer(server);
  }
});
