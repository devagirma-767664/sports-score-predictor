import type { AdminPredictionGame, PublicPredictionGame } from '@kickoff/shared';

const previewGamesStorageKey = 'all-sport:preview-games:v1';
const publicGamesChangedStorageKey = 'all-sport:public-games-changed:v1';
const publicGamesChangedEvent = 'all-sport:public-games-changed';

function isAdminGame(value: unknown): value is AdminPredictionGame {
  if (!value || typeof value !== 'object') return false;
  const game = value as Partial<AdminPredictionGame>;
  return typeof game.id === 'string'
    && typeof game.title === 'string'
    && typeof game.status === 'string'
    && typeof game.predictionDeadlineAt === 'string'
    && Boolean(game.match)
    && typeof game.match?.kickoffAt === 'string';
}

export function loadPreviewAdminGames(fallback: AdminPredictionGame[]): AdminPredictionGame[] {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(previewGamesStorageKey) ?? 'null') as unknown;
    return Array.isArray(parsed) && parsed.every(isAdminGame)
      ? parsed.map((game) => ({ ...game, winnerLimit: game.winnerLimit ?? 1 }))
      : fallback;
  } catch {
    return fallback;
  }
}

export function loadPreviewPublicGames(fallback: PublicPredictionGame[]): PublicPredictionGame[] {
  const stored = loadPreviewAdminGames([]);
  if (stored.length === 0) return fallback;

  return stored
    .filter((game) => game.status === 'published' || game.status === 'locked')
    .map((game): PublicPredictionGame => ({
      id: game.id,
      title: game.title,
      titleAm: game.titleAm,
      status: game.status === 'published' && Date.now() >= Date.parse(game.predictionDeadlineAt)
        ? 'locked'
        : game.status as 'published' | 'locked',
      opensAt: game.opensAt,
      predictionDeadlineAt: game.predictionDeadlineAt,
      isFeatured: game.isFeatured,
      promotionBannerUrl: null,
      match: game.match,
    }));
}

export function notifyPublicGamesChanged(): void {
  const detail = String(Date.now());
  window.localStorage.setItem(publicGamesChangedStorageKey, detail);
  window.dispatchEvent(new CustomEvent(publicGamesChangedEvent, { detail }));
}

export function savePreviewAdminGames(games: AdminPredictionGame[]): void {
  window.localStorage.setItem(previewGamesStorageKey, JSON.stringify(games));
  notifyPublicGamesChanged();
}

export function subscribeToPublicGameChanges(listener: () => void): () => void {
  const handleStorage = (event: StorageEvent) => {
    if (event.key === previewGamesStorageKey || event.key === publicGamesChangedStorageKey) listener();
  };
  const handleLocalChange = () => listener();

  window.addEventListener('storage', handleStorage);
  window.addEventListener(publicGamesChangedEvent, handleLocalChange);
  return () => {
    window.removeEventListener('storage', handleStorage);
    window.removeEventListener(publicGamesChangedEvent, handleLocalChange);
  };
}
