import type {
  AdminFixtureSummary,
  AdminGameRecord,
  FixtureProviderStatus,
  AdminPrize,
  AdminPrizeWinner,
  AdminWinnerSelection,
  AdminPredictionGame,
  GameArchiveReadiness,
  PredictionGameStatus,
  SponsorCampaignPreview,
  SponsorCampaignRecord,
  SponsorLevel,
  SponsorPlacementKey,
  SponsorLogoRecord,
  SponsorClickAction,
  SponsorPaymentStatus,
  SponsorProfile,
  StaffAccount,
  VerifiedGameResult,
} from '@kickoff/shared';

interface ApiErrorBody {
  error?: {
    code?: string;
    message?: string;
  };
}

interface ListResponse<T> {
  data: T;
}

export interface CreateGameDraftPayload {
  matchId: string;
  title: string;
  titleAm: string;
  opensAt: string;
  predictionDeadlineAt: string;
  isFeatured: boolean;
}

export interface CreateManualFixturePayload {
  competition: { name: string; nameAm: string | null; country: string | null };
  homeTeam: { name: string; nameAm: string | null; crestUrl: string | null };
  awayTeam: { name: string; nameAm: string | null; crestUrl: string | null };
  kickoffAt: string;
}

export interface EditPublishedGamePayload {
  competitionName: string;
  competitionNameAm: string;
  homeTeamName: string;
  homeTeamNameAm: string;
  homeTeamCrestUrl: string | null;
  awayTeamName: string;
  awayTeamNameAm: string;
  awayTeamCrestUrl: string | null;
  kickoffAt: string;
}

export interface CreateSponsorPayload {
  name: string;
  displayNameAm: string;
  legalName: string;
  shortDescription: string;
  websiteUrl: string;
  primaryColor: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  promotionLevel: SponsorLevel;
  promotionClickAction: SponsorClickAction;
  promotionClickValue: string;
}

export interface AssignRegisteredSponsorPayload {
  sponsorId: string;
  predictionGameId: string;
  placement: SponsorPlacementKey;
}

export interface CreateSponsorCampaignPayload {
  sponsorId: string;
  predictionGameId: string;
  level: SponsorLevel;
  placement: SponsorPlacementKey;
  startsAt: string;
  endsAt: string;
  destinationUrl?: string;
  agreedPrice: number;
  currency: string;
  paymentStatus: SponsorPaymentStatus;
  clickAction: SponsorClickAction;
  clickValue: string;
}

export interface CreatePrizePayload {
  predictionGameId: string;
  sponsorId?: string | null;
  title: string;
  titleAm: string;
  description: string;
}

export interface BannerOperationRecord {
  id: string;
  type: 'game_promo' | 'winner_announcement';
  predictionGameId: string;
  prizeWinnerId: string | null;
  status: 'queued' | 'generating' | 'ready' | 'failed';
  publicUrl: string | null;
  processingAttempts: number;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TelegramSettingsRecord {
  chatId: string | null;
  username: string | null;
  enabled: boolean;
  botConfigured: boolean;
  botUsername: string | null;
}

export interface NotificationOperationRecord {
  id: string;
  staffDisplayName: string;
  type: 'game_published' | 'winner_selected' | 'banner_ready' | 'generation_failed';
  bannerId: string | null;
  status: 'pending' | 'sent' | 'failed';
  attempts: number;
  nextAttemptAt: string;
  sentAt: string | null;
  errorMessage: string | null;
  createdAt: string;
}

export class AdminApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'AdminApiError';
  }
}

const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/u, '');

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${apiBaseUrl}${path}`, {
    credentials: 'include',
    ...init,
    headers: {
      Accept: 'application/json',
      ...init?.headers,
    },
  });

  if (response.status === 204) return undefined as T;

  const body = await response.json().catch(() => null) as T | ApiErrorBody | null;
  if (!response.ok) {
    const error = body as ApiErrorBody | null;
    throw new AdminApiError(
      error?.error?.code ?? 'REQUEST_FAILED',
      error?.error?.message ?? 'The request could not be completed.',
      response.status,
    );
  }

  return body as T;
}

export async function fetchCurrentStaff(signal?: AbortSignal): Promise<StaffAccount> {
  const response = await requestJson<ListResponse<{ staff: StaffAccount }>>('/api/v1/auth/me', { signal });
  return response.data.staff;
}

export async function loginStaff(email: string, password: string): Promise<StaffAccount> {
  const response = await requestJson<ListResponse<{ staff: StaffAccount }>>('/api/v1/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  return response.data.staff;
}

export async function logoutStaff(): Promise<void> {
  await requestJson<void>('/api/v1/auth/logout', { method: 'POST' });
}

export async function fetchAdminGames(signal?: AbortSignal): Promise<AdminPredictionGame[]> {
  const response = await requestJson<ListResponse<{ games: AdminPredictionGame[] }>>(
    '/api/v1/admin/games?limit=100&offset=0',
    { signal },
  );
  return response.data.games;
}

export async function fetchAdminGameRecords(signal?: AbortSignal): Promise<AdminGameRecord[]> {
  const response = await requestJson<ListResponse<{ records: AdminGameRecord[] }>>(
    '/api/v1/admin/records?limit=100&offset=0',
    { signal },
  );
  return response.data.records;
}

export async function fetchAdminFixtures(signal?: AbortSignal): Promise<AdminFixtureSummary[]> {
  const response = await requestJson<ListResponse<{ fixtures: AdminFixtureSummary[] }>>(
    '/api/v1/admin/fixtures?limit=100&offset=0',
    { signal },
  );
  return response.data.fixtures;
}

export async function uploadTeamLogo(file: File): Promise<string> {
  const response = await requestJson<ListResponse<{ logoUrl: string }>>(
    '/api/v1/admin/fixtures/team-logo-upload',
    { method: 'POST', headers: { 'Content-Type': file.type }, body: file },
  );
  return response.data.logoUrl;
}

export async function createManualFixture(payload: CreateManualFixturePayload): Promise<AdminFixtureSummary> {
  const response = await requestJson<ListResponse<{ fixture: AdminFixtureSummary }>>('/api/v1/admin/fixtures', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return response.data.fixture;
}

export async function fetchFixtureProviderStatus(signal?: AbortSignal): Promise<FixtureProviderStatus> {
  const response = await requestJson<ListResponse<{ provider: FixtureProviderStatus }>>(
    '/api/v1/admin/fixtures/provider-status',
    { signal },
  );
  return response.data.provider;
}

export async function syncProviderFixtures(): Promise<{ fixturesSeen: number; syncedAt: string }> {
  const response = await requestJson<ListResponse<{ fixturesSeen: number; syncedAt: string }>>(
    '/api/v1/admin/fixtures/sync',
    { method: 'POST' },
  );
  return response.data;
}

export async function createGameDraft(payload: CreateGameDraftPayload): Promise<AdminPredictionGame> {
  const response = await requestJson<ListResponse<{ game: AdminPredictionGame }>>('/api/v1/admin/games', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return response.data.game;
}

export async function publishGame(gameId: string, winnerLimit: number): Promise<AdminPredictionGame> {
  const response = await requestJson<ListResponse<{ game: AdminPredictionGame }>>(
    `/api/v1/admin/games/${gameId}/publish`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirmAmharicReview: true, winnerLimit }),
    },
  );
  return response.data.game;
}

export async function lockGame(gameId: string): Promise<AdminPredictionGame> {
  const response = await requestJson<ListResponse<{ game: AdminPredictionGame }>>(
    `/api/v1/admin/games/${gameId}/lock`,
    { method: 'POST' },
  );
  return response.data.game;
}

export async function editPublishedGame(gameId: string, payload: EditPublishedGamePayload): Promise<AdminPredictionGame> {
  const response = await requestJson<ListResponse<{ game: AdminPredictionGame }>>(
    `/api/v1/admin/games/${gameId}/published-details`,
    { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) },
  );
  return response.data.game;
}

export async function deactivateGame(gameId: string): Promise<AdminPredictionGame> {
  const response = await requestJson<ListResponse<{ game: AdminPredictionGame }>>(
    `/api/v1/admin/games/${gameId}/cancel`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reason: 'Deactivated by the administrator.' }) },
  );
  return response.data.game;
}

export async function deleteGame(gameId: string): Promise<void> {
  await requestJson<void>(`/api/v1/admin/games/${gameId}`, { method: 'DELETE' });
}

export async function fetchGameArchiveReadiness(
  gameId: string,
  signal?: AbortSignal,
): Promise<GameArchiveReadiness> {
  const response = await requestJson<ListResponse<{ readiness: GameArchiveReadiness }>>(
    `/api/v1/admin/games/${gameId}/archive-readiness`,
    { signal },
  );
  return response.data.readiness;
}

export async function archiveCompletedGame(gameId: string): Promise<void> {
  await requestJson<void>(`/api/v1/admin/games/${gameId}/archive`, { method: 'POST' });
}

export async function fetchVerifiedGameResult(gameId: string, signal?: AbortSignal): Promise<VerifiedGameResult | null> {
  const response = await requestJson<ListResponse<{ result: VerifiedGameResult | null }>>(
    `/api/v1/admin/games/${gameId}/result`,
    { signal },
  );
  return response.data.result;
}

export async function verifyGameResult(gameId: string, homeScore: number, awayScore: number): Promise<VerifiedGameResult> {
  const response = await requestJson<ListResponse<{ result: VerifiedGameResult }>>(
    `/api/v1/admin/games/${gameId}/result/verify`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ homeScore, awayScore }),
    },
  );
  return response.data.result;
}

export async function fetchPrizes(predictionGameId: string, signal?: AbortSignal): Promise<AdminPrize[]> {
  const response = await requestJson<ListResponse<{ prizes: AdminPrize[] }>>(
    `/api/v1/admin/prizes?predictionGameId=${encodeURIComponent(predictionGameId)}&limit=100&offset=0`,
    { signal },
  );
  return response.data.prizes;
}

export async function createPrize(payload: CreatePrizePayload): Promise<AdminPrize> {
  const response = await requestJson<ListResponse<{ prize: AdminPrize }>>('/api/v1/admin/prizes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return response.data.prize;
}

export async function activatePrize(prizeId: string): Promise<AdminPrize> {
  const response = await requestJson<ListResponse<{ prize: AdminPrize }>>(
    `/api/v1/admin/prizes/${prizeId}/activate`,
    { method: 'POST' },
  );
  return response.data.prize;
}

export async function selectPrizeWinner(prizeId: string): Promise<AdminWinnerSelection> {
  const response = await requestJson<ListResponse<{ selection: AdminWinnerSelection }>>(
    `/api/v1/admin/prizes/${prizeId}/select-winner`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirmAmharicReview: true }),
    },
  );
  return response.data.selection;
}

export async function sharePrizeWinnerToTelegram(winnerId: string): Promise<AdminPrizeWinner> {
  const response = await requestJson<ListResponse<{ winner: AdminPrizeWinner }>>(
    `/api/v1/admin/prize-winners/${winnerId}/share-telegram`,
    { method: 'POST' },
  );
  return response.data.winner;
}

export async function shareNoWinnerToTelegram(prizeId: string): Promise<void> {
  await requestJson(
    `/api/v1/admin/prizes/${prizeId}/share-no-winner-telegram`,
    { method: 'POST' },
  );
}

export async function fetchBannerOperations(signal?: AbortSignal): Promise<BannerOperationRecord[]> {
  const response = await requestJson<ListResponse<{ banners: BannerOperationRecord[] }>>(
    '/api/v1/admin/operations/banners?limit=100&offset=0',
    { signal },
  );
  return response.data.banners;
}

export async function retryBannerOperation(bannerId: string): Promise<void> {
  await requestJson(`/api/v1/admin/operations/banners/${bannerId}/retry`, { method: 'POST' });
}

export async function fetchTelegramSettings(signal?: AbortSignal): Promise<TelegramSettingsRecord> {
  const response = await requestJson<ListResponse<{ settings: TelegramSettingsRecord }>>(
    '/api/v1/admin/telegram-settings',
    { signal },
  );
  return response.data.settings;
}

export async function connectTelegramUsername(username: string): Promise<TelegramSettingsRecord> {
  const response = await requestJson<ListResponse<{ settings: TelegramSettingsRecord }>>(
    '/api/v1/admin/telegram-settings/connect',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username }),
    },
  );
  return response.data.settings;
}

export async function configureTelegramBot(input: {
  botUsername: string;
  botToken: string;
}): Promise<TelegramSettingsRecord> {
  const response = await requestJson<ListResponse<{ settings: TelegramSettingsRecord }>>(
    '/api/v1/admin/telegram-settings/bot',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    },
  );
  return response.data.settings;
}

export async function disconnectTelegram(): Promise<TelegramSettingsRecord> {
  const response = await requestJson<ListResponse<{ settings: TelegramSettingsRecord }>>(
    '/api/v1/admin/telegram-settings',
    { method: 'DELETE' },
  );
  return response.data.settings;
}

export async function queueTelegramTest(): Promise<void> {
  await requestJson('/api/v1/admin/telegram-settings/test', { method: 'POST' });
}

export async function fetchNotificationOperations(signal?: AbortSignal): Promise<NotificationOperationRecord[]> {
  const response = await requestJson<ListResponse<{ notifications: NotificationOperationRecord[] }>>(
    '/api/v1/admin/operations/notifications?limit=100&offset=0',
    { signal },
  );
  return response.data.notifications;
}

export async function retryNotificationOperation(notificationId: string): Promise<void> {
  await requestJson(`/api/v1/admin/operations/notifications/${notificationId}/retry`, { method: 'POST' });
}

export async function fetchSponsors(signal?: AbortSignal): Promise<SponsorProfile[]> {
  const response = await requestJson<ListResponse<{ sponsors: SponsorProfile[] }>>(
    '/api/v1/admin/sponsors?limit=100&offset=0',
    { signal },
  );
  return response.data.sponsors;
}

export async function createSponsor(payload: CreateSponsorPayload): Promise<SponsorProfile> {
  const response = await requestJson<ListResponse<{ sponsor: SponsorProfile }>>('/api/v1/admin/sponsors', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return response.data.sponsor;
}

export async function fetchSponsorLogo(sponsorId: string, signal?: AbortSignal): Promise<SponsorLogoRecord | null> {
  const response = await requestJson<ListResponse<{ logo: SponsorLogoRecord | null }>>(
    `/api/v1/admin/sponsors/${sponsorId}/logo`,
    { signal },
  );
  return response.data.logo;
}

export async function uploadSponsorLogo(sponsorId: string, file: File): Promise<SponsorLogoRecord> {
  const response = await requestJson<ListResponse<{ logo: SponsorLogoRecord }>>(
    `/api/v1/admin/sponsors/${sponsorId}/logo-upload`,
    {
      method: 'POST',
      headers: { 'Content-Type': file.type },
      body: file,
    },
  );
  return response.data.logo;
}

export async function uploadSponsorCampaignCreative(campaignId: string, file: File): Promise<SponsorCampaignRecord> {
  const response = await requestJson<ListResponse<{ campaign: SponsorCampaignRecord }>>(
    `/api/v1/admin/sponsor-campaigns/${campaignId}/creative-upload`,
    {
      method: 'POST',
      headers: { 'Content-Type': file.type },
      body: file,
    },
  );
  return response.data.campaign;
}

export async function uploadSponsorPromotionCreative(sponsorId: string, file: File): Promise<SponsorProfile> {
  const response = await requestJson<ListResponse<{ sponsor: SponsorProfile }>>(
    `/api/v1/admin/sponsors/${sponsorId}/promotion-artwork-upload`,
    {
      method: 'POST',
      headers: { 'Content-Type': file.type },
      body: file,
    },
  );
  return response.data.sponsor;
}

export async function fetchSponsorCampaigns(signal?: AbortSignal): Promise<SponsorCampaignRecord[]> {
  const response = await requestJson<ListResponse<{ campaigns: SponsorCampaignRecord[] }>>(
    '/api/v1/admin/sponsor-campaigns?limit=100&offset=0',
    { signal },
  );
  return response.data.campaigns;
}

export async function createSponsorCampaign(payload: CreateSponsorCampaignPayload): Promise<SponsorCampaignRecord> {
  const response = await requestJson<ListResponse<{ campaign: SponsorCampaignRecord }>>(
    '/api/v1/admin/sponsor-campaigns',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
  );
  return response.data.campaign;
}

export async function assignRegisteredSponsor(payload: AssignRegisteredSponsorPayload): Promise<SponsorCampaignRecord> {
  const response = await requestJson<ListResponse<{ campaign: SponsorCampaignRecord }>>(
    '/api/v1/admin/sponsor-assignments',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
  );
  return response.data.campaign;
}

export async function fetchSponsorCampaignPreview(
  campaignId: string,
  signal?: AbortSignal,
): Promise<SponsorCampaignPreview> {
  const response = await requestJson<ListResponse<{ preview: SponsorCampaignPreview }>>(
    `/api/v1/admin/sponsor-campaigns/${campaignId}/preview`,
    { signal },
  );
  return response.data.preview;
}

export async function activateSponsorCampaign(campaignId: string): Promise<SponsorCampaignRecord> {
  const response = await requestJson<ListResponse<{ campaign: SponsorCampaignRecord }>>(
    `/api/v1/admin/sponsor-campaigns/${campaignId}/activate`,
    { method: 'POST' },
  );
  return response.data.campaign;
}

export async function markSponsorCampaignPaid(campaignId: string): Promise<SponsorCampaignRecord> {
  const response = await requestJson<ListResponse<{ campaign: SponsorCampaignRecord }>>(
    `/api/v1/admin/sponsor-campaigns/${campaignId}/mark-paid`,
    { method: 'POST' },
  );
  return response.data.campaign;
}

export function statusOrder(status: PredictionGameStatus): number {
  return { published: 0, draft: 1, locked: 2, completed: 3, cancelled: 4 }[status];
}
