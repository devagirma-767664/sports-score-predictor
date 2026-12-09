import assert from 'node:assert/strict';
import test from 'node:test';
import {
  amharicBannerCopy,
  createGamePromoBannerSpec,
  createWinnerAnnouncementBannerSpec,
} from './banner-spec.js';

test('creates the game banner with locked Amharic copy and an Ethiopic font', () => {
  const spec = createGamePromoBannerSpec({
    copyApproval: { approvedByStaffId: 'staff-1', approvedAt: new Date('2026-10-15T12:00:00.000Z') },
    predictionGameId: 'game-1',
    gameTitleAm: 'የሰሜን ለንደን የጨዋታ ቀን',
    competitionNameAm: 'ፕሪሚየር ሊግ',
    homeTeamNameAm: 'አርሰናል',
    awayTeamNameAm: 'ቼልሲ',
    kickoffValueAm: 'ቅዳሜ፣ 12:30',
    predictionDeadlineValueAm: 'ቅዳሜ፣ 12:25',
    sponsors: [
      { sponsorId: 'title-1', name: 'Example Trading', level: 'title', logoUrl: 'https://cdn.example.com/title.png' },
      { sponsorId: 'gold-1', name: 'Example Bank', level: 'gold', logoUrl: 'https://cdn.example.com/gold.png' },
      { sponsorId: 'silver-1', name: 'Example Cafe', level: 'silver', logoUrl: 'https://cdn.example.com/silver.png' },
    ],
  });

  assert.equal(spec.type, 'game_promo');
  assert.equal(spec.locale, 'am-ET');
  assert.equal(spec.copyVersion, 'am-ET-v1');
  assert.equal(spec.fontFamily, 'Noto Sans Ethiopic');
  assert.equal(spec.payload.eyebrow, 'ውጤቱን ገምተው ይሸለሙ!');
  assert.equal(spec.payload.callToAction, 'ግምትዎን በድረ ገጻችን ያስገቡ');
  assert.equal(spec.payload.sponsorLabel, 'የዕለቱ ስፖንሰሮች');
  assert.deepEqual(spec.payload.sponsors.map(({ sponsorId, level }) => ({ sponsorId, level })), [
    { sponsorId: 'title-1', level: 'title' },
    { sponsorId: 'gold-1', level: 'gold' },
    { sponsorId: 'silver-1', level: 'silver' },
  ]);
  assert.deepEqual({ width: spec.width, height: spec.height }, { width: 1600, height: 640 });
});

test('winner banner keeps the winner name verbatim and all fixed copy in Amharic', () => {
  const winnerName = 'Mekdes T.';
  const spec = createWinnerAnnouncementBannerSpec({
    copyApproval: { approvedByStaffId: 'staff-1', approvedAt: new Date('2026-10-15T12:00:00.000Z') },
    predictionGameId: 'game-1',
    prizeWinnerId: 'winner-1',
    winners: [{ prizeWinnerId: 'winner-1', winnerName, predictedScore: '2 – 1' }],
    gameTitleAm: 'የጨዋታ ቀን ውድድር',
    homeTeamNameAm: 'አርሰናል',
    awayTeamNameAm: 'ቼልሲ',
    finalScore: '2 – 1',
    prizeTitleAm: 'የወሩ የስጦታ ካርድ',
    sponsors: [
      { sponsorId: 'title-1', name: 'Title Brand', level: 'title', logoUrl: 'https://cdn.example.com/title.png' },
      { sponsorId: 'gold-1', name: 'Gold Brand', level: 'gold', logoUrl: 'https://cdn.example.com/gold.png' },
      { sponsorId: 'silver-1', name: 'Silver Brand', level: 'silver', logoUrl: 'https://cdn.example.com/silver.png' },
    ],
  });

  assert.equal(spec.type, 'winner_announcement');
  assert.deepEqual(spec.payload.winners.map((winner) => winner.winnerName), [winnerName]);
  assert.equal(spec.payload.finalScore, '2 – 1');
  assert.equal(spec.payload.prizeTitle, 'የወሩ የስጦታ ካርድ');
  assert.deepEqual(spec.payload.sponsors.map(({ sponsorId, level }) => ({ sponsorId, level })), [
    { sponsorId: 'title-1', level: 'title' },
    { sponsorId: 'gold-1', level: 'gold' },
    { sponsorId: 'silver-1', level: 'silver' },
  ]);
  assert.equal(spec.payload.eyebrow, 'የውድድሩ አሸናፊዎች');
  assert.equal(spec.payload.congratulations, 'እንኳን ደስ አላችሁ!');
  assert.equal(spec.payload.winnerLabel, 'ትክክለኛ ገማቾች');
  assert.equal(spec.payload.finalScoreLabel, 'የጨዋታው ውጤት');
  assert.equal(spec.payload.motivation, 'ቀጣዩ አሸናፊ እርስዎ ሊሆኑ ይችላሉ!');
  assert.equal(spec.payload.callToAction, 'በቀጣዩ የውጤት ግምት ይሳተፉ');
  assert.equal(spec.templateVersion, 'v6-am');
  assert.equal('phoneNumber' in spec.payload, false);
  assert.deepEqual({ width: spec.width, height: spec.height }, { width: 1080, height: 1350 });
});

test('winner banner preserves every selected winner in prediction-time order', () => {
  const spec = createWinnerAnnouncementBannerSpec({
    copyApproval: { approvedByStaffId: 'staff-1', approvedAt: new Date('2026-10-15T12:00:00.000Z') },
    predictionGameId: 'game-1',
    prizeWinnerId: 'winner-1',
    winners: [
      { prizeWinnerId: 'winner-1', winnerName: 'First exact', predictedScore: '2 - 1' },
      { prizeWinnerId: 'winner-2', winnerName: 'Second exact', predictedScore: '2 - 1' },
      { prizeWinnerId: 'winner-3', winnerName: 'Third exact', predictedScore: '2 - 1' },
    ],
    gameTitleAm: 'የጨዋታ ቀን',
    homeTeamNameAm: 'አርሰናል',
    awayTeamNameAm: 'ቼልሲ',
    finalScore: '2 - 1',
    prizeTitleAm: 'የወሩ ሽልማት',
    sponsors: [],
  });

  assert.deepEqual(spec.payload.winners.map(({ rank, winnerName }) => ({ rank, winnerName })), [
    { rank: 1, winnerName: 'First exact' },
    { rank: 2, winnerName: 'Second exact' },
    { rank: 3, winnerName: 'Third exact' },
  ]);
});

test('no-winner banner uses the same result template with reviewed Amharic copy', () => {
  const spec = createWinnerAnnouncementBannerSpec({
    copyApproval: { approvedByStaffId: 'staff-1', approvedAt: new Date('2026-10-15T12:00:00.000Z') },
    predictionGameId: 'game-1',
    prizeWinnerId: null,
    winners: [],
    gameTitleAm: 'የጨዋታ ቀን',
    homeTeamNameAm: 'አርሰናል',
    awayTeamNameAm: 'ቼልሲ',
    finalScore: '1 - 1',
    prizeTitleAm: 'የወሩ ሽልማት',
    sponsors: [],
  });

  assert.equal(spec.type, 'winner_announcement');
  assert.equal(spec.payload.prizeWinnerId, null);
  assert.deepEqual(spec.payload.winners, []);
  assert.equal(spec.payload.congratulations, 'ትክክለኛ ገማች አልተገኘም');
  assert.equal(spec.payload.noWinnerMessage, 'የጨዋታውን ውጤት በትክክል የገመተ ተሳታፊ የለም።');
});

test('the locked fixed-copy object matches the reviewed wording', () => {
  assert.deepEqual(amharicBannerCopy, {
    gamePromo: {
      eyebrow: 'ውጤቱን ገምተው ይሸለሙ!',
      kickoffLabel: 'የጨዋታ ሰዓት',
      predictionDeadlineLabel: 'የግምት መዝጊያ',
      callToAction: 'ግምትዎን በድረ ገጻችን ያስገቡ',
      sponsorLabel: 'የዕለቱ ስፖንሰሮች',
    },
    winnerAnnouncement: {
      eyebrow: 'የውድድሩ አሸናፊዎች',
      congratulations: 'እንኳን ደስ አላችሁ!',
      noWinnerEyebrow: 'የጨዋታው ውጤት',
      noWinnerTitle: 'ትክክለኛ ገማች አልተገኘም',
      noWinnerMessage: 'የጨዋታውን ውጤት በትክክል የገመተ ተሳታፊ የለም።',
      winnerLabel: 'ትክክለኛ ገማቾች',
      titleSponsorLabel: 'ዋና ስፖንሰር',
      finalScoreLabel: 'የጨዋታው ውጤት',
      predictedScoreLabel: 'የአሸናፊው ግምት',
      prizeLabel: 'ሽልማት',
      motivation: 'ቀጣዩ አሸናፊ እርስዎ ሊሆኑ ይችላሉ!',
      callToAction: 'በቀጣዩ የውጤት ግምት ይሳተፉ',
      sponsorLabel: 'የዕለቱ ስፖንሰሮች',
    },
  });

  for (const copyGroup of Object.values(amharicBannerCopy)) {
    for (const text of Object.values(copyGroup)) {
      assert.match(text, /[\u1200-\u137f]/u);
      assert.doesNotMatch(text, /[A-Za-z]/u);
    }
  }
});

test('rejects unreviewed Latin copy in an Amharic banner field', () => {
  assert.throws(
    () =>
      createWinnerAnnouncementBannerSpec({
        copyApproval: { approvedByStaffId: 'staff-1', approvedAt: new Date('2026-10-15T12:00:00.000Z') },
        predictionGameId: 'game-1',
        prizeWinnerId: 'winner-1',
        winners: [{ prizeWinnerId: 'winner-1', winnerName: 'Mekdes T.', predictedScore: '2 – 1' }],
        gameTitleAm: 'Matchday Challenge',
        homeTeamNameAm: 'አርሰናል',
        awayTeamNameAm: 'ቼልሲ',
        finalScore: '2 – 1',
        prizeTitleAm: 'የወሩ ሽልማት',
        sponsors: [],
      }),
    /gameTitleAm must contain reviewed Amharic text/,
  );
});

test('requires recorded staff approval before generation', () => {
  assert.throws(
    () =>
      createGamePromoBannerSpec({
        copyApproval: { approvedByStaffId: '', approvedAt: new Date('invalid') },
        predictionGameId: 'game-1',
        gameTitleAm: 'የጨዋታ ቀን',
        competitionNameAm: 'ፕሪሚየር ሊግ',
        homeTeamNameAm: 'አርሰናል',
        awayTeamNameAm: 'ቼልሲ',
        kickoffValueAm: 'ቅዳሜ፣ 12:30',
        predictionDeadlineValueAm: 'ቅዳሜ፣ 12:25',
        sponsors: [],
      }),
    /valid staff approval is required/,
  );
});
