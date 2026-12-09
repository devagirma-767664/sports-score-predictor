import type {
  PublicPredictionGame,
  PublicSponsorPlacementKey,
  SponsorPlacementResponse,
} from '@kickoff/shared';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { SponsorPlacement } from '../../components/sponsors/SponsorPlacement';
import { useI18n } from '../../i18n';
import { isDemoModeEnabled } from '../../lib/demo-mode';
import {
  loadPreviewPublicGames,
  subscribeToPublicGameChanges,
} from '../../lib/public-game-sync';
import { MatchHero } from './MatchHero';
import { PredictionForm } from './PredictionForm';
import { PublicFooter } from './PublicFooter';
import { SiteHeader } from './SiteHeader';
import { previewGame, previewPlacement } from './preview-data';
import { fetchPublicGames, fetchSponsorPlacement } from './public-game.api';

const placementKeys = [
  'home_hero',
  'partner_rail',
  'how_it_works_rail',
  'partner_strip',
  'match_native_card',
  'prize_sponsor',
] as const satisfies readonly PublicSponsorPlacementKey[];

type PlacementMap = Partial<Record<PublicSponsorPlacementKey, SponsorPlacementResponse>>;

function createPreviewPlacements(): PlacementMap {
  return Object.fromEntries(placementKeys.map((key) => [key, previewPlacement(key)]));
}

function emptyPlacement(placement: PublicSponsorPlacementKey): SponsorPlacementResponse {
  return { placement, items: [] };
}

function MatchSelector({
  games,
  selectedId,
  onSelect,
}: {
  games: PublicPredictionGame[];
  selectedId: string;
  onSelect: (gameId: string) => void;
}) {
  const { locale, t } = useI18n();
  if (games.length < 2) return null;

  return (
    <nav className="game-selector" aria-label={t('game.chooseMatch')}>
      {games.map((game) => (
        <button
          type="button"
          key={game.id}
          className={game.id === selectedId ? 'is-selected' : undefined}
          aria-current={game.id === selectedId ? 'true' : undefined}
          onClick={() => onSelect(game.id)}
        >
          <span>{locale === 'am' && game.match.competitionNameAm
            ? game.match.competitionNameAm
            : game.match.competitionName}</span>
          <strong>{locale === 'am' && game.titleAm ? game.titleAm : game.title}</strong>
        </button>
      ))}
    </nav>
  );
}

function LoadingPage() {
  const { t } = useI18n();
  return (
    <div className="public-page">
      <SiteHeader />
      <main className="loading-state" aria-live="polite">
        <span className="ball-loader" aria-hidden="true" />
        <h1>{t('page.loadingTitle')}</h1>
        <p>{t('page.loadingMessage')}</p>
      </main>
    </div>
  );
}

function EmptyPage({ failed, onRetry }: { failed: boolean; onRetry: () => void }) {
  const { t } = useI18n();
  return (
    <div className="public-page">
      <SiteHeader />
      <main className="empty-state">
        <span className="empty-illustration" aria-hidden="true">90′</span>
        <p className="section-kicker">{t(failed ? 'page.errorKicker' : 'page.emptyKicker')}</p>
        <h1>{t(failed ? 'page.errorTitle' : 'page.emptyTitle')}</h1>
        <p>{t(failed ? 'page.errorMessage' : 'page.emptyMessage')}</p>
        {failed && <button type="button" onClick={onRetry}>{t('page.retry')}</button>}
      </main>
    </div>
  );
}

export function PublicHomePage() {
  const { t } = useI18n();
  const previewMode = isDemoModeEnabled();
  const initialPreviewGames = useMemo(
    () => previewMode ? loadPreviewPublicGames([previewGame]) : [],
    [previewMode],
  );
  const [games, setGames] = useState<PublicPredictionGame[]>(initialPreviewGames);
  const [selectedId, setSelectedId] = useState(
    initialPreviewGames.find((game) => game.isFeatured)?.id ?? initialPreviewGames[0]?.id ?? '',
  );
  const [placements, setPlacements] = useState<PlacementMap>(() => previewMode
    ? createPreviewPlacements()
    : {});
  const [usingPreviewData, setUsingPreviewData] = useState(previewMode);
  const [loading, setLoading] = useState(!previewMode);
  const [failed, setFailed] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  const adoptGames = useCallback((nextGames: PublicPredictionGame[]) => {
    setGames(nextGames);
    setSelectedId((current) => {
      if (nextGames.some((game) => game.id === current)) return current;
      return nextGames.find((game) => game.isFeatured)?.id ?? nextGames[0]?.id ?? '';
    });
  }, []);

  const refreshGames = useCallback(async (signal?: AbortSignal, showLoading = false) => {
    if (previewMode) {
      setUsingPreviewData(true);
      setPlacements(createPreviewPlacements());
      adoptGames(loadPreviewPublicGames([previewGame]));
      return;
    }
    if (showLoading) setLoading(true);
    try {
      const apiGames = await fetchPublicGames(signal);
      setUsingPreviewData(false);
      adoptGames(apiGames);
      setFailed(false);
    } catch (error: unknown) {
      if ((error as { name?: string }).name !== 'AbortError') {
        setUsingPreviewData(false);
        setFailed(true);
      }
    } finally {
      if (showLoading && !signal?.aborted) setLoading(false);
    }
  }, [adoptGames, previewMode]);

  useEffect(() => {
    if (previewMode) return;
    const controller = new AbortController();
    setFailed(false);
    void refreshGames(controller.signal, true);
    return () => controller.abort();
  }, [previewMode, refreshGames, retryKey]);

  useEffect(() => {
    let controller: AbortController | null = null;
    const refresh = () => {
      controller?.abort();
      controller = new AbortController();
      void refreshGames(controller.signal);
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') refresh();
    };

    const unsubscribe = subscribeToPublicGameChanges(refresh);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    const intervalId = previewMode ? null : window.setInterval(refresh, 15_000);

    return () => {
      controller?.abort();
      unsubscribe();
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (intervalId !== null) window.clearInterval(intervalId);
    };
  }, [previewMode, refreshGames]);

  const game = useMemo(
    () => games.find((candidate) => candidate.id === selectedId) ?? null,
    [games, selectedId],
  );
  const effectivePreviewMode = previewMode || usingPreviewData;

  useEffect(() => {
    if (!game || effectivePreviewMode) return;
    const controller = new AbortController();
    setPlacements({});
    void Promise.allSettled(
      placementKeys.map(async (key) => [
        key,
        await fetchSponsorPlacement(game.id, key, controller.signal),
      ] as const),
    ).then((results) => {
      if (controller.signal.aborted) return;
      setPlacements(Object.fromEntries(
        results.flatMap((result) => result.status === 'fulfilled' ? [result.value] : []),
      ));
    });
    return () => controller.abort();
  }, [effectivePreviewMode, game]);

  if (loading) return <LoadingPage />;
  if (!game) return <EmptyPage failed={failed} onRetry={() => setRetryKey((value) => value + 1)} />;

  const placement = (key: PublicSponsorPlacementKey) => placements[key] ?? emptyPlacement(key);

  return (
    <div className="public-page">
      <SiteHeader />

      {previewMode && <div className="portfolio-preview-banner" role="status">{t('page.portfolioPreview')}</div>}

      <div className="announcement-bar">
        <span>{t('page.freeToPlay')}</span>
        <strong>{t('page.onePhone')}</strong>
      </div>

      <main className="public-content">
        <MatchSelector games={games} selectedId={game.id} onSelect={setSelectedId} />

        <SponsorPlacement response={placement('home_hero')} label={t('sponsor.titlePartner')} />

        <MatchHero game={game} partner={placement('home_hero')} />
        <SponsorPlacement response={placement('partner_strip')} />

        <div className="section-with-rail section-with-rail--prediction">
          <div className="section-with-rail__content">
            <PredictionForm key={game.id} game={game} previewMode={effectivePreviewMode} />
          </div>
          <div className="section-with-rail__rail">
            <SponsorPlacement response={placement('partner_rail')} />
          </div>
        </div>

        <SponsorPlacement response={placement('match_native_card')} label={t('sponsor.featuredPartner')} />

        <div className="section-with-rail section-with-rail--how-it-works">
          <section className="section-with-rail__content how-it-works" aria-labelledby="how-title">
            <p className="section-kicker">{t('rules.kicker')}</p>
            <h2 id="how-title">{t('rules.title')}</h2>
            <ol>
              <li><span>1</span><div><strong>{t('rules.stepOneTitle')}</strong><p>{t('rules.stepOneText')}</p></div></li>
              <li><span>2</span><div><strong>{t('rules.stepTwoTitle')}</strong><p>{t('rules.stepTwoText')}</p></div></li>
              <li><span>3</span><div><strong>{t('rules.stepThreeTitle')}</strong><p>{t('rules.stepThreeText')}</p></div></li>
            </ol>
          </section>
          <div className="section-with-rail__rail">
            <SponsorPlacement response={placement('how_it_works_rail')} />
          </div>
        </div>

        <SponsorPlacement response={placement('prize_sponsor')} label={t('sponsor.prizePartner')} />
      </main>

      <PublicFooter />
    </div>
  );
}
