import type { AdminFixtureSummary, AdminPredictionGame, StaffAccount } from '@kickoff/shared';

const fromNow = (hours: number) => new Date(Date.now() + hours * 60 * 60 * 1_000).toISOString();

export const previewStaff: StaffAccount = {
  id: '10000000-0000-4000-8000-000000000001',
  email: 'admin@allsport.et',
  displayName: 'All Sport Admin',
  role: 'admin',
};

export const previewFixtures: AdminFixtureSummary[] = [
  {
    id: '20000000-0000-4000-8000-000000000001',
    providerId: 'football-data:510001', providerStatus: 'TIMED', providerLastSyncedAt: fromNow(-0.1),
    competition: { id: '21000000-0000-4000-8000-000000000001', name: 'Premier League', nameAm: 'ፕሪሚየር ሊግ', country: 'England', code: 'PL' },
    homeTeam: { id: '22000000-0000-4000-8000-000000000001', name: 'Arsenal', nameAm: 'አርሰናል', crestUrl: null },
    awayTeam: { id: '23000000-0000-4000-8000-000000000001', name: 'Liverpool', nameAm: 'ሊቨርፑል', crestUrl: null },
    kickoffAt: fromNow(28),
    status: 'scheduled',
    officialHomeScore: null,
    officialAwayScore: null,
    createdAt: fromNow(-48),
  },
  {
    id: '20000000-0000-4000-8000-000000000002',
    providerId: 'football-data:510002', providerStatus: 'SCHEDULED', providerLastSyncedAt: fromNow(-0.1),
    competition: { id: '21000000-0000-4000-8000-000000000001', name: 'Premier League', nameAm: 'ፕሪሚየር ሊግ', country: 'England', code: 'PL' },
    homeTeam: { id: '22000000-0000-4000-8000-000000000002', name: 'Chelsea', nameAm: 'ቼልሲ', crestUrl: null },
    awayTeam: { id: '23000000-0000-4000-8000-000000000002', name: 'Manchester City', nameAm: 'ማንቸስተር ሲቲ', crestUrl: null },
    kickoffAt: fromNow(74),
    status: 'scheduled',
    officialHomeScore: null,
    officialAwayScore: null,
    createdAt: fromNow(-24),
  },
  {
    id: '20000000-0000-4000-8000-000000000003',
    providerId: 'football-data:510003', providerStatus: 'SCHEDULED', providerLastSyncedAt: fromNow(-0.1),
    competition: { id: '21000000-0000-4000-8000-000000000002', name: 'Champions League', nameAm: 'የአውሮፓ ሻምፒዮንስ ሊግ', country: 'Europe', code: 'CL' },
    homeTeam: { id: '22000000-0000-4000-8000-000000000003', name: 'Real Madrid', nameAm: 'ሪያል ማድሪድ', crestUrl: null },
    awayTeam: { id: '23000000-0000-4000-8000-000000000003', name: 'Bayern Munich', nameAm: 'ባየርን ሙኒክ', crestUrl: null },
    kickoffAt: fromNow(122),
    status: 'scheduled',
    officialHomeScore: null,
    officialAwayScore: null,
    createdAt: fromNow(-12),
  },
  {
    id: '20000000-0000-4000-8000-000000000004',
    providerId: 'football-data:510004', providerStatus: 'FINISHED', providerLastSyncedAt: fromNow(-5.8),
    competition: { id: '21000000-0000-4000-8000-000000000001', name: 'Premier League', nameAm: 'ፕሪሚየር ሊግ', country: 'England', code: 'PL' },
    homeTeam: { id: '22000000-0000-4000-8000-000000000004', name: 'Manchester United', nameAm: 'ማንቸስተር ዩናይትድ', crestUrl: null },
    awayTeam: { id: '23000000-0000-4000-8000-000000000004', name: 'Tottenham', nameAm: 'ቶተንሃም', crestUrl: null },
    kickoffAt: fromNow(-6),
    status: 'final',
    officialHomeScore: 2,
    officialAwayScore: 1,
    createdAt: fromNow(-72),
  },
  {
    id: '20000000-0000-4000-8000-000000000005',
    providerId: 'football-data:510005', providerStatus: 'FINISHED', providerLastSyncedAt: fromNow(-1.8),
    competition: { id: '21000000-0000-4000-8000-000000000001', name: 'Premier League', nameAm: 'ፕሪሚየር ሊግ', country: 'England', code: 'PL' },
    homeTeam: { id: '22000000-0000-4000-8000-000000000005', name: 'Newcastle', nameAm: 'ኒውካስል', crestUrl: null },
    awayTeam: { id: '23000000-0000-4000-8000-000000000006', name: 'Everton', nameAm: 'ኤቨርተን', crestUrl: null },
    kickoffAt: fromNow(-2),
    status: 'finished_pending_verification',
    officialHomeScore: null,
    officialAwayScore: null,
    createdAt: fromNow(-48),
  },
];

function game(
  id: string,
  fixture: AdminFixtureSummary,
  status: AdminPredictionGame['status'],
  title: string,
  titleAm: string,
): AdminPredictionGame {
  return {
    id,
    title,
    titleAm,
    status,
    opensAt: fromNow(status === 'published' ? -4 : 4),
    predictionDeadlineAt: fixture.kickoffAt,
    isFeatured: status === 'published',
    winnerLimit: 1,
    publishedAt: status === 'draft' ? null : fromNow(-4),
    amharicCopyReviewedAt: status === 'draft' ? null : fromNow(-4),
    createdAt: fromNow(-26),
    updatedAt: fromNow(-4),
    automation: {
      enabled: Boolean(fixture.providerId),
      status: status === 'completed' ? 'winner_queued' : status === 'locked' ? 'awaiting_result' : 'scheduled',
      lastCheckedAt: fromNow(-0.1),
      nextCheckAt: status === 'completed' ? null : fromNow(0.2),
      error: null,
    },
    match: {
      id: fixture.id,
      providerId: fixture.providerId,
      providerStatus: fixture.providerStatus,
      providerLastSyncedAt: fixture.providerLastSyncedAt,
      competitionName: fixture.competition.name,
      competitionNameAm: fixture.competition.nameAm,
      competitionCode: fixture.competition.code,
      homeTeam: fixture.homeTeam,
      awayTeam: fixture.awayTeam,
      kickoffAt: fixture.kickoffAt,
      status: fixture.status,
    },
  };
}

export const previewAdminGames: AdminPredictionGame[] = [
  game(
    '30000000-0000-4000-8000-000000000003',
    previewFixtures[3],
    'completed',
    'Midweek Score Challenge',
    'የሳምንቱ መሃል ውጤት ግምት',
  ),
  game(
    '30000000-0000-4000-8000-000000000004',
    previewFixtures[4],
    'locked',
    'Tonight Score Challenge',
    'የዛሬ ምሽት ውጤት ግምት',
  ),
  game(
    '30000000-0000-4000-8000-000000000001',
    previewFixtures[0],
    'published',
    'Matchday Score Challenge',
    'የጨዋታ ቀን ውጤት ግምት',
  ),
  game(
    '30000000-0000-4000-8000-000000000002',
    previewFixtures[1],
    'draft',
    'Weekend Score Challenge',
    'የሳምንቱ መጨረሻ ውጤት ግምት',
  ),
];
