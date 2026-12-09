import type { SponsorLevel } from '@kickoff/shared';

export const bannerDimensions = {
  gamePromo: { width: 1600, height: 640 },
  winnerAnnouncement: { width: 1080, height: 1350 },
} as const;

export const amharicBannerCopy = {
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
} as const;

const ethiopicCharacterPattern = /[\u1200-\u137f]/u;
const latinCharacterPattern = /[A-Za-z]/u;
const sponsorLevels = new Set<SponsorLevel>(['title', 'gold', 'silver']);

function assertReviewedAmharic(field: string, value: string): void {
  if (!ethiopicCharacterPattern.test(value) || latinCharacterPattern.test(value)) {
    throw new Error(`${field} must contain reviewed Amharic text and no Latin letters.`);
  }
}

function assertReviewedAmharicFields(fields: ReadonlyArray<readonly [string, string]>): void {
  for (const [field, value] of fields) assertReviewedAmharic(field, value);
}

export interface AmharicCopyApproval {
  approvedByStaffId: string;
  approvedAt: Date;
}

function assertCopyApproval(approval: AmharicCopyApproval): void {
  if (approval.approvedByStaffId.trim().length === 0 || Number.isNaN(approval.approvedAt.getTime())) {
    throw new Error('A valid staff approval is required before an Amharic banner can be generated.');
  }
}

export interface BannerSponsorBrand {
  sponsorId: string;
  name: string;
  level: SponsorLevel;
  logoUrl: string;
}

function snapshotSponsors(sponsors: readonly BannerSponsorBrand[]): BannerSponsorBrand[] {
  const seen = new Set<string>();
  return sponsors.map((sponsor) => {
    if (
      sponsor.sponsorId.trim().length === 0
      || sponsor.name.trim().length === 0
      || sponsor.logoUrl.trim().length === 0
      || !sponsorLevels.has(sponsor.level)
    ) {
      throw new Error('Every banner sponsor must have an identity, level, name and ready logo.');
    }
    if (seen.has(sponsor.sponsorId)) throw new Error('A sponsor cannot appear twice on one banner.');
    seen.add(sponsor.sponsorId);
    return { ...sponsor };
  });
}

export interface GamePromoBannerInput {
  copyApproval: AmharicCopyApproval;
  predictionGameId: string;
  gameTitleAm: string;
  competitionNameAm: string;
  homeTeamNameAm: string;
  awayTeamNameAm: string;
  kickoffValueAm: string;
  predictionDeadlineValueAm: string;
  sponsors: readonly BannerSponsorBrand[];
}

export interface WinnerAnnouncementBannerInput {
  copyApproval: AmharicCopyApproval;
  predictionGameId: string;
  prizeWinnerId: string | null;
  /** Kept exactly as entered by the winner/admin; never translated or transliterated. */
  winners: readonly {
    prizeWinnerId: string;
    winnerName: string;
    predictedScore: string;
  }[];
  gameTitleAm: string;
  homeTeamNameAm: string;
  awayTeamNameAm: string;
  homeTeamCrestUrl?: string | null;
  awayTeamCrestUrl?: string | null;
  finalScore: string;
  prizeTitleAm: string;
  sponsors: readonly BannerSponsorBrand[];
}

interface BannerRenderSpecBase {
  width: number;
  height: number;
  templateVersion: 'v3-am' | 'v4-am' | 'v5-am' | 'v6-am';
  copyVersion: 'am-ET-v1';
  locale: 'am-ET';
  fontFamily: 'Noto Sans Ethiopic';
  copyApprovedByStaffId: string;
  copyApprovedAt: string;
}

export interface GamePromoBannerSpec extends BannerRenderSpecBase {
  type: 'game_promo';
  payload: {
    predictionGameId: string;
    eyebrow: string;
    title: string;
    competitionName: string;
    homeTeamName: string;
    awayTeamName: string;
    kickoffLabel: string;
    kickoffValue: string;
    predictionDeadlineLabel: string;
    predictionDeadlineValue: string;
    callToAction: string;
    sponsorLabel: string | null;
    sponsors: BannerSponsorBrand[];
  };
}

export interface WinnerAnnouncementBannerSpec extends BannerRenderSpecBase {
  type: 'winner_announcement';
  payload: {
    predictionGameId: string;
    prizeWinnerId: string | null;
    eyebrow: string;
    congratulations: string;
    winnerLabel: string;
    noWinnerMessage: string | null;
    winners: {
      rank: number;
      prizeWinnerId: string;
      winnerName: string;
      predictedScore: string;
    }[];
    gameTitle: string;
    homeTeamName: string;
    awayTeamName: string;
    homeTeamCrestUrl: string | null;
    awayTeamCrestUrl: string | null;
    finalScoreLabel: string;
    finalScore: string;
    prizeLabel: string;
    prizeTitle: string;
    titleSponsorLabel: string | null;
    titleSponsor: BannerSponsorBrand | null;
    sponsorLabel: string | null;
    sponsors: BannerSponsorBrand[];
    motivation: string;
    callToAction: string;
  };
}

export type BannerRenderSpec = GamePromoBannerSpec | WinnerAnnouncementBannerSpec;

export function createGamePromoBannerSpec(input: GamePromoBannerInput): GamePromoBannerSpec {
  assertCopyApproval(input.copyApproval);
  assertReviewedAmharicFields([
    ['gameTitleAm', input.gameTitleAm],
    ['competitionNameAm', input.competitionNameAm],
    ['homeTeamNameAm', input.homeTeamNameAm],
    ['awayTeamNameAm', input.awayTeamNameAm],
    ['kickoffValueAm', input.kickoffValueAm],
    ['predictionDeadlineValueAm', input.predictionDeadlineValueAm],
  ]);
  const sponsors = snapshotSponsors(input.sponsors);

  return {
    type: 'game_promo',
    ...bannerDimensions.gamePromo,
    templateVersion: 'v3-am',
    copyVersion: 'am-ET-v1',
    locale: 'am-ET',
    fontFamily: 'Noto Sans Ethiopic',
    copyApprovedByStaffId: input.copyApproval.approvedByStaffId,
    copyApprovedAt: input.copyApproval.approvedAt.toISOString(),
    payload: {
      predictionGameId: input.predictionGameId,
      eyebrow: amharicBannerCopy.gamePromo.eyebrow,
      title: input.gameTitleAm,
      competitionName: input.competitionNameAm,
      homeTeamName: input.homeTeamNameAm,
      awayTeamName: input.awayTeamNameAm,
      kickoffLabel: amharicBannerCopy.gamePromo.kickoffLabel,
      kickoffValue: input.kickoffValueAm,
      predictionDeadlineLabel: amharicBannerCopy.gamePromo.predictionDeadlineLabel,
      predictionDeadlineValue: input.predictionDeadlineValueAm,
      callToAction: amharicBannerCopy.gamePromo.callToAction,
      sponsorLabel: sponsors.length > 0 ? amharicBannerCopy.gamePromo.sponsorLabel : null,
      sponsors,
    },
  };
}

export function createWinnerAnnouncementBannerSpec(
  input: WinnerAnnouncementBannerInput,
): WinnerAnnouncementBannerSpec {
  assertCopyApproval(input.copyApproval);
  if (input.winners.length > 5) {
    throw new Error('No more than five winner names can appear on one banner.');
  }
  if ((input.winners.length === 0) !== (input.prizeWinnerId === null)) {
    throw new Error('A winner identity is required exactly when the banner contains winners.');
  }
  if (input.winners.some((winner) => (
    winner.prizeWinnerId.trim().length === 0
    || winner.winnerName.trim().length === 0
    || winner.predictedScore.trim().length === 0
  ))) throw new Error('Every winner requires an identity, name and predicted score.');

  assertReviewedAmharicFields([
    ['gameTitleAm', input.gameTitleAm],
    ['homeTeamNameAm', input.homeTeamNameAm],
    ['awayTeamNameAm', input.awayTeamNameAm],
    ['prizeTitleAm', input.prizeTitleAm],
  ]);
  const sponsors = snapshotSponsors(input.sponsors);
  const hasWinners = input.winners.length > 0;

  return {
    type: 'winner_announcement',
    ...bannerDimensions.winnerAnnouncement,
    templateVersion: 'v6-am',
    copyVersion: 'am-ET-v1',
    locale: 'am-ET',
    fontFamily: 'Noto Sans Ethiopic',
    copyApprovedByStaffId: input.copyApproval.approvedByStaffId,
    copyApprovedAt: input.copyApproval.approvedAt.toISOString(),
    payload: {
      predictionGameId: input.predictionGameId,
      prizeWinnerId: input.prizeWinnerId,
      eyebrow: hasWinners
        ? amharicBannerCopy.winnerAnnouncement.eyebrow
        : amharicBannerCopy.winnerAnnouncement.noWinnerEyebrow,
      congratulations: hasWinners
        ? amharicBannerCopy.winnerAnnouncement.congratulations
        : amharicBannerCopy.winnerAnnouncement.noWinnerTitle,
      winnerLabel: hasWinners
        ? amharicBannerCopy.winnerAnnouncement.winnerLabel
        : amharicBannerCopy.winnerAnnouncement.noWinnerTitle,
      noWinnerMessage: hasWinners ? null : amharicBannerCopy.winnerAnnouncement.noWinnerMessage,
      winners: input.winners.map((winner, index) => ({
        rank: index + 1,
        prizeWinnerId: winner.prizeWinnerId,
        winnerName: winner.winnerName,
        predictedScore: winner.predictedScore,
      })),
      gameTitle: input.gameTitleAm,
      homeTeamName: input.homeTeamNameAm,
      awayTeamName: input.awayTeamNameAm,
      homeTeamCrestUrl: input.homeTeamCrestUrl?.trim() || null,
      awayTeamCrestUrl: input.awayTeamCrestUrl?.trim() || null,
      finalScoreLabel: amharicBannerCopy.winnerAnnouncement.finalScoreLabel,
      finalScore: input.finalScore,
      prizeLabel: amharicBannerCopy.winnerAnnouncement.prizeLabel,
      prizeTitle: input.prizeTitleAm,
      titleSponsorLabel: sponsors.some((sponsor) => sponsor.level === 'title')
        ? amharicBannerCopy.winnerAnnouncement.titleSponsorLabel
        : null,
      titleSponsor: sponsors.find((sponsor) => sponsor.level === 'title') ?? null,
      sponsorLabel: sponsors.length > 0 ? amharicBannerCopy.winnerAnnouncement.sponsorLabel : null,
      sponsors,
      motivation: amharicBannerCopy.winnerAnnouncement.motivation,
      callToAction: amharicBannerCopy.winnerAnnouncement.callToAction,
    },
  };
}
