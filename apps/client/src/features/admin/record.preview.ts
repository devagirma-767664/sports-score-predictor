import type { AdminGameRecord } from '@kickoff/shared';

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 60 * 60 * 1_000).toISOString();

export const previewGameRecords: AdminGameRecord[] = [
  {
    gameId: '39000000-0000-4000-8000-000000000001',
    title: 'Sunday Score Challenge',
    titleAm: 'የእሁድ የውጤት ግምት',
    competitionName: 'Premier League',
    competitionNameAm: 'ፕሪሚየር ሊግ',
    kickoffAt: hoursAgo(72),
    archivedAt: hoursAgo(69),
    homeTeam: { name: 'Arsenal', nameAm: 'አርሰናል', crestUrl: null, score: 3 },
    awayTeam: { name: 'Chelsea', nameAm: 'ቼልሲ', crestUrl: null, score: 1 },
    participantCount: 2_416,
    exactPredictionCount: 27,
    winnerNames: ['Betelhem Tesfaye'],
    winnerBannerUrl: null,
  },
  {
    gameId: '39000000-0000-4000-8000-000000000002',
    title: 'Champions Night Score Challenge',
    titleAm: 'የሻምፒዮንስ ምሽት የውጤት ግምት',
    competitionName: 'UEFA Champions League',
    competitionNameAm: 'ዩኤፋ ሻምፒዮንስ ሊግ',
    kickoffAt: hoursAgo(168),
    archivedAt: hoursAgo(165),
    homeTeam: { name: 'Real Madrid', nameAm: 'ሪያል ማድሪድ', crestUrl: null, score: 2 },
    awayTeam: { name: 'Bayern Munich', nameAm: 'ባየርን ሙኒክ', crestUrl: null, score: 2 },
    participantCount: 1_938,
    exactPredictionCount: 19,
    winnerNames: ['Samuel Alemu'],
    winnerBannerUrl: null,
  },
];
