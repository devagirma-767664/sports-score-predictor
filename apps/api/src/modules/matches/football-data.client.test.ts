import assert from 'node:assert/strict';
import test from 'node:test';
import { FootballDataClient } from './football-data.client.js';

const finishedMatch = {
  id: 12345,
  utcDate: '2026-10-17T16:30:00Z',
  status: 'FINISHED',
  competition: {
    id: 2021,
    name: 'Premier League',
    code: 'PL',
    emblem: 'https://cdn.example/premier-league.png',
    area: { name: 'England' },
  },
  homeTeam: { id: 1, name: 'Arsenal FC', shortName: 'Arsenal', crest: 'https://cdn.example/arsenal.png' },
  awayTeam: { id: 2, name: 'Liverpool FC', shortName: 'Liverpool', crest: 'https://cdn.example/liverpool.png' },
  score: { fullTime: { home: 2, away: 1 } },
};

test('maps a supported finished provider fixture and its final score', async () => {
  const requests: Array<{ url: string; token: string | null }> = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    requests.push({ url: String(input), token: new Headers(init?.headers).get('X-Auth-Token') });
    return new Response(JSON.stringify(finishedMatch), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };
  const client = new FootballDataClient('secret-token', 'https://api.example/v4', fetchImpl);

  const fixture = await client.getFixture('football-data:12345');

  assert.equal(requests[0]?.url, 'https://api.example/v4/matches/12345');
  assert.equal(requests[0]?.token, 'secret-token');
  assert.equal(fixture.competition.code, 'PL');
  assert.equal(fixture.status, 'finished_pending_verification');
  assert.equal(fixture.homeScore, 2);
  assert.equal(fixture.awayScore, 1);
});

test('maps live state without accepting a partial final score', async () => {
  const live = { ...finishedMatch, status: 'IN_PLAY', score: { fullTime: { home: 1, away: null } } };
  const fetchImpl: typeof fetch = async () => new Response(JSON.stringify({ matches: [live] }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
  const [fixture] = await new FootballDataClient('token', 'https://api.example/v4', fetchImpl).listFixtures('PL');

  assert.equal(fixture?.status, 'live');
  assert.equal(fixture?.homeScore, null);
  assert.equal(fixture?.awayScore, null);
});

test('accepts LaLiga fixtures from the free provider competition code', async () => {
  const laLigaMatch = {
    ...finishedMatch,
    competition: { ...finishedMatch.competition, id: 2014, name: 'Primera Division', code: 'PD', area: { name: 'Spain' } },
  };
  const fetchImpl: typeof fetch = async () => new Response(JSON.stringify(laLigaMatch), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
  const fixture = await new FootballDataClient('token', 'https://api.example/v4', fetchImpl)
    .getFixture('football-data:12345');

  assert.equal(fixture.competition.code, 'PD');
  assert.equal(fixture.competition.country, 'Spain');
});
