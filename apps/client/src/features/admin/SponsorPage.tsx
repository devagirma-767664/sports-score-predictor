import type {
  AdminPredictionGame,
  SponsorCampaignPreview,
  SponsorCampaignRecord,
  SponsorLevel,
  SponsorPlacementKey,
  SponsorLogoRecord,
  SponsorProfile,
  StaffAccount,
} from '@kickoff/shared';
import { type ChangeEvent, type CSSProperties, type FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { useI18n } from '../../i18n';
import {
  activateSponsorCampaign,
  assignRegisteredSponsor,
  createSponsor,
  createSponsorCampaign,
  fetchSponsorCampaignPreview,
  fetchSponsorCampaigns,
  fetchSponsorLogo,
  fetchSponsors,
  uploadSponsorLogo,
  uploadSponsorCampaignCreative,
  uploadSponsorPromotionCreative,
  markSponsorCampaignPaid,
  type CreateSponsorCampaignPayload,
  type CreateSponsorPayload,
  type AssignRegisteredSponsorPayload,
} from './admin.api';
import {
  createPreviewCampaignPreview,
  previewSponsorCampaigns,
  previewSponsorLogos,
  previewSponsors,
} from './sponsor.preview';
import { sponsorText } from './sponsor.copy';

interface SponsorPageProps {
  games: AdminPredictionGame[];
  staff: StaffAccount;
  preview: boolean;
}

const acceptedLogoTypes = ['image/png', 'image/jpeg', 'image/webp'];
const maximumLogoBytes = 5 * 1024 * 1024;
const maximumCreativeBytes = 8 * 1024 * 1024;

const packagePositions: Record<SponsorLevel, readonly SponsorPlacementKey[]> = {
  title: ['home_hero'],
  gold: ['match_native_card', 'prize_sponsor'],
  silver: ['partner_rail', 'how_it_works_rail'],
};

function placementCopyKey(placement: SponsorPlacementKey): Parameters<typeof sponsorText>[1] {
  const keys: Record<SponsorPlacementKey, Parameters<typeof sponsorText>[1]> = {
    home_hero: 'positionTitle',
    match_native_card: 'positionGoldTop',
    prize_sponsor: 'positionGoldLower',
    partner_rail: 'positionSilverPrediction',
    how_it_works_rail: 'positionSilverHowItWorks',
    partner_strip: 'trailIncluded',
    footer_logo_strip: 'trailIncluded',
    game_promo_brand: 'trailIncluded',
    winner_announcement_brand: 'trailIncluded',
  };
  return keys[placement];
}

export function SponsorPage({ games, staff, preview }: SponsorPageProps) {
  const { locale } = useI18n();
  const text = (key: Parameters<typeof sponsorText>[1]) => sponsorText(locale, key);
  const [sponsors, setSponsors] = useState<SponsorProfile[]>([]);
  const [campaigns, setCampaigns] = useState<SponsorCampaignRecord[]>([]);
  const [logos, setLogos] = useState<Record<string, SponsorLogoRecord | null>>({});
  const [selectedPreview, setSelectedPreview] = useState<SponsorCampaignPreview | null>(null);
  const [showSponsorForm, setShowSponsorForm] = useState(false);
  const requestedGameId = new URLSearchParams(window.location.search).get('gameId') ?? '';
  const [showCampaignForm, setShowCampaignForm] = useState(Boolean(requestedGameId));
  const [preferredSponsorId, setPreferredSponsorId] = useState('');
  const [pendingSponsorSetup, setPendingSponsorSetup] = useState<SponsorProfile | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadData = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      if (preview) {
        setSponsors(previewSponsors);
        setCampaigns(previewSponsorCampaigns);
        setLogos(Object.fromEntries(previewSponsorLogos));
      } else {
        const [nextSponsors, nextCampaigns] = await Promise.all([
          fetchSponsors(signal),
          fetchSponsorCampaigns(signal),
        ]);
        const logoEntries = await Promise.all(nextSponsors.map(async (sponsor) => (
          [sponsor.id, await fetchSponsorLogo(sponsor.id, signal)] as const
        )));
        setSponsors(nextSponsors);
        setCampaigns(nextCampaigns);
        setLogos(Object.fromEntries(logoEntries));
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

  const filteredSponsors = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    if (!query) return sponsors;
    return sponsors.filter((sponsor) => [sponsor.name, sponsor.displayNameAm, sponsor.legalName]
      .some((value) => value?.toLocaleLowerCase().includes(query)));
  }, [search, sponsors]);
  const requestedGame = games.find((game) => game.id === requestedGameId) ?? null;
  const visibleCampaigns = requestedGameId
    ? campaigns.filter((campaign) => campaign.predictionGameId === requestedGameId)
    : campaigns;

  async function handleCreateSponsor(payload: CreateSponsorPayload) {
    let created: SponsorProfile;
    if (preview) {
      const timestamp = new Date().toISOString();
      created = {
        id: crypto.randomUUID(),
        ...payload,
        displayNameAm: payload.displayNameAm || null,
        legalName: payload.legalName || null,
        websiteUrl: payload.websiteUrl || null,
        primaryColor: payload.primaryColor || null,
        contactName: payload.contactName || null,
        contactEmail: payload.contactEmail || null,
        contactPhone: payload.contactPhone || null,
        promotionLevel: payload.promotionLevel,
        promotionClickAction: payload.promotionClickAction,
        promotionClickValue: payload.promotionClickValue,
        promotionDestinationUrl: null,
        promotionCreativeUrl: null,
        promotionCreativeWidthPx: null,
        promotionCreativeHeightPx: null,
        readyForAssignment: false,
        isActive: true,
        createdAt: timestamp,
        updatedAt: timestamp,
      };
    } else {
      created = await createSponsor(payload);
    }
    setSponsors((current) => [created, ...current]);
    setLogos((current) => ({ ...current, [created.id]: null }));
    setPreferredSponsorId(created.id);
    setPendingSponsorSetup(created);
    setShowSponsorForm(false);
    if (requestedGameId) setShowCampaignForm(true);
    setNotice(text('sponsorSavedNext'));
  }

  async function handleLogoUpload(sponsor: SponsorProfile, file: File) {
    if (!acceptedLogoTypes.includes(file.type) || file.size === 0 || file.size > maximumLogoBytes) {
      throw new Error(text('logoError'));
    }
    setBusyId(sponsor.id);
    try {
      let logo: SponsorLogoRecord;
      if (preview) {
        const dataUrl = await readFileAsDataUrl(file);
        logo = {
          id: crypto.randomUUID(),
          sponsorId: sponsor.id,
          originalUrl: dataUrl,
          processedUrl: dataUrl,
          mimeType: file.type,
          sourceSizeBytes: file.size,
          widthPx: null,
          heightPx: null,
          processingStatus: 'ready',
          errorMessage: null,
          createdAt: new Date().toISOString(),
        };
      } else {
        logo = await uploadSponsorLogo(sponsor.id, file);
      }
      setLogos((current) => ({ ...current, [sponsor.id]: logo }));
    } finally {
      setBusyId(null);
    }
  }

  async function handlePromotionCreativeUpload(sponsor: SponsorProfile, file: File) {
    if (!acceptedLogoTypes.includes(file.type) || file.size === 0 || file.size > maximumCreativeBytes) {
      throw new Error(text('creativeError'));
    }
    setBusyId(sponsor.id);
    try {
      let updated: SponsorProfile;
      if (preview) {
        const dataUrl = await readFileAsDataUrl(file);
        updated = {
          ...sponsor,
          promotionCreativeUrl: dataUrl,
          promotionCreativeWidthPx: sponsor.promotionLevel === 'silver' ? 400 : 1200,
          promotionCreativeHeightPx: sponsor.promotionLevel === 'silver' ? 1200 : 400,
          readyForAssignment: false,
          updatedAt: new Date().toISOString(),
        };
      } else {
        updated = await uploadSponsorPromotionCreative(sponsor.id, file);
      }
      setSponsors((current) => current.map((item) => item.id === updated.id ? updated : item));
      setPendingSponsorSetup((current) => current?.id === updated.id ? updated : current);
      setNotice(text('artworkSavedNext'));
    } finally {
      setBusyId(null);
    }
  }

  async function handleAssignRegisteredSponsor(payload: AssignRegisteredSponsorPayload) {
    let created: SponsorCampaignRecord;
    if (preview) {
      const sponsor = sponsors.find((item) => item.id === payload.sponsorId);
      const game = games.find((item) => item.id === payload.predictionGameId);
      if (!sponsor || !game || !sponsor.promotionLevel || !sponsor.promotionClickAction || !sponsor.promotionClickValue) {
        throw new Error('Sponsor setup is incomplete.');
      }
      const timestamp = new Date().toISOString();
      created = {
        id: crypto.randomUUID(), sponsorId: sponsor.id, sponsorName: sponsor.name,
        predictionGameId: game.id, predictionGameTitle: game.title,
        name: `${sponsor.name} · ${game.title} · ${sponsor.promotionLevel}`,
        level: sponsor.promotionLevel, placement: payload.placement, status: 'draft',
        priority: sponsor.promotionLevel === 'title' ? 100 : sponsor.promotionLevel === 'gold' ? 60 : 30,
        rotationWeight: sponsor.promotionLevel === 'gold' ? 2 : 1,
        startsAt: timestamp, endsAt: new Date(new Date(game.match.kickoffAt).getTime() + 48 * 60 * 60 * 1_000).toISOString(),
        destinationUrl: sponsor.promotionDestinationUrl, agreedPrice: 0, currency: 'ETB', paymentStatus: 'paid',
        clickAction: sponsor.promotionClickAction, clickValue: sponsor.promotionClickValue,
        creativeUrl: sponsor.promotionCreativeUrl,
        creativeWidthPx: sponsor.promotionCreativeWidthPx,
        creativeHeightPx: sponsor.promotionCreativeHeightPx,
        logoReady: logos[sponsor.id]?.processingStatus === 'ready',
        readyToActivate: Boolean(sponsor.promotionCreativeUrl) && logos[sponsor.id]?.processingStatus === 'ready',
        frequencyCapPerDay: null, createdAt: timestamp, updatedAt: timestamp,
      };
    } else {
      created = await assignRegisteredSponsor(payload);
    }
    setCampaigns((current) => [created, ...current]);
    setShowCampaignForm(false);
    setNotice(text('sponsorAssigned'));
  }

  async function handleCreateCampaign(payload: CreateSponsorCampaignPayload) {
    let created: SponsorCampaignRecord;
    if (preview) {
      const sponsor = sponsors.find((item) => item.id === payload.sponsorId);
      const game = games.find((item) => item.id === payload.predictionGameId);
      if (!sponsor || !game) throw new Error('Missing campaign context.');
      const timestamp = new Date().toISOString();
      created = {
        id: crypto.randomUUID(),
        sponsorId: sponsor.id,
        sponsorName: sponsor.name,
        predictionGameId: game.id,
        predictionGameTitle: game.title,
        name: `${sponsor.name} · ${game.title} · ${payload.level}`,
        level: payload.level,
        placement: payload.placement,
        status: 'draft',
        priority: payload.level === 'title' ? 100 : payload.level === 'gold' ? 60 : 30,
        rotationWeight: payload.level === 'gold' ? 2 : 1,
        startsAt: payload.startsAt,
        endsAt: payload.endsAt,
        destinationUrl: payload.destinationUrl || null,
        agreedPrice: payload.agreedPrice,
        currency: payload.currency,
        paymentStatus: payload.paymentStatus,
        clickAction: payload.clickAction,
        clickValue: payload.clickValue || null,
        creativeUrl: null,
        creativeWidthPx: null,
        creativeHeightPx: null,
        logoReady: logos[sponsor.id]?.processingStatus === 'ready',
        readyToActivate: false,
        frequencyCapPerDay: null,
        createdAt: timestamp,
        updatedAt: timestamp,
      };
    } else {
      created = await createSponsorCampaign(payload);
    }
    setCampaigns((current) => [created, ...current]);
    setShowCampaignForm(false);
    setPendingSponsorSetup(null);
    setNotice(text('bookingSavedNext'));
    await handlePreview(created);
  }

  async function handleCreativeUpload(campaign: SponsorCampaignRecord, file: File) {
    if (!acceptedLogoTypes.includes(file.type) || file.size === 0 || file.size > maximumCreativeBytes) {
      throw new Error(text('creativeError'));
    }
    setBusyId(campaign.id);
    setError(null);
    try {
      let updated: SponsorCampaignRecord;
      if (preview) {
        const dataUrl = await readFileAsDataUrl(file);
        updated = {
          ...campaign,
          creativeUrl: dataUrl,
          creativeWidthPx: campaign.level === 'silver' ? 400 : 1200,
          creativeHeightPx: campaign.level === 'silver' ? 1200 : 400,
          readyToActivate: campaign.logoReady && campaign.paymentStatus === 'paid',
          updatedAt: new Date().toISOString(),
        };
      } else {
        updated = await uploadSponsorCampaignCreative(campaign.id, file);
      }
      setCampaigns((current) => current.map((item) => item.id === updated.id ? updated : item));
      setNotice(text('artworkSavedNext'));
      await handlePreview(updated);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : text('creativeError'));
      throw caught;
    } finally {
      setBusyId(null);
    }
  }

  async function handlePreview(campaign: SponsorCampaignRecord) {
    setBusyId(campaign.id);
    setError(null);
    try {
      if (preview) {
        const base = createPreviewCampaignPreview(campaign);
        const sponsor = sponsors.find((item) => item.id === campaign.sponsorId);
        const logo = logos[campaign.sponsorId] ?? null;
        const renderable = campaign.readyToActivate;
        setSelectedPreview({
          ...base,
          sponsorDescription: sponsor?.shortDescription ?? base.sponsorDescription,
          primaryColor: sponsor?.primaryColor ?? base.primaryColor,
          logo: logo ? {
            processingStatus: logo.processingStatus,
            previewUrl: logo.processedUrl || logo.originalUrl,
            widthPx: logo.widthPx,
            heightPx: logo.heightPx,
          } : null,
          creative: campaign.creativeUrl && campaign.creativeWidthPx && campaign.creativeHeightPx ? {
            previewUrl: campaign.creativeUrl,
            widthPx: campaign.creativeWidthPx,
            heightPx: campaign.creativeHeightPx,
          } : null,
          paymentStatus: campaign.paymentStatus,
          readyToActivate: campaign.readyToActivate,
          placements: base.placements.map((placement) => ({ ...placement, renderable })),
        });
      } else {
        setSelectedPreview(await fetchSponsorCampaignPreview(campaign.id));
      }
    } catch {
      setError(text('actionError'));
    } finally {
      setBusyId(null);
    }
  }

  async function handleActivate(campaign: SponsorCampaignRecord) {
    setBusyId(campaign.id);
    setError(null);
    try {
      let activated: SponsorCampaignRecord;
      if (preview) {
        if (!campaign.readyToActivate) throw new Error('Booking not ready.');
        activated = { ...campaign, status: 'active', updatedAt: new Date().toISOString() };
      } else {
        activated = await activateSponsorCampaign(campaign.id);
      }
      setCampaigns((current) => current.map((item) => item.id === activated.id ? activated : item));
      setNotice(text('bookingReadyNotice'));
      if (selectedPreview?.campaignId === activated.id) {
        setSelectedPreview((current) => current ? { ...current, status: 'active' } : null);
      }
    } catch {
      setError(text('actionError'));
    } finally {
      setBusyId(null);
    }
  }

  async function handleMarkPaid(campaign: SponsorCampaignRecord) {
    setBusyId(campaign.id);
    setError(null);
    try {
      const updated = preview
        ? { ...campaign, paymentStatus: 'paid' as const, readyToActivate: campaign.logoReady && Boolean(campaign.creativeUrl), updatedAt: new Date().toISOString() }
        : await markSponsorCampaignPaid(campaign.id);
      setCampaigns((current) => current.map((item) => item.id === updated.id ? updated : item));
    } catch {
      setError(text('actionError'));
    } finally {
      setBusyId(null);
    }
  }

  const stats = [
    [text('sponsors'), sponsors.length],
    [text('activeCampaigns'), campaigns.filter((campaign) => campaign.status === 'active').length],
    [text('draftCampaigns'), campaigns.filter((campaign) => campaign.status === 'draft').length],
    [text('readyLogos'), Object.values(logos).filter((logo) => logo?.processingStatus === 'ready').length],
  ] as const;

  return (
    <div className="admin-page-stack sponsor-admin-page">
      <header className="admin-page-heading admin-page-heading--actions">
        <div>
          <span className="admin-eyebrow">{text('kicker')}</span>
          <h1>{text('title')}</h1>
          <p>{text('intro')}</p>
        </div>
        <div className="sponsor-heading-actions">
          {preview ? <span className="admin-preview-badge">● {text('previewData')}</span> : null}
          {staff.role === 'admin' ? (
            <>
              <button className="admin-secondary-button" type="button" onClick={() => { setShowSponsorForm((value) => !value); setShowCampaignForm(false); }}>
                ＋ {showSponsorForm ? text('close') : text('newSponsor')}
              </button>
              <button className="admin-primary-button admin-primary-button--compact" type="button" onClick={() => { setShowCampaignForm((value) => !value); setShowSponsorForm(false); }}>
                ＋ {showCampaignForm ? text('close') : text('assignSponsor')}
              </button>
            </>
          ) : null}
        </div>
      </header>

      {requestedGame ? (
        <section className="sponsor-game-context">
          <span aria-hidden="true">⚽</span>
          <div><small>{text('preparingFor')}</small><strong>{requestedGame.match.homeTeam.name} vs {requestedGame.match.awayTeam.name}</strong><p>{new Date(requestedGame.match.kickoffAt).toLocaleString(locale === 'am' ? 'am-ET' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short', hour12: false })}</p></div>
          <a href={`/admin/games${preview ? '?preview=1' : ''}`}>{text('backToGames')} →</a>
        </section>
      ) : null}

      <section className="admin-stat-grid sponsor-stat-grid">
        {stats.map(([label, value], index) => (
          <article className={`admin-stat-card admin-stat-card--${['blue', 'cyan', 'gold', 'silver'][index]}`} key={label}>
            <span>{label}</span><strong>{value}</strong>
          </article>
        ))}
      </section>

      {showSponsorForm ? <CreateSponsorPanel onCreate={handleCreateSponsor} /> : null}
      {showCampaignForm ? <AssignRegisteredSponsorPanel sponsors={sponsors} games={games} campaigns={campaigns} initialGameId={requestedGameId} initialSponsorId={preferredSponsorId} onAssign={handleAssignRegisteredSponsor} /> : null}

      {notice ? <div className="sponsor-workflow-notice" role="status"><span>✓</span><strong>{notice}</strong><button type="button" aria-label={text('close')} onClick={() => setNotice(null)}>×</button></div> : null}

      {pendingSponsorSetup ? (
        <section className="sponsor-artwork-next" aria-labelledby="sponsor-artwork-next-title">
          <div className="sponsor-artwork-next__heading">
            <span aria-hidden="true">2</span>
            <div><small>{text('stepArtwork')}</small><h2 id="sponsor-artwork-next-title">{text('finishSponsorSetup')} · {pendingSponsorSetup.name}</h2><p>{text('finishSponsorSetupHelp')}</p></div>
          </div>
          <label className={`admin-secondary-button sponsor-upload-button sponsor-upload-button--primary${busyId === pendingSponsorSetup.id ? ' is-busy' : ''}`}>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              disabled={busyId === pendingSponsorSetup.id}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (file) void handleLogoUpload(pendingSponsorSetup, file).catch((caught) => setError(caught instanceof Error ? caught.message : text('logoError')));
              }}
            />
            {busyId === pendingSponsorSetup.id ? text('uploading') : text('uploadLogo')}
          </label>
          <label className={`admin-primary-button sponsor-upload-button sponsor-upload-button--primary${busyId === pendingSponsorSetup.id ? ' is-busy' : ''}`}>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              disabled={busyId === pendingSponsorSetup.id}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (file) void handlePromotionCreativeUpload(pendingSponsorSetup, file).catch((caught) => setError(caught instanceof Error ? caught.message : text('creativeError')));
              }}
            />
            {busyId === pendingSponsorSetup.id ? text('uploadingArtwork') : text('chooseArtwork')}
          </label>
          <p className="sponsor-artwork-next__spec">{pendingSponsorSetup.promotionLevel === 'silver' ? text('verticalArtworkSpec') : text('horizontalArtworkSpec')}</p>
        </section>
      ) : null}

      {error ? (
        <div className="admin-inline-error" role="alert"><span>{error}</span><button type="button" onClick={() => void loadData()}>{text('retry')}</button></div>
      ) : null}
      {loading ? <div className="admin-loading-state"><span className="admin-loader" />{text('loading')}</div> : null}

      {!loading ? (
        <section className="admin-panel sponsor-directory">
          <div className="sponsor-section-heading">
            <div><span className="admin-eyebrow">{text('sponsors')}</span><h2>{text('sponsors')}</h2></div>
            <label className="admin-search-field sponsor-search"><span aria-hidden="true">⌕</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={text('search')} /></label>
          </div>
          {filteredSponsors.length === 0 ? <p className="admin-empty-copy">{text('noSponsors')}</p> : null}
          <div className="sponsor-card-grid">
            {filteredSponsors.map((sponsor) => (
              <SponsorCard
                key={sponsor.id}
                sponsor={sponsor}
                logo={logos[sponsor.id] ?? null}
                busy={busyId === sponsor.id}
                canEdit={staff.role === 'admin'}
                onUpload={(file) => handleLogoUpload(sponsor, file)}
                onUploadCreative={(file) => handlePromotionCreativeUpload(sponsor, file)}
              />
            ))}
          </div>
        </section>
      ) : null}

      {!loading ? (
        <section className="admin-panel sponsor-campaign-section">
          <div className="sponsor-section-heading">
            <div><span className="admin-eyebrow">{text('campaigns')}</span><h2>{text('campaigns')}</h2></div>
            <button className="admin-icon-button" type="button" onClick={() => void loadData()} aria-label={text('refresh')}>↻</button>
          </div>
          {visibleCampaigns.length === 0 ? <p className="admin-empty-copy">{text('noCampaigns')}</p> : null}
          <div className="sponsor-campaign-list">
            {visibleCampaigns.map((campaign) => {
              const game = games.find((item) => item.id === campaign.predictionGameId);
              const isReadyForDraft = campaign.status === 'active' && game?.status === 'draft';
              return (
                <article className={`sponsor-campaign-card sponsor-campaign-card--${campaign.level}`} key={campaign.id}>
                  <div className="sponsor-campaign-card__main">
                    <span className={`sponsor-level sponsor-level--${campaign.level}`}>{campaign.level}</span>
                    <div><strong>{campaign.sponsorName}</strong><span>{campaign.predictionGameTitle} · {text(placementCopyKey(campaign.placement))}</span></div>
                    <span className={`admin-status admin-status--${campaign.status === 'active' ? 'published' : campaign.status === 'draft' ? 'draft' : 'locked'}`}>
                      {isReadyForDraft ? text('readyForPublish') : text(`campaign${campaign.status[0].toUpperCase()}${campaign.status.slice(1)}` as Parameters<typeof sponsorText>[1])}
                    </span>
                  </div>
                  <div className="sponsor-campaign-card__meta">
                    <span>{campaign.currency} {campaign.agreedPrice.toLocaleString()}</span>
                    <i aria-hidden="true">•</i>
                    <span>{text(`payment${campaign.paymentStatus === 'partly_paid' ? 'PartlyPaid' : campaign.paymentStatus[0].toUpperCase() + campaign.paymentStatus.slice(1)}` as Parameters<typeof sponsorText>[1])}</span>
                  </div>
                  <div className="sponsor-readiness" aria-label={text('bookingChecklist')}>
                    <span className={campaign.logoReady ? 'is-ready' : ''}>{campaign.logoReady ? '✓' : '1'} {text('checkLogo')}</span>
                    <span className={campaign.creativeUrl ? 'is-ready' : ''}>{campaign.creativeUrl ? '✓' : '2'} {text('checkArtwork')}</span>
                    <span className={campaign.paymentStatus === 'paid' ? 'is-ready' : ''}>{campaign.paymentStatus === 'paid' ? '✓' : '3'} {text('checkPayment')}</span>
                  </div>
                  {campaign.creativeUrl ? <img className={`sponsor-creative-thumb sponsor-creative-thumb--${campaign.level}`} src={campaign.creativeUrl} alt={`${campaign.sponsorName} ${text('artwork')}`} /> : null}
                  <div className="sponsor-campaign-card__actions">
                    {staff.role === 'admin' && campaign.status === 'draft' && campaign.paymentStatus !== 'paid' ? <button className="admin-secondary-button" type="button" disabled={busyId === campaign.id} onClick={() => void handleMarkPaid(campaign)}>{text('markPaid')}</button> : null}
                    {staff.role === 'admin' && campaign.status === 'draft' ? (
                      <label className="admin-secondary-button sponsor-upload-button sponsor-artwork-button">
                        <input type="file" accept="image/png,image/jpeg,image/webp" disabled={busyId === campaign.id} onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; if (file) void handleCreativeUpload(campaign, file).catch(() => undefined); }} />
                        {campaign.creativeUrl ? text('replaceArtwork') : text('uploadArtwork')}
                      </label>
                    ) : null}
                    <button className="admin-secondary-button" type="button" disabled={busyId === campaign.id} onClick={() => void handlePreview(campaign)}>{text('preview')}</button>
                    {staff.role === 'admin' && campaign.status === 'draft' ? (
                      <button
                        className="admin-primary-button admin-primary-button--compact"
                        type="button"
                        disabled={!campaign.readyToActivate || busyId === campaign.id}
                        title={!campaign.readyToActivate ? text('activationBlocked') : undefined}
                        onClick={() => void handleActivate(campaign)}
                      >
                        {busyId === campaign.id ? text('activating') : text('activate')}
                      </button>
                    ) : null}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      ) : null}

      {selectedPreview ? <CampaignPreviewPanel preview={selectedPreview} onClose={() => setSelectedPreview(null)} /> : null}
    </div>
  );
}

function SponsorCard({ sponsor, logo, busy, canEdit, onUpload, onUploadCreative }: {
  sponsor: SponsorProfile;
  logo: SponsorLogoRecord | null;
  busy: boolean;
  canEdit: boolean;
  onUpload: (file: File) => Promise<void>;
  onUploadCreative: (file: File) => Promise<void>;
}) {
  const { locale } = useI18n();
  const text = (key: Parameters<typeof sponsorText>[1]) => sponsorText(locale, key);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const statusKey = logo?.processingStatus === 'ready' ? 'logoReady'
    : logo?.processingStatus === 'failed' ? 'logoFailed'
      : logo ? 'logoPending' : 'noLogo';
  const imageUrl = logo?.processedUrl || logo?.originalUrl || null;

  async function chooseFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setUploadError(null);
    try {
      await onUpload(file);
    } catch (caught) {
      setUploadError(caught instanceof Error ? caught.message : text('logoError'));
    }
  }

  return (
    <article className="sponsor-admin-card" style={{ '--sponsor-accent': sponsor.primaryColor || '#0B63CE' } as CSSProperties}>
      <div className="sponsor-admin-card__brand">
        <div className="sponsor-admin-logo">
          {imageUrl ? <img src={imageUrl} alt={sponsor.name} /> : <strong>{sponsor.name.slice(0, 2).toLocaleUpperCase()}</strong>}
        </div>
        <div><h3>{locale === 'am' ? sponsor.displayNameAm || sponsor.name : sponsor.name}</h3><p>{sponsor.shortDescription}</p></div>
      </div>
      <div className="sponsor-logo-status">
        <span className={`sponsor-logo-dot sponsor-logo-dot--${logo?.processingStatus || 'none'}`} />
        <strong>{text(statusKey)}</strong>
        <small>{text('logoHelp')}</small>
      </div>
      <div className="sponsor-logo-status">
        <span className={`sponsor-logo-dot sponsor-logo-dot--${sponsor.promotionCreativeUrl ? 'ready' : 'none'}`} />
        <strong>{sponsor.promotionLevel ? `${sponsor.promotionLevel} · ${text('packageReady')}` : text('setupRequired')}</strong>
        <small>{sponsor.readyForAssignment ? text('profileReady') : text('profileIncomplete')}</small>
      </div>
      {sponsor.promotionCreativeUrl ? <img className={`sponsor-creative-thumb sponsor-creative-thumb--${sponsor.promotionLevel || 'gold'}`} src={sponsor.promotionCreativeUrl} alt={`${sponsor.name} promotion banner`} /> : null}
      <dl className="sponsor-contact-list">
        <div><dt>{text('contact')}</dt><dd>{sponsor.contactName || sponsor.contactPhone || text('noContact')}</dd></div>
        {sponsor.websiteUrl ? <div><dt>{text('website')}</dt><dd>{sponsor.websiteUrl.replace(/^https?:\/\//u, '')}</dd></div> : null}
      </dl>
      {uploadError ? <p className="admin-form-error">{uploadError}</p> : null}
      {canEdit ? (
        <div className="sponsor-campaign-card__actions">
          <label className={`admin-secondary-button sponsor-upload-button${busy ? ' is-busy' : ''}`}>
            <input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={(event) => void chooseFile(event)} />
            {busy ? text('uploading') : logo ? text('replaceLogo') : text('uploadLogo')}
          </label>
          <label className={`admin-secondary-button sponsor-upload-button${busy ? ' is-busy' : ''}`}>
            <input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={(event) => {
              const file = event.target.files?.[0]; event.target.value = ''; if (file) void onUploadCreative(file).catch((caught) => setUploadError(caught instanceof Error ? caught.message : text('creativeError')));
            }} />
            {busy ? text('uploadingArtwork') : sponsor.promotionCreativeUrl ? text('replaceArtwork') : text('uploadArtwork')}
          </label>
        </div>
      ) : null}
    </article>
  );
}

function CreateSponsorPanel({ onCreate }: { onCreate: (payload: CreateSponsorPayload) => Promise<void> }) {
  const { locale } = useI18n();
  const text = (key: Parameters<typeof sponsorText>[1]) => sponsorText(locale, key);
  const [form, setForm] = useState<CreateSponsorPayload>({
    name: '', displayNameAm: '', legalName: '', shortDescription: '', websiteUrl: '', primaryColor: '#0B63CE',
    contactName: '', contactEmail: '', contactPhone: '',
    promotionLevel: 'gold', promotionClickAction: 'website', promotionClickValue: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function update(key: keyof CreateSponsorPayload, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try { await onCreate(form); } catch { setError(text('createSponsorError')); } finally { setSubmitting(false); }
  }

  return (
    <section className="admin-panel admin-create-panel">
      <div className="admin-panel-heading"><div><span className="admin-eyebrow">{text('createSponsorKicker')}</span><h2>{text('createSponsorTitle')}</h2></div></div>
      <form className="admin-create-form" onSubmit={submit}>
        <label><span>{text('companyName')}</span><input required minLength={2} value={form.name} onChange={(event) => update('name', event.target.value)} /></label>
        <label><span>{text('companyNameAm')}</span><input lang="am" value={form.displayNameAm} onChange={(event) => update('displayNameAm', event.target.value)} /></label>
        <label className="admin-form-span"><span>{text('description')}</span><textarea required minLength={10} maxLength={240} placeholder={text('descriptionPlaceholder')} value={form.shortDescription} onChange={(event) => update('shortDescription', event.target.value)} /></label>
        <label><span>{text('websiteUrl')}</span><input type="url" placeholder="https://" value={form.websiteUrl} onChange={(event) => update('websiteUrl', event.target.value)} /></label>
        <label><span>{text('primaryColor')}</span><input className="sponsor-color-input" type="color" value={form.primaryColor} onChange={(event) => update('primaryColor', event.target.value)} /></label>
        <label><span>{text('contactName')}</span><input value={form.contactName} onChange={(event) => update('contactName', event.target.value)} /></label>
        <label><span>{text('contactPhone')}</span><input inputMode="tel" value={form.contactPhone} onChange={(event) => update('contactPhone', event.target.value)} /></label>
        <label className="admin-form-span"><span>{text('contactEmail')}</span><input type="email" value={form.contactEmail} onChange={(event) => update('contactEmail', event.target.value)} /></label>
        <fieldset className="sponsor-package-picker admin-form-span"><legend>{text('choosePackage')}</legend><div>{(['title', 'gold', 'silver'] as SponsorLevel[]).map((level) => <label className={`sponsor-package-choice sponsor-package-choice--${level}${form.promotionLevel === level ? ' is-selected' : ''}`} key={level}><input type="radio" name="promotionLevel" value={level} checked={form.promotionLevel === level} onChange={() => update('promotionLevel', level)} /><strong>{level === 'title' ? text('titleName') : level === 'gold' ? text('goldName') : text('silverName')}</strong><span>{level === 'title' ? text('titleDescription') : level === 'gold' ? text('goldDescription') : text('silverDescription')}</span></label>)}</div></fieldset>
        <label><span>{text('clickAction')}</span><select value={form.promotionClickAction} onChange={(event) => update('promotionClickAction', event.target.value)}><option value="phone">{text('actionPhone')}</option><option value="telegram">{text('actionTelegram')}</option><option value="whatsapp">{text('actionWhatsapp')}</option><option value="website">{text('actionWebsite')}</option><option value="location">{text('actionLocation')}</option></select></label>
        <label><span>{text('clickValue')}</span><input required placeholder={form.promotionClickAction === 'telegram' ? '@company' : form.promotionClickAction === 'phone' || form.promotionClickAction === 'whatsapp' ? '+251…' : 'https://'} value={form.promotionClickValue} onChange={(event) => update('promotionClickValue', event.target.value)} /></label>
        <div className={`sponsor-artwork-spec sponsor-artwork-spec--${form.promotionLevel} admin-form-span`}><span aria-hidden="true">▣</span><div><strong>{text('finishSponsorSetup')}</strong><p>{form.promotionLevel === 'silver' ? text('verticalArtworkSpec') : text('horizontalArtworkSpec')}</p></div></div>
        {error ? <p className="admin-form-error admin-form-span" role="alert">{error}</p> : null}
        <div className="admin-form-actions admin-form-span"><button className="admin-primary-button admin-primary-button--compact" type="submit" disabled={submitting}>{submitting ? text('saving') : text('saveSponsor')}</button></div>
      </form>
    </section>
  );
}

function AssignRegisteredSponsorPanel({ sponsors, games, campaigns, initialGameId, initialSponsorId, onAssign }: {
  sponsors: SponsorProfile[];
  games: AdminPredictionGame[];
  campaigns: SponsorCampaignRecord[];
  initialGameId: string;
  initialSponsorId: string;
  onAssign: (payload: AssignRegisteredSponsorPayload) => Promise<void>;
}) {
  const { locale } = useI18n();
  const text = (key: Parameters<typeof sponsorText>[1]) => sponsorText(locale, key);
  const readySponsors = sponsors.filter((sponsor) => sponsor.readyForAssignment && sponsor.promotionLevel);
  const [sponsorId, setSponsorId] = useState(readySponsors.some((sponsor) => sponsor.id === initialSponsorId) ? initialSponsorId : '');
  const [gameId, setGameId] = useState(games.some((game) => game.id === initialGameId) ? initialGameId : '');
  const selectedSponsor = readySponsors.find((sponsor) => sponsor.id === sponsorId) ?? null;
  const level = selectedSponsor?.promotionLevel ?? null;
  const [placement, setPlacement] = useState<SponsorPlacementKey>('match_native_card');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isPositionReserved = (candidate: SponsorPlacementKey) => campaigns.some((campaign) => (
    campaign.predictionGameId === gameId
    && campaign.placement === candidate
    && campaign.status !== 'ended'
  ));
  const availablePositions = (packageLevel: SponsorLevel | null) => packageLevel ? packagePositions[packageLevel]
    .filter((candidate) => !gameId || !isPositionReserved(candidate))
    : [];
  const isPackageFull = level ? Boolean(gameId) && availablePositions(level).length === 0 : false;

  useEffect(() => {
    if (!gameId && initialGameId && games.some((game) => game.id === initialGameId)) setGameId(initialGameId);
  }, [gameId, games, initialGameId]);

  useEffect(() => {
    const firstAvailable = level ? availablePositions(level)[0] ?? packagePositions[level][0] : null;
    if (firstAvailable && !availablePositions(level).includes(placement)) setPlacement(firstAvailable);
  }, [campaigns, gameId, level, placement, sponsorId]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      if (!sponsorId || !gameId || !level || isPackageFull) throw new Error('Choose a ready sponsor and an open position.');
      await onAssign({ sponsorId, predictionGameId: gameId, placement });
    } catch (caught) { setError(caught instanceof Error ? caught.message : text('createCampaignError')); } finally { setSubmitting(false); }
  }

  return (
    <section className="admin-panel admin-create-panel">
      <div className="admin-panel-heading"><div><span className="admin-eyebrow">{text('packageKicker')}</span><h2>{text('assignmentTitle')}</h2><p>{text('savedProfileUsed')}</p></div></div>
      <form className="admin-create-form sponsor-campaign-form" onSubmit={submit}>
        <label><span>{text('selectSponsor')}</span><select required value={sponsorId} onChange={(event) => setSponsorId(event.target.value)}><option value="">{text('chooseSponsor')}</option>{readySponsors.map((sponsor) => <option value={sponsor.id} key={sponsor.id}>{sponsor.name} · {sponsor.promotionLevel}</option>)}</select></label>
        <label><span>{text('selectGame')}</span><select required value={gameId} onChange={(event) => setGameId(event.target.value)}><option value="">{text('chooseGame')}</option>{games.filter((game) => game.status !== 'cancelled' && game.status !== 'completed').map((game) => <option value={game.id} key={game.id}>{game.title}</option>)}</select></label>
        {selectedSponsor && level ? <div className={`sponsor-artwork-spec sponsor-artwork-spec--${level} admin-form-span`}><span aria-hidden="true">✓</span><div><strong>{level} · {text('packageReady')}</strong><p>{text('savedProfileCopied')}</p></div></div> : <p className="sponsor-preview-missing admin-form-span">{text('setupRequired')}</p>}
        <fieldset className="sponsor-position-picker admin-form-span"><legend>{text('choosePosition')}</legend><div>{level ? packagePositions[level].map((candidate) => { const reserved = Boolean(gameId) && isPositionReserved(candidate); return <label className={`sponsor-position-choice${placement === candidate ? ' is-selected' : ''}${reserved ? ' is-reserved' : ''}`} key={candidate}><input disabled={reserved} type="radio" name="placement" value={candidate} checked={placement === candidate} onChange={() => setPlacement(candidate)} /><strong>{text(placementCopyKey(candidate))}</strong><span>{reserved ? text('positionReserved') : text('positionAvailable')}</span></label>; }) : null}</div><p>{isPackageFull ? text('soldOut') : text('positionHelp')}</p></fieldset>
        {error ? <p className="admin-form-error admin-form-span" role="alert">{error}</p> : null}
        <div className="admin-form-actions admin-form-span"><button className="admin-primary-button admin-primary-button--compact" type="submit" disabled={submitting || !selectedSponsor || !gameId || isPackageFull}>{submitting ? text('saving') : text('assignSponsor')}</button></div>
      </form>
    </section>
  );
}

function CampaignPreviewPanel({ preview, onClose }: { preview: SponsorCampaignPreview; onClose: () => void }) {
  const { locale } = useI18n();
  const text = (key: Parameters<typeof sponsorText>[1]) => sponsorText(locale, key);
  return (
    <section className="admin-panel sponsor-placement-preview">
      <div className="sponsor-section-heading">
        <div><span className="admin-eyebrow">{preview.level}</span><h2>{text('placementPreview')}</h2><p>{text('placementIntro')}</p></div>
        <button className="admin-icon-button" type="button" onClick={onClose} aria-label={text('close')}>×</button>
      </div>
      <div className="sponsor-preview-brand" style={{ '--sponsor-accent': preview.primaryColor || '#0B63CE' } as CSSProperties}>
        <div>{preview.logo?.previewUrl ? <img src={preview.logo.previewUrl} alt={preview.sponsorName} /> : <strong>{preview.sponsorName.slice(0, 2).toLocaleUpperCase()}</strong>}</div>
        <span><strong>{preview.sponsorName}</strong><small>{preview.sponsorDescription}</small></span>
      </div>
      {preview.creative ? <div className={`sponsor-preview-creative sponsor-preview-creative--${preview.level}`}><img src={preview.creative.previewUrl} alt={`${preview.sponsorName} ${text('artwork')}`} /><span>{preview.creative.widthPx} × {preview.creative.heightPx}px</span></div> : <p className="sponsor-preview-missing">{text('waitingArtwork')}</p>}
      <div className="sponsor-placement-grid">
        {preview.placements.map((placement) => (
          <article key={placement.placement}>
            <span className={placement.renderable ? 'is-ready' : ''}>{placement.renderable ? '✓' : '○'}</span>
            <div><strong>{placement.label}</strong><p>{placement.position}</p></div>
            <small>{placement.renderable ? text('renderReady') : text('waitingAssets')}</small>
          </article>
        ))}
        <article className="sponsor-shared-trail"><span>↔</span><div><strong>{text('sharedTrail')}</strong><p>{text('sharedTrailDescription')}</p></div><small>{text('renderReady')}</small></article>
      </div>
    </section>
  );
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener('load', () => resolve(String(reader.result)));
    reader.addEventListener('error', () => reject(new Error('The logo could not be read.')));
    reader.readAsDataURL(file);
  });
}
