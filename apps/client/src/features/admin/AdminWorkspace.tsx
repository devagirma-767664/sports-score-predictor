import type { AdminFixtureSummary, AdminGameRecord, AdminPredictionGame, StaffAccount } from '@kickoff/shared';
import { useCallback, useEffect, useState } from 'react';
import { LanguageSwitcher, useI18n } from '../../i18n';
import {
  loadPreviewAdminGames,
  notifyPublicGamesChanged,
  savePreviewAdminGames,
} from '../../lib/public-game-sync';
import {
  createGameDraft,
  createManualFixture,
  deactivateGame,
  deleteGame,
  editPublishedGame,
  fetchAdminFixtures,
  fetchAdminGameRecords,
  fetchAdminGames,
  publishGame,
  statusOrder,
  type CreateGameDraftPayload,
  uploadTeamLogo,
} from './admin.api';
import { adminText } from './admin.copy';
import { previewAdminGames, previewFixtures } from './admin.preview';
import { DashboardPage } from './DashboardPage';
import { GamesPage, type ManualGameEditPayload, type ManualGamePublishPayload } from './GamesPage';
import { previewGameRecords } from './record.preview';
import { RecordsPage } from './RecordsPage';
import { SponsorPage } from './SponsorPage';
import { TelegramPage } from './TelegramPage';

type AdminSection = 'dashboard' | 'games' | 'sponsors' | 'records' | 'telegram';

interface AdminWorkspaceProps {
  staff: StaffAccount;
  preview: boolean;
  onLogout: () => Promise<void>;
}

function sectionFromPath(): AdminSection {
  if (
    window.location.pathname.startsWith('/admin/winners')
    || window.location.pathname.startsWith('/admin/reports')
  ) {
    window.history.replaceState({}, '', `/admin${window.location.search}`);
    return 'dashboard';
  }
  if (window.location.pathname.startsWith('/admin/telegram')) return 'telegram';
  if (window.location.pathname.startsWith('/admin/records')) return 'records';
  if (window.location.pathname.startsWith('/admin/sponsors')) return 'sponsors';
  return window.location.pathname.startsWith('/admin/games') ? 'games' : 'dashboard';
}

export function AdminWorkspace({ staff, preview, onLogout }: AdminWorkspaceProps) {
  const { locale } = useI18n();
  const text = (key: Parameters<typeof adminText>[1]) => adminText(locale, key);
  const [section, setSection] = useState<AdminSection>(sectionFromPath);
  const [menuOpen, setMenuOpen] = useState(false);
  const [games, setGames] = useState<AdminPredictionGame[]>([]);
  const [records, setRecords] = useState<AdminGameRecord[]>([]);
  const [fixtures, setFixtures] = useState<AdminFixtureSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyGameId, setBusyGameId] = useState<string | null>(null);

  const loadData = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      if (preview) {
        setGames(loadPreviewAdminGames(previewAdminGames));
        setFixtures(previewFixtures);
        setRecords(previewGameRecords);
      } else {
        const [nextGames, nextFixtures, nextRecords] = await Promise.all([
          fetchAdminGames(signal),
          fetchAdminFixtures(signal),
          fetchAdminGameRecords(signal),
        ]);
        setGames(nextGames.sort((left, right) => statusOrder(left.status) - statusOrder(right.status)));
        setFixtures(nextFixtures);
        setRecords(nextRecords);
      }
    } catch (caught) {
      if ((caught as Error).name !== 'AbortError') setError(text('loadError'));
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [preview, locale]);

  useEffect(() => {
    const controller = new AbortController();
    void loadData(controller.signal);
    return () => controller.abort();
  }, [loadData]);

  useEffect(() => {
    const handlePopState = () => setSection(sectionFromPath());
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    if (preview && !loading) savePreviewAdminGames(games);
  }, [games, loading, preview]);

  function navigate(next: AdminSection, gameId?: string) {
    const queryParams = new URLSearchParams();
    if (preview) queryParams.set('preview', '1');
    if (gameId) queryParams.set('gameId', gameId);
    const query = queryParams.size > 0 ? `?${queryParams.toString()}` : '';
    const path = next === 'dashboard' ? '/admin' : `/admin/${next}`;
    window.history.pushState({}, '', `${path}${query}`);
    setSection(next);
    setMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function replaceGame(updated: AdminPredictionGame) {
    setGames((current) => current.map((game) => game.id === updated.id ? updated : game));
  }

  async function handlePublish(gameId: string, winnerLimit: number) {
    setBusyGameId(gameId);
    try {
      if (preview) {
        const current = games.find((game) => game.id === gameId);
        if (!current) throw new Error('Game not found.');
        replaceGame({
          ...current,
          status: 'published',
          winnerLimit,
          publishedAt: new Date().toISOString(),
          amharicCopyReviewedAt: new Date().toISOString(),
          automation: { enabled: false, status: 'manual', lastCheckedAt: null, nextCheckAt: null, error: null },
        });
      } else {
        replaceGame(await publishGame(gameId, winnerLimit));
        notifyPublicGamesChanged();
      }
    } finally {
      setBusyGameId(null);
    }
  }

  async function handleCreateAndPublish(payload: ManualGamePublishPayload) {
    setBusyGameId('creating');
    try {
      const now = new Date().toISOString();
      const competitionCountry = payload.competition === 'Premier League'
        ? 'England'
        : payload.competition === 'LaLiga' ? 'Spain' : 'Europe';
      let fixture: AdminFixtureSummary;
      if (preview) {
        const [homeLogo, awayLogo] = await Promise.all([fileDataUrl(payload.homeLogo), fileDataUrl(payload.awayLogo)]);
        fixture = {
          id: crypto.randomUUID(), providerId: null, providerStatus: null, providerLastSyncedAt: null,
          competition: { id: crypto.randomUUID(), name: payload.competition, nameAm: payload.competitionAm, country: competitionCountry, code: null },
          homeTeam: { id: crypto.randomUUID(), name: payload.homeTeam, nameAm: payload.homeTeamAm, crestUrl: homeLogo },
          awayTeam: { id: crypto.randomUUID(), name: payload.awayTeam, nameAm: payload.awayTeamAm, crestUrl: awayLogo },
          kickoffAt: payload.kickoffAt, status: 'scheduled', officialHomeScore: null, officialAwayScore: null, createdAt: now,
        };
      } else {
        const [homeLogo, awayLogo] = await Promise.all([uploadTeamLogo(payload.homeLogo), uploadTeamLogo(payload.awayLogo)]);
        fixture = await createManualFixture({
          competition: { name: payload.competition, nameAm: payload.competitionAm, country: competitionCountry },
          homeTeam: { name: payload.homeTeam, nameAm: payload.homeTeamAm, crestUrl: homeLogo },
          awayTeam: { name: payload.awayTeam, nameAm: payload.awayTeamAm, crestUrl: awayLogo },
          kickoffAt: payload.kickoffAt,
        });
      }
      const draftPayload: CreateGameDraftPayload = {
        matchId: fixture.id,
        title: `${payload.homeTeam} vs ${payload.awayTeam} Score Challenge`,
        titleAm: `${payload.homeTeamAm} ከ ${payload.awayTeamAm} የውጤት ግምት`,
        opensAt: now,
        predictionDeadlineAt: payload.kickoffAt,
        isFeatured: true,
      };
      let draftGame: AdminPredictionGame;
      if (preview) {
        draftGame = {
          id: crypto.randomUUID(), title: draftPayload.title, titleAm: draftPayload.titleAm,
          status: 'draft', opensAt: now, predictionDeadlineAt: payload.kickoffAt, isFeatured: true, winnerLimit: 1,
          publishedAt: null, amharicCopyReviewedAt: null, createdAt: now, updatedAt: now,
          automation: { enabled: false, status: 'manual', lastCheckedAt: null, nextCheckAt: null, error: null },
          match: { id: fixture.id, providerId: null, providerStatus: null, providerLastSyncedAt: null,
            competitionName: fixture.competition.name, competitionNameAm: fixture.competition.nameAm,
            competitionCode: fixture.competition.code, homeTeam: fixture.homeTeam, awayTeam: fixture.awayTeam,
            kickoffAt: fixture.kickoffAt, status: fixture.status },
        };
      } else {
        draftGame = await createGameDraft(draftPayload);
      }
      setFixtures((current) => [fixture, ...current]);
      setGames((current) => [draftGame, ...current]);
      navigate('sponsors', draftGame.id);
    } finally { setBusyGameId(null); }
  }

  async function handleEditGame(gameId: string, payload: ManualGameEditPayload) {
    setBusyGameId(gameId);
    try {
      const current = games.find((game) => game.id === gameId);
      if (!current) throw new Error('Game not found.');
      const [homeLogoUrl, awayLogoUrl] = await Promise.all([
        payload.homeLogo ? (preview ? fileDataUrl(payload.homeLogo) : uploadTeamLogo(payload.homeLogo)) : Promise.resolve(payload.homeLogoUrl),
        payload.awayLogo ? (preview ? fileDataUrl(payload.awayLogo) : uploadTeamLogo(payload.awayLogo)) : Promise.resolve(payload.awayLogoUrl),
      ]);
      if (preview) {
        replaceGame({
          ...current,
          title: `${payload.homeTeam} vs ${payload.awayTeam} Score Challenge`,
          titleAm: `${payload.homeTeamAm} ከ ${payload.awayTeamAm} የውጤት ግምት`,
          predictionDeadlineAt: payload.kickoffAt,
          updatedAt: new Date().toISOString(),
          match: {
            ...current.match,
            competitionName: payload.competition,
            competitionNameAm: payload.competitionAm,
            kickoffAt: payload.kickoffAt,
            homeTeam: { ...current.match.homeTeam, name: payload.homeTeam, nameAm: payload.homeTeamAm, crestUrl: homeLogoUrl },
            awayTeam: { ...current.match.awayTeam, name: payload.awayTeam, nameAm: payload.awayTeamAm, crestUrl: awayLogoUrl },
          },
        });
      } else {
        replaceGame(await editPublishedGame(gameId, {
          competitionName: payload.competition,
          competitionNameAm: payload.competitionAm,
          homeTeamName: payload.homeTeam,
          homeTeamNameAm: payload.homeTeamAm,
          homeTeamCrestUrl: homeLogoUrl,
          awayTeamName: payload.awayTeam,
          awayTeamNameAm: payload.awayTeamAm,
          awayTeamCrestUrl: awayLogoUrl,
          kickoffAt: payload.kickoffAt,
        }));
        notifyPublicGamesChanged();
      }
    } finally { setBusyGameId(null); }
  }

  async function handleDeactivateGame(gameId: string) {
    setBusyGameId(gameId);
    try {
      if (preview) {
        const current = games.find((game) => game.id === gameId);
        if (!current) throw new Error('Game not found.');
        replaceGame({ ...current, status: 'cancelled', updatedAt: new Date().toISOString() });
      } else {
        replaceGame(await deactivateGame(gameId));
        notifyPublicGamesChanged();
      }
    } finally { setBusyGameId(null); }
  }

  async function handleDeleteGame(gameId: string) {
    setBusyGameId(gameId);
    try {
      if (!preview) await deleteGame(gameId);
      setGames((current) => current.filter((game) => game.id !== gameId));
      if (!preview) notifyPublicGamesChanged();
    } finally { setBusyGameId(null); }
  }

  function handleGameArchived(record: AdminGameRecord) {
    setGames((current) => current.filter((game) => game.id !== record.gameId));
    setRecords((current) => [record, ...current.filter((item) => item.gameId !== record.gameId)]);
  }

  const roleLabel = staff.role === 'admin' ? text('roleAdmin') : text('roleModerator');

  return (
    <div className="admin-workspace">
      <aside className={`admin-sidebar${menuOpen ? ' is-open' : ''}`}>
        <div className="admin-sidebar__brand">
          <a href={preview ? '/?preview=1' : '/'} aria-label="all sport"><img src="/assets/all-sport-logo.webp" alt="all sport" /></a>
          <button type="button" onClick={() => setMenuOpen(false)} aria-label={text('closeMenu')}>×</button>
        </div>
        <div className="admin-sidebar__label">{text('adminArea')}</div>
        <nav className="admin-nav" aria-label={text('adminArea')}>
          <button type="button" className={section === 'dashboard' ? 'is-active' : ''} onClick={() => navigate('dashboard')}>
            <span aria-hidden="true">◫</span><strong>{text('dashboard')}</strong>
          </button>
          <button type="button" className={section === 'games' ? 'is-active' : ''} onClick={() => navigate('games')}>
            <span aria-hidden="true">⚽</span><strong>{text('games')}</strong>
          </button>
          <button type="button" className={section === 'sponsors' ? 'is-active' : ''} onClick={() => navigate('sponsors')}>
            <span aria-hidden="true">◎</span><strong>{text('sponsors')}</strong>
          </button>
          <button type="button" className={section === 'records' ? 'is-active' : ''} onClick={() => navigate('records')}>
            <span aria-hidden="true">▤</span><strong>{text('records')}</strong>
          </button>
          <button type="button" className={section === 'telegram' ? 'is-active' : ''} onClick={() => navigate('telegram')}>
            <span aria-hidden="true">➤</span><strong>{text('telegram')}</strong>
          </button>
        </nav>
        <p className="admin-nav-hint">{text('navHint')}</p>
        <div className="admin-user-card">
          <span>{staff.displayName.slice(0, 1).toLocaleUpperCase()}</span>
          <div><strong>{staff.displayName}</strong><small>{roleLabel}</small></div>
          <button type="button" onClick={() => void onLogout()} aria-label={text('signOut')}>↗</button>
        </div>
      </aside>
      {menuOpen ? <button className="admin-sidebar-scrim" type="button" onClick={() => setMenuOpen(false)} aria-label={text('closeMenu')} /> : null}

      <div className="admin-main">
        <header className="admin-topbar">
          <button className="admin-menu-button" type="button" onClick={() => setMenuOpen(true)} aria-label={text('menu')}>☰</button>
          <div><strong>{text(section)}</strong><span>{text('privateArea')}</span></div>
          <LanguageSwitcher />
        </header>
        <main className="admin-content">
          {section === 'dashboard' ? (
            <DashboardPage games={games} fixtures={fixtures} preview={preview} onOpenGames={() => navigate('games')} />
          ) : section === 'games' ? (
            <GamesPage
              games={games}
              staff={staff}
              loading={loading}
              error={error}
              busyGameId={busyGameId}
              preview={preview}
              onRefresh={() => void loadData()}
              onCreateAndPublish={handleCreateAndPublish}
              onPublishDraft={handlePublish}
              onManageSponsors={(gameId) => navigate('sponsors', gameId)}
              onGameCompleted={(gameId) => {
                setGames((current) => current.map((game) => game.id === gameId ? {
                  ...game, status: 'completed', match: { ...game.match, status: 'final' }, updatedAt: new Date().toISOString(),
                } : game));
                if (!preview) notifyPublicGamesChanged();
              }}
              onGameArchived={handleGameArchived}
              onEdit={handleEditGame}
              onDeactivate={handleDeactivateGame}
              onDelete={handleDeleteGame}
            />
          ) : section === 'sponsors' ? (
            <SponsorPage games={games} staff={staff} preview={preview} />
          ) : section === 'records' ? (
            <RecordsPage records={records} />
          ) : (
            <TelegramPage staff={staff} games={games} preview={preview} />
          )}
        </main>
      </div>
    </div>
  );
}

function fileDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener('load', () => resolve(String(reader.result)));
    reader.addEventListener('error', () => reject(reader.error ?? new Error('The logo could not be read.')));
    reader.readAsDataURL(file);
  });
}
