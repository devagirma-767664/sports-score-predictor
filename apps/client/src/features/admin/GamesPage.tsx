import type { AdminGameRecord, AdminPredictionGame, AdminPrizeWinner, PredictionGameStatus, StaffAccount, VerifiedGameResult } from '@kickoff/shared';
import { type FormEvent, useEffect, useMemo, useState } from 'react';
import { useI18n } from '../../i18n';
import {
  activatePrize,
  archiveCompletedGame,
  createPrize,
  fetchBannerOperations,
  fetchAdminGameRecords,
  fetchGameArchiveReadiness,
  fetchPrizes,
  fetchVerifiedGameResult,
  retryBannerOperation,
  selectPrizeWinner,
  sharePrizeWinnerToTelegram,
  shareNoWinnerToTelegram,
  verifyGameResult,
} from './admin.api';
import { adminText } from './admin.copy';
import { selectPrizeForWinnerLookup } from './winner-flow';

export interface ManualGamePublishPayload {
  competition: 'Premier League' | 'UEFA Champions League' | 'LaLiga';
  competitionAm: string;
  homeTeam: string;
  homeTeamAm: string;
  homeLogo: File;
  awayTeam: string;
  awayTeamAm: string;
  awayLogo: File;
  kickoffAt: string;
}

export interface ManualGameEditPayload {
  competition: 'Premier League' | 'UEFA Champions League' | 'LaLiga';
  competitionAm: string;
  homeTeam: string;
  homeTeamAm: string;
  homeLogo: File | null;
  homeLogoUrl: string | null;
  awayTeam: string;
  awayTeamAm: string;
  awayLogo: File | null;
  awayLogoUrl: string | null;
  kickoffAt: string;
}

interface GamesPageProps {
  games: AdminPredictionGame[];
  staff: StaffAccount;
  loading: boolean;
  error: string | null;
  busyGameId: string | null;
  preview: boolean;
  onRefresh: () => void;
  onCreateAndPublish: (payload: ManualGamePublishPayload) => Promise<void>;
  onPublishDraft: (gameId: string, winnerLimit: number) => Promise<void>;
  onManageSponsors: (gameId: string) => void;
  onGameCompleted: (gameId: string) => void;
  onGameArchived: (record: AdminGameRecord) => void;
  onEdit: (gameId: string, payload: ManualGameEditPayload) => Promise<void>;
  onDeactivate: (gameId: string) => Promise<void>;
  onDelete: (gameId: string) => Promise<void>;
}

const workflowCopy = {
  en: {
    heroKicker: 'Simple match workflow', heroTitle: 'You control the fixture. The system handles the deadline.',
    heroText: 'Add both teams, their logos and kickoff in 24-hour time. Predictions close automatically at kickoff. After the match, enter the result and select the first exact predictions in time order.',
    create: 'Add new game', close: 'Close', panelTitle: 'Create a score challenge draft', competition: 'Competition',
    home: 'Home team', away: 'Away team', englishName: 'Team name', amharicName: 'Team name in Amharic',
    logo: 'Team logo', date: 'Kickoff date', time: 'Kickoff time (24-hour)', publish: 'Save & prepare sponsors', publishing: 'Saving…',
    required: 'Both team logos and Amharic names are required for the match and winner banners.',
    all: 'All statuses', search: 'Search games or teams', countdown: 'Predictions close in', closed: 'Time is up — predictions are locked',
    resultTitle: 'Finish this game', resultHelp: 'Enter the official full-time score, then let the system select the earliest exact predictions.',
    find: 'Find winners', finding: 'Checking predictions…', winner: 'Selected winners — earliest prediction first',
    winnerCount: 'Number of winners', winnerCountHelp: 'The first exact predictions win, in the order they were submitted.',
    noWinner: 'No participant predicted this exact score.', prepare: 'Prepare result announcement banner', preparing: 'Preparing banner…',
    bannerReady: 'Facebook-ready banner is prepared.', share: 'Send banner & winner contacts to Telegram', sharing: 'Sending the banner and contacts…', shared: 'The banner and each winner contact have been queued for Telegram.',
    shareNoWinner: 'Send no-winner banner to Telegram', sharedNoWinner: 'The no-winner result banner has been queued for Telegram.',
    archivePending: 'Queued for Telegram. The Move to Records option will appear after both messages are delivered.',
    deliveryConfirmed: 'Telegram delivery confirmed. You can now move this game to Records.',
    archive: 'Remove from Games & save to Records', archiving: 'Moving to Records…',
    archiveConfirm: 'Remove this game from the Games section and save it permanently in Records?',
    openResult: 'Enter result & find winner', hideResult: 'Hide result panel', kickoffWait: 'Result entry opens after kickoff.',
    phone: 'Phone', prediction: 'Prediction', submittedFirst: 'Selected by earliest exact submission time.',
    participantsChecked: 'Real participants checked', exactMatches: 'Exact-score predictions',
    createError: 'The game draft could not be saved. Check every field and try again.', actionError: 'This action could not be completed.',
    draft: 'Draft', open: 'Open', locked: 'Locked', completed: 'Completed', cancelled: 'Cancelled',
    publishDraft: 'Publish game', manageSponsors: 'Prepare sponsors', publishHint: 'Ready sponsors become visible as soon as this game is published.', empty: 'No games match this view.', kickoff: 'Kickoff', viewPublic: 'View public page',
    edit: 'Edit game', saveEdit: 'Save changes', savingEdit: 'Saving changes…', deactivate: 'Deactivate', delete: 'Delete',
    deactivateConfirm: 'Deactivate this game? It will immediately disappear from the public page, but its history will be preserved.',
    deleteConfirm: 'Permanently delete this game? This only works when it has no predictions, prize, result or assigned sponsor campaign.',
    deleteDraftConfirm: 'Remove this unpublished draft and its unused sponsor bookings? The sponsor company profiles will stay saved. This cannot be undone.',
    removeDraft: 'Remove draft',
    deleteNoWinner: 'Delete completed game', deletingNoWinner: 'Deleting game…',
    deleteNoWinnerConfirm: 'Permanently delete this completed game and its participant predictions? No exact-score winner was found. This cannot be undone.',
    editHint: 'Editing is available before kickoff while no predictions have been submitted. Upload a new logo only when it needs replacing.',
  },
  am: {
    heroKicker: 'ቀላል የጨዋታ ሂደት', heroTitle: 'ጨዋታውን እርስዎ ያዘጋጃሉ፤ የመዝጊያ ጊዜውን ስርዓቱ ይቆጣጠራል።',
    heroText: 'ሁለቱን ቡድኖች፣ አርማዎቻቸውንና የመጀመሪያ ሰዓቱን በ24 ሰዓት አቆጣጠር ያስገቡ። ግምት መቀበል ጨዋታው ሲጀምር በራስ-ሰር ይዘጋል። ከጨዋታው በኋላ ውጤቱን አስገብተው ቀድሞ የተላኩትን ትክክለኛ ግምቶች ይምረጡ።',
    create: 'አዲስ ጨዋታ ጨምር', close: 'ዝጋ', panelTitle: 'የውጤት ግምት ረቂቅ ፍጠር', competition: 'ውድድር',
    home: 'የሜዳው ቡድን', away: 'ተጋባዥ ቡድን', englishName: 'የቡድኑ ስም', amharicName: 'የቡድኑ ስም በአማርኛ',
    logo: 'የቡድኑ አርማ', date: 'የጨዋታው ቀን', time: 'የጨዋታው ሰዓት (24 ሰዓት)', publish: 'አስቀምጥና ስፖንሰሮችን አዘጋጅ', publishing: 'በማስቀመጥ ላይ…',
    required: 'ለጨዋታና ለአሸናፊ ባነሮች የሁለቱም ቡድን አርማና የአማርኛ ስም ያስፈልጋል።',
    all: 'ሁሉም ሁኔታዎች', search: 'ጨዋታ ወይም ቡድን ፈልግ', countdown: 'ግምት መቀበያው የሚዘጋው በ', closed: 'ጊዜው አልቋል — ግምት መቀበል ተዘግቷል',
    resultTitle: 'ጨዋታውን ያጠናቅቁ', resultHelp: 'የመጨረሻውን ይፋዊ ውጤት ያስገቡ፤ ስርዓቱም ቀድመው የተላኩትን ትክክለኛ ግምቶች ይመርጣል።',
    find: 'አሸናፊዎችን ፈልግ', finding: 'ግምቶችን በመፈተሽ ላይ…', winner: 'የተመረጡ አሸናፊዎች — በቀደመ ግምት ቅደም ተከተል',
    winnerCount: 'የአሸናፊዎች ብዛት', winnerCountHelp: 'ቀድመው የተላኩ ትክክለኛ ግምቶች በቅደም ተከተል ያሸንፋሉ።',
    noWinner: 'ይህን ውጤት በትክክል የገመተ ተሳታፊ የለም።', prepare: 'የውጤት ማስታወቂያ ባነር አዘጋጅ', preparing: 'ባነሩ በመዘጋጀት ላይ…',
    bannerReady: 'ለፌስቡክ ዝግጁ የሆነ ባነር ተዘጋጅቷል።', share: 'ባነሩንና የአሸናፊዎችን ስልኮች ወደ ቴሌግራም ላክ', sharing: 'ባነሩንና የመገናኛ መረጃዎችን በመላክ ላይ…', shared: 'ባነሩና የሁሉም አሸናፊዎች ስልኮች ወደ ቴሌግራም ተሰልፈዋል።',
    shareNoWinner: 'ያለ አሸናፊ የውጤት ባነሩን ወደ ቴሌግራም ላክ', sharedNoWinner: 'ያለ አሸናፊ የውጤት ባነሩ ወደ ቴሌግራም ተሰልፏል።',
    archivePending: 'ወደ ቴሌግራም ለመላክ ተሰልፏል። ሁለቱም መልዕክቶች ሲደርሱ ወደ መዝገቦች ማዛወሪያው ይታያል።',
    deliveryConfirmed: 'የቴሌግራም መላኩ ተረጋግጧል። አሁን ጨዋታውን ወደ መዝገቦች ማዛወር ይችላሉ።',
    archive: 'ከጨዋታዎች አስወግድና በመዝገቦች አስቀምጥ', archiving: 'ወደ መዝገቦች በማዛወር ላይ…',
    archiveConfirm: 'ይህን ጨዋታ ከጨዋታዎች ክፍል አስወግደው በመዝገቦች ውስጥ ማስቀመጥ ይፈልጋሉ?',
    openResult: 'ውጤት አስገባና አሸናፊ ፈልግ', hideResult: 'የውጤት ክፍሉን ደብቅ', kickoffWait: 'ውጤት ማስገባት ከጨዋታው መጀመሪያ በኋላ ይከፈታል።',
    phone: 'ስልክ', prediction: 'ግምት', submittedFirst: 'የተመረጠው ቀድሞ ትክክለኛ ግምት ባስገባበት ጊዜ ነው።',
    participantsChecked: 'የተፈተሹ ትክክለኛ ተሳታፊዎች', exactMatches: 'ትክክለኛ የውጤት ግምቶች',
    createError: 'ጨዋታውን ማተም አልተቻለም። መረጃውን አረጋግጠው ይሞክሩ።', actionError: 'ይህን ተግባር ማጠናቀቅ አልተቻለም።',
    draft: 'ረቂቅ', open: 'ክፍት', locked: 'ተዘግቷል', completed: 'ተጠናቋል', cancelled: 'ተሰርዟል',
    publishDraft: 'ጨዋታውን አትም', manageSponsors: 'ስፖንሰሮችን አዘጋጅ', publishHint: 'ዝግጁ የሆኑ ስፖንሰሮች ጨዋታው እንደታተመ ይታያሉ።', empty: 'ከዚህ እይታ ጋር የሚዛመድ ጨዋታ የለም።', kickoff: 'የጨዋታው መጀመሪያ', viewPublic: 'የሕዝብ ገጽ እይ',
    edit: 'ጨዋታውን አስተካክል', saveEdit: 'ለውጡን አስቀምጥ', savingEdit: 'ለውጡን በማስቀመጥ ላይ…', deactivate: 'አቦዝን', delete: 'ሰርዝ',
    deactivateConfirm: 'ይህን ጨዋታ ማቦዘን ይፈልጋሉ? ወዲያውኑ ከሕዝብ ገጹ ይወጣል፣ ታሪኩ ግን ይቀመጣል።',
    deleteConfirm: 'ይህን ጨዋታ ለዘላለም መሰረዝ ይፈልጋሉ? ግምት፣ ሽልማት፣ ውጤት ወይም የተመደበ ስፖንሰር ከሌለው ብቻ ይሰረዛል።',
    deleteDraftConfirm: 'ይህን ያልታተመ ረቂቅና ያልነቃ የስፖንሰር ምደባዎቹን ማስወገድ ይፈልጋሉ? የስፖንሰር ኩባንያዎች መረጃ ተቀምጦ ይቆያል። ይህን መመለስ አይቻልም።',
    removeDraft: 'ረቂቁን አስወግድ',
    deleteNoWinner: 'ያለ አሸናፊ የተጠናቀቀውን ጨዋታ ሰርዝ', deletingNoWinner: 'ጨዋታውን በመሰረዝ ላይ…',
    deleteNoWinnerConfirm: 'ትክክለኛ አሸናፊ ያልተገኘበትን ይህን የተጠናቀቀ ጨዋታና የተሳታፊዎቹን ግምቶች ለዘላለም ይሰርዙ? ይህ ተግባር መቀልበስ አይቻልም።',
    editHint: 'ጨዋታው ከመጀመሩና ግምት ከመግባቱ በፊት ብቻ ማስተካከል ይቻላል። አርማው ሲቀየር ብቻ አዲስ ፋይል ይምረጡ።',
  },
} as const;

export function GamesPage({ games, staff, loading, error, busyGameId, preview, onRefresh, onCreateAndPublish, onPublishDraft, onManageSponsors, onGameCompleted, onGameArchived, onEdit, onDeactivate, onDelete }: GamesPageProps) {
  const { locale } = useI18n();
  const c = workflowCopy[locale];
  const text = (key: Parameters<typeof adminText>[1]) => adminText(locale, key);
  const [showCreate, setShowCreate] = useState(false);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<PredictionGameStatus | 'all'>('all');
  const [actionError, setActionError] = useState<string | null>(null);
  const filtered = useMemo(() => games.filter((game) => {
    if (status !== 'all' && game.status !== status) return false;
    const query = search.trim().toLocaleLowerCase();
    return !query || [game.title, game.titleAm, game.match.homeTeam.name, game.match.homeTeam.nameAm, game.match.awayTeam.name, game.match.awayTeam.nameAm]
      .some((value) => value?.toLocaleLowerCase().includes(query));
  }), [games, search, status]);

  return <div className="admin-page-stack">
    <header className="admin-page-heading admin-page-heading--actions">
      <div><span className="admin-eyebrow">{text('gamesKicker')}</span><h1>{text('gamesTitle')}</h1><p>{c.heroText}</p></div>
      {staff.role === 'admin' ? <button className="admin-primary-button admin-primary-button--compact" type="button" onClick={() => setShowCreate((value) => !value)}><span>＋</span>{showCreate ? c.close : c.create}</button> : null}
    </header>
    <section className="admin-manual-flow">
      <div><span className="admin-eyebrow">{c.heroKicker}</span><h2>{c.heroTitle}</h2></div>
      <ol><li><b>1</b><span>Add teams + logos</span></li><li><b>2</b><span>Prepare sponsors</span></li><li><b>3</b><span>Publish + countdown</span></li><li><b>4</b><span>Result + winner</span></li></ol>
    </section>
    {showCreate ? <ManualGameForm onSubmit={async (payload) => {
      setActionError(null);
      try { await onCreateAndPublish(payload); setShowCreate(false); }
      catch { setActionError(c.createError); }
    }} /> : null}
    <section className="admin-game-toolbar">
      <label className="admin-search-field"><span>⌕</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={c.search} /></label>
      <select value={status} onChange={(event) => setStatus(event.target.value as PredictionGameStatus | 'all')}><option value="all">{c.all}</option><option value="published">{c.open}</option><option value="locked">{c.locked}</option><option value="completed">{c.completed}</option><option value="draft">{c.draft}</option></select>
      <button className="admin-icon-button" type="button" onClick={onRefresh}>↻</button>
    </section>
    {error || actionError ? <div className="admin-inline-error" role="alert"><span>{error || actionError}</span></div> : null}
    {loading ? <div className="admin-loading-state"><span className="admin-loader" />{text('loading')}</div> : null}
    {!loading && filtered.length === 0 ? <div className="admin-empty-state">{c.empty}</div> : null}
    <section className="admin-game-list">{filtered.map((game) => <ManualGameCard key={game.id} game={game} locale={locale} preview={preview} busy={busyGameId === game.id} canArchive={staff.role === 'admin'} onPublishDraft={onPublishDraft} onManageSponsors={onManageSponsors} onCompleted={onGameCompleted} onArchived={onGameArchived} onEdit={onEdit} onDeactivate={onDeactivate} onDelete={onDelete} />)}</section>
  </div>;
}

function ManualGameForm({ onSubmit }: { onSubmit: (payload: ManualGamePublishPayload) => Promise<void> }) {
  const { locale } = useI18n(); const c = workflowCopy[locale];
  const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  const [competition, setCompetition] = useState<ManualGamePublishPayload['competition']>('Premier League');
  const [home, setHome] = useState(''); const [homeAm, setHomeAm] = useState(''); const [homeLogo, setHomeLogo] = useState<File | null>(null);
  const [away, setAway] = useState(''); const [awayAm, setAwayAm] = useState(''); const [awayLogo, setAwayLogo] = useState<File | null>(null);
  const [date, setDate] = useState(tomorrow); const [time, setTime] = useState('20:00'); const [submitting, setSubmitting] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!homeLogo || !awayLogo) return; setSubmitting(true);
    try { await onSubmit({ competition, competitionAm: competitionNameAm(competition), homeTeam: home, homeTeamAm: homeAm, homeLogo, awayTeam: away, awayTeamAm: awayAm, awayLogo, kickoffAt: new Date(`${date}T${time}:00`).toISOString() }); }
    finally { setSubmitting(false); }
  }
  return <section className="admin-panel admin-create-panel"><div className="admin-panel-heading"><div><span className="admin-eyebrow">{c.create}</span><h2>{c.panelTitle}</h2></div></div>
    <form className="admin-create-form admin-manual-game-form" onSubmit={submit}>
      <label className="admin-form-span"><span>{c.competition}</span><select value={competition} onChange={(event) => setCompetition(event.target.value as ManualGamePublishPayload['competition'])}><option>Premier League</option><option>UEFA Champions League</option><option>LaLiga</option></select></label>
      <fieldset><legend>{c.home}</legend><label><span>{c.englishName}</span><input required value={home} onChange={(event) => setHome(event.target.value)} /></label><label><span>{c.amharicName}</span><input required lang="am" value={homeAm} onChange={(event) => setHomeAm(event.target.value)} /></label><LogoInput label={c.logo} file={homeLogo} onChange={setHomeLogo} /></fieldset>
      <fieldset><legend>{c.away}</legend><label><span>{c.englishName}</span><input required value={away} onChange={(event) => setAway(event.target.value)} /></label><label><span>{c.amharicName}</span><input required lang="am" value={awayAm} onChange={(event) => setAwayAm(event.target.value)} /></label><LogoInput label={c.logo} file={awayLogo} onChange={setAwayLogo} /></fieldset>
      <label><span>{c.date}</span><input required type="date" min={new Date().toISOString().slice(0, 10)} value={date} onChange={(event) => setDate(event.target.value)} /></label>
      <label><span>{c.time}</span><input required type="time" step="60" value={time} onChange={(event) => setTime(event.target.value)} /></label>
      <p className="admin-automation-note admin-form-span"><span>✓</span>{c.required}</p>
      <div className="admin-form-actions admin-form-span"><button className="admin-primary-button" type="submit" disabled={submitting || !homeLogo || !awayLogo}>{submitting ? c.publishing : c.publish}</button></div>
    </form>
  </section>;
}

function LogoInput({ label, file, onChange, required = true, existingUrl = null }: { label: string; file: File | null; onChange: (file: File | null) => void; required?: boolean; existingUrl?: string | null }) {
  const preview = useMemo(() => file ? URL.createObjectURL(file) : existingUrl, [existingUrl, file]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  return <label className="admin-logo-input"><span>{label}</span><div>{preview ? <img src={preview} alt="" /> : <i>＋</i>}<input required={required} type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => onChange(event.target.files?.[0] ?? null)} /><b>{file?.name || (existingUrl ? `${label} ✓` : label)}</b></div></label>;
}

function ManualGameCard({ game, locale, preview, busy, canArchive, onPublishDraft, onManageSponsors, onCompleted, onArchived, onEdit, onDeactivate, onDelete }: { game: AdminPredictionGame; locale: 'en' | 'am'; preview: boolean; busy: boolean; canArchive: boolean; onPublishDraft: (id: string, winnerLimit: number) => Promise<void>; onManageSponsors: (id: string) => void; onCompleted: (id: string) => void; onArchived: (record: AdminGameRecord) => void; onEdit: (id: string, payload: ManualGameEditPayload) => Promise<void>; onDeactivate: (id: string) => Promise<void>; onDelete: (id: string) => Promise<void> }) {
  const c = workflowCopy[locale]; const countdown = useKickoffCountdown(game.match.kickoffAt); const [showOutcome, setShowOutcome] = useState(game.status === 'completed'); const [editing, setEditing] = useState(false); const [actionError, setActionError] = useState<string | null>(null); const [winnerLimit, setWinnerLimit] = useState(game.winnerLimit);
  const statusLabel = game.status === 'draft' ? c.draft : game.status === 'published' && countdown.expired ? c.locked : game.status === 'published' ? c.open : game.status === 'locked' ? c.locked : game.status === 'completed' ? c.completed : c.cancelled;
  const name = (team: AdminPredictionGame['match']['homeTeam']) => locale === 'am' ? team.nameAm || team.name : team.name;
  return <article className="admin-game-card admin-game-card--manual">
    <div className="admin-game-card__topline"><span className={`admin-status admin-status--${game.status}`}>{statusLabel}</span>{game.isFeatured ? <span className="admin-featured-badge">★</span> : null}</div>
    <div className="admin-game-card__heading"><div><span>{locale === 'am' ? game.match.competitionNameAm || game.match.competitionName : game.match.competitionName}</span><h2>{locale === 'am' ? game.titleAm || game.title : game.title}</h2></div></div>
    <div className="admin-team-matchup"><TeamLogo url={game.match.homeTeam.crestUrl} name={name(game.match.homeTeam)} /><span>VS</span><TeamLogo url={game.match.awayTeam.crestUrl} name={name(game.match.awayTeam)} /></div>
    <div className={`admin-kickoff-countdown${countdown.expired ? ' is-expired' : ''}`}><div><span>{countdown.expired ? c.closed : c.countdown}</span><strong>{countdown.expired ? '00:00:00' : countdown.label}</strong></div><small>{c.kickoff}: {new Date(game.match.kickoffAt).toLocaleString(locale === 'am' ? 'am-ET' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short', hour12: false })}</small></div>
    {game.status === 'draft' ? <div className="admin-draft-actions"><p>{c.publishHint}</p><label className="admin-winner-limit"><span>{c.winnerCount}</span><select value={winnerLimit} onChange={(event) => setWinnerLimit(Number(event.target.value))}>{[1, 2, 3, 4, 5].map((value) => <option key={value} value={value}>{value}</option>)}</select><small>{c.winnerCountHelp}</small></label><div><button className="admin-secondary-button" type="button" onClick={() => onManageSponsors(game.id)}>◎ {c.manageSponsors}</button><button className="admin-primary-button admin-primary-button--compact" disabled={busy} type="button" onClick={() => void onPublishDraft(game.id, winnerLimit)}>{c.publishDraft}</button></div></div> : null}
    {game.status !== 'draft' && game.status !== 'cancelled' ? <div className="admin-card-actions"><a href={preview ? '/?preview=1' : '/'} target="_blank" rel="noreferrer">{c.viewPublic} ↗</a><button className="admin-secondary-button" type="button" disabled={!countdown.expired && game.status !== 'completed'} onClick={() => setShowOutcome((value) => !value)}>{showOutcome ? c.hideResult : c.openResult}</button></div> : null}
    <div className="admin-game-management">
      {game.status === 'published' && !countdown.expired ? <button type="button" disabled={busy} onClick={() => setEditing((value) => !value)}>✎ {c.edit}</button> : null}
      {['published', 'locked'].includes(game.status) ? <button className="is-warning" type="button" disabled={busy} onClick={() => { if (window.confirm(c.deactivateConfirm)) void onDeactivate(game.id).catch((error: unknown) => setActionError(error instanceof Error ? error.message : c.actionError)); }}>⊘ {c.deactivate}</button> : null}
      {game.status !== 'completed' ? <button className="is-danger" type="button" disabled={busy} onClick={() => { if (window.confirm(game.status === 'draft' ? c.deleteDraftConfirm : c.deleteConfirm)) void onDelete(game.id).catch((error: unknown) => setActionError(error instanceof Error ? error.message : c.actionError)); }}>⌫ {game.status === 'draft' ? c.removeDraft : c.delete}</button> : null}
    </div>
    {editing ? <EditGameForm game={game} onSubmit={async (payload) => { setActionError(null); try { await onEdit(game.id, payload); setEditing(false); } catch (error) { setActionError(error instanceof Error ? error.message : c.actionError); } }} /> : null}
    {actionError ? <p className="admin-form-error" role="alert">{actionError}</p> : null}
    {!countdown.expired && game.status !== 'completed' ? <p className="admin-result-wait">{c.kickoffWait}</p> : null}
    {showOutcome ? <OutcomePanel game={game} locale={locale} preview={preview} canArchive={canArchive} onCompleted={onCompleted} onArchived={onArchived} onDelete={onDelete} /> : null}
  </article>;
}

function TeamLogo({ url, name }: { url: string | null; name: string }) { return <div><span>{url ? <img src={url} alt="" /> : name.slice(0, 2)}</span><strong>{name}</strong></div>; }

function EditGameForm({ game, onSubmit }: { game: AdminPredictionGame; onSubmit: (payload: ManualGameEditPayload) => Promise<void> }) {
  const { locale } = useI18n(); const c = workflowCopy[locale];
  const kickoff = new Date(game.match.kickoffAt);
  const initialDate = `${kickoff.getFullYear()}-${String(kickoff.getMonth() + 1).padStart(2, '0')}-${String(kickoff.getDate()).padStart(2, '0')}`;
  const initialTime = `${String(kickoff.getHours()).padStart(2, '0')}:${String(kickoff.getMinutes()).padStart(2, '0')}`;
  const [competition, setCompetition] = useState<ManualGameEditPayload['competition']>(game.match.competitionName.includes('Champions') ? 'UEFA Champions League' : /la\s?liga/i.test(game.match.competitionName) ? 'LaLiga' : 'Premier League');
  const [home, setHome] = useState(game.match.homeTeam.name); const [homeAm, setHomeAm] = useState(game.match.homeTeam.nameAm ?? ''); const [homeLogo, setHomeLogo] = useState<File | null>(null);
  const [away, setAway] = useState(game.match.awayTeam.name); const [awayAm, setAwayAm] = useState(game.match.awayTeam.nameAm ?? ''); const [awayLogo, setAwayLogo] = useState<File | null>(null);
  const [date, setDate] = useState(initialDate); const [time, setTime] = useState(initialTime); const [saving, setSaving] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true);
    try {
      await onSubmit({
        competition,
        competitionAm: competitionNameAm(competition),
        homeTeam: home, homeTeamAm: homeAm, homeLogo, homeLogoUrl: game.match.homeTeam.crestUrl,
        awayTeam: away, awayTeamAm: awayAm, awayLogo, awayLogoUrl: game.match.awayTeam.crestUrl,
        kickoffAt: new Date(`${date}T${time}:00`).toISOString(),
      });
    } finally { setSaving(false); }
  }
  return <form className="admin-edit-game-form" onSubmit={submit}>
    <div><h3>{c.edit}</h3><p>{c.editHint}</p></div>
    <label><span>{c.competition}</span><select value={competition} onChange={(event) => setCompetition(event.target.value as ManualGameEditPayload['competition'])}><option>Premier League</option><option>UEFA Champions League</option><option>LaLiga</option></select></label>
    <fieldset><legend>{c.home}</legend><label><span>{c.englishName}</span><input required value={home} onChange={(event) => setHome(event.target.value)} /></label><label><span>{c.amharicName}</span><input required lang="am" value={homeAm} onChange={(event) => setHomeAm(event.target.value)} /></label><LogoInput label={c.logo} file={homeLogo} existingUrl={game.match.homeTeam.crestUrl} required={false} onChange={setHomeLogo} /></fieldset>
    <fieldset><legend>{c.away}</legend><label><span>{c.englishName}</span><input required value={away} onChange={(event) => setAway(event.target.value)} /></label><label><span>{c.amharicName}</span><input required lang="am" value={awayAm} onChange={(event) => setAwayAm(event.target.value)} /></label><LogoInput label={c.logo} file={awayLogo} existingUrl={game.match.awayTeam.crestUrl} required={false} onChange={setAwayLogo} /></fieldset>
    <div className="admin-edit-time"><label><span>{c.date}</span><input required type="date" min={new Date().toISOString().slice(0, 10)} value={date} onChange={(event) => setDate(event.target.value)} /></label><label><span>{c.time}</span><input required type="time" step="60" value={time} onChange={(event) => setTime(event.target.value)} /></label></div>
    <button className="admin-primary-button" type="submit" disabled={saving}>{saving ? c.savingEdit : c.saveEdit}</button>
  </form>;
}

function OutcomePanel({ game, locale, preview, canArchive, onCompleted, onArchived, onDelete }: { game: AdminPredictionGame; locale: 'en' | 'am'; preview: boolean; canArchive: boolean; onCompleted: (id: string) => void; onArchived: (record: AdminGameRecord) => void; onDelete: (id: string) => Promise<void> }) {
  const c = workflowCopy[locale]; const [homeScore, setHomeScore] = useState(0); const [awayScore, setAwayScore] = useState(0); const [winners, setWinners] = useState<AdminPrizeWinner[]>([]);
  const [noWinnerBannerId, setNoWinnerBannerId] = useState<string | null>(null); const [selectedPrizeId, setSelectedPrizeId] = useState<string | null>(null);
  const [resultSummary, setResultSummary] = useState<VerifiedGameResult | null>(null);
  const [busy, setBusy] = useState<'winner' | 'banner' | 'telegram' | 'archive' | 'delete' | null>(null); const [message, setMessage] = useState<string | null>(null); const [bannerUrl, setBannerUrl] = useState<string | null>(null); const [shared, setShared] = useState(false); const [deliveryReady, setDeliveryReady] = useState(false);
  useEffect(() => {
    if (preview || game.status !== 'completed') return;
    const controller = new AbortController();
    void fetchVerifiedGameResult(game.id, controller.signal).then((result) => {
      if (!result) return;
      setHomeScore(result.homeScore); setAwayScore(result.awayScore); setResultSummary(result);
    }).catch(() => undefined);
    return () => controller.abort();
  }, [game.id, game.status, preview]);
  useEffect(() => {
    if (preview || game.status !== 'completed') return;
    const controller = new AbortController();
    let timeoutId: number | undefined;
    const check = async () => {
      try {
        const readiness = await fetchGameArchiveReadiness(game.id, controller.signal);
        if (readiness.status === 'ready') {
          setShared(true); setDeliveryReady(true); setMessage(c.deliveryConfirmed);
        } else if (readiness.status === 'pending') {
          setShared(true); setMessage(c.archivePending);
          timeoutId = window.setTimeout(() => void check(), 1_500);
        }
      } catch (error) {
        if ((error as Error).name !== 'AbortError') setMessage(error instanceof Error ? error.message : c.actionError);
      }
    };
    void check();
    return () => { controller.abort(); if (timeoutId !== undefined) window.clearTimeout(timeoutId); };
  }, [c.actionError, c.archivePending, c.deliveryConfirmed, game.id, game.status, preview]);
  const primaryWinner = winners[0] ?? null;
  const resultBannerId = primaryWinner?.bannerId ?? noWinnerBannerId;
  const selectionComplete = winners.length > 0 || noWinnerBannerId !== null;
  async function waitForWinnerBanner(bannerId: string | null): Promise<string> {
    if (!bannerId) throw new Error(c.actionError);
    let retriedFailedBanner = false;
    for (let attempt = 0; attempt < 30; attempt += 1) {
      const banner = (await fetchBannerOperations()).find((item) => item.id === bannerId);
      if (banner?.status === 'ready' && banner.publicUrl) return banner.publicUrl;
      if (banner?.status === 'failed') {
        if (retriedFailedBanner) {
          throw new Error(banner.errorMessage || c.actionError);
        }
        await retryBannerOperation(banner.id);
        retriedFailedBanner = true;
      }
      await new Promise((resolve) => window.setTimeout(resolve, 1_000));
    }
    throw new Error(c.preparing);
  }
  async function findWinner() { setBusy('winner'); setMessage(null); try {
    if (preview) {
      const createdAt = new Date().toISOString();
      setWinners(Array.from({ length: game.winnerLimit }, (_, index) => ({ id: crypto.randomUUID(), prizeId: crypto.randomUUID(), participantId: crypto.randomUUID(), predictionId: crypto.randomUUID(), displayName: ['Abebe Kebede', 'Mekdes T.', 'Sami A.', 'Hanna M.', 'Biruk G.'][index]!, phoneNumber: `+251 91 234 567${index}`, predictedHomeScore: homeScore, predictedAwayScore: awayScore, predictionSubmittedAt: new Date(Date.now() + (index * 1_000)).toISOString(), status: 'selected', selectedAt: createdAt, contactedAt: null, contactNotes: null, announcedAt: null, bannerId: index === 0 ? crypto.randomUUID() : null }))); onCompleted(game.id); return;
    }
    const verified = await verifyGameResult(game.id, homeScore, awayScore); setResultSummary(verified); onCompleted(game.id);
    const prizes = await fetchPrizes(game.id); let prize = selectPrizeForWinnerLookup(prizes);
    if (!prize) prize = await createPrize({ predictionGameId: game.id, title: 'Match winner prize', titleAm: 'የጨዋታው አሸናፊ ሽልማት', description: 'Prize arranged and delivered directly by the programme administrator.' });
    if (prize.status === 'draft') prize = await activatePrize(prize.id);
    const selection = await selectPrizeWinner(prize.id); setWinners(selection.winners); setNoWinnerBannerId(selection.noWinnerBannerId); setSelectedPrizeId(selection.prizeId);
    if (selection.winners.length === 0) setMessage(c.noWinner);
  } catch (error) { setMessage(error instanceof Error ? error.message : c.actionError); } finally { setBusy(null); } }
  async function prepareBanner() { if (!resultBannerId) return; setBusy('banner'); setMessage(null); try {
    if (preview) { setBannerUrl('/assets/all-sport-logo.webp'); return; }
    setBannerUrl(await waitForWinnerBanner(resultBannerId));
  } catch (error) { setMessage(error instanceof Error ? error.message : c.actionError); } finally { setBusy(null); } }
  async function deleteCompletedWithoutWinner() {
    if (!window.confirm(c.deleteNoWinnerConfirm)) return;
    setBusy('delete'); setMessage(null);
    try { await onDelete(game.id); }
    catch (error) { setMessage(error instanceof Error ? error.message : c.actionError); setBusy(null); }
  }
  async function share() {
    if (!primaryWinner && !selectedPrizeId) return;
    setBusy('telegram'); setMessage(null);
    try {
      if (preview) {
        setShared(true); setDeliveryReady(true); setMessage(c.deliveryConfirmed);
        return;
      }
      if (!bannerUrl) setBannerUrl(await waitForWinnerBanner(resultBannerId));
      if (primaryWinner) await sharePrizeWinnerToTelegram(primaryWinner.id);
      else await shareNoWinnerToTelegram(selectedPrizeId!);
      setShared(true);
      for (let attempt = 0; attempt < 15; attempt += 1) {
        await new Promise((resolve) => window.setTimeout(resolve, 1_000));
        const readiness = await fetchGameArchiveReadiness(game.id);
        if (readiness.status === 'ready') {
          setDeliveryReady(true); setMessage(c.deliveryConfirmed); return;
        }
      }
      setMessage(c.archivePending);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : c.actionError);
    } finally { setBusy(null); }
  }
  async function archiveGame() {
    if (!deliveryReady || !window.confirm(c.archiveConfirm)) return;
    setBusy('archive'); setMessage(null);
    try {
      if (preview) {
        onArchived({
          gameId: game.id,
          title: game.title,
          titleAm: game.titleAm,
          competitionName: game.match.competitionName,
          competitionNameAm: game.match.competitionNameAm,
          kickoffAt: game.match.kickoffAt,
          archivedAt: new Date().toISOString(),
          homeTeam: { ...game.match.homeTeam, score: homeScore },
          awayTeam: { ...game.match.awayTeam, score: awayScore },
          participantCount: 1_842,
          exactPredictionCount: 14,
          winnerNames: winners.map((winner) => winner.displayName),
          winnerBannerUrl: bannerUrl,
        });
        return;
      }
      await archiveCompletedGame(game.id);
      const record = (await fetchAdminGameRecords()).find((item) => item.gameId === game.id);
      if (!record) throw new Error(c.actionError);
      onArchived(record);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : c.actionError);
    } finally { setBusy(null); }
  }
  return <section className="admin-outcome-panel"><div><h3>{c.resultTitle}</h3><p>{c.resultHelp}</p></div>
    <div className="admin-result-entry"><label><span>{game.match.homeTeam.name}</span><input type="number" min="0" max="99" value={homeScore} onChange={(event) => setHomeScore(Number(event.target.value))} /></label><b>:</b><label><span>{game.match.awayTeam.name}</span><input type="number" min="0" max="99" value={awayScore} onChange={(event) => setAwayScore(Number(event.target.value))} /></label></div>
    {resultSummary ? <div className="admin-result-participant-summary"><span><b>{resultSummary.scoredPredictions}</b>{c.participantsChecked}</span><span><b>{resultSummary.exactPredictions}</b>{c.exactMatches}</span></div> : null}
    {!selectionComplete ? <button className="admin-primary-button" type="button" disabled={busy !== null} onClick={() => void findWinner()}>{busy === 'winner' ? c.finding : c.find}</button> : winners.length > 0 ? <div className="admin-winner-result"><span>★</span><div><small>{c.winner}</small>{winners.map((winner, index) => <div className="admin-winner-result__entry" key={winner.id}><h4>{index + 1}. {winner.displayName}</h4><p>{c.phone}: <a href={`tel:${winner.phoneNumber}`}>{winner.phoneNumber}</a></p><p>{c.prediction}: {winner.predictedHomeScore} - {winner.predictedAwayScore}</p></div>)}<em>{c.submittedFirst}</em></div></div> : <div className="admin-winner-result"><span>○</span><div><h4>{c.noWinner}</h4></div></div>}
    {selectionComplete ? <div className="admin-winner-actions"><button className="admin-secondary-button" type="button" disabled={busy !== null || Boolean(bannerUrl)} onClick={() => void prepareBanner()}>{busy === 'banner' ? c.preparing : bannerUrl ? c.bannerReady : c.prepare}</button><button className="admin-primary-button" type="button" disabled={busy !== null || shared || deliveryReady} onClick={() => void share()}>{busy === 'telegram' ? c.sharing : shared || deliveryReady ? (primaryWinner ? c.shared : c.sharedNoWinner) : (primaryWinner ? c.share : c.shareNoWinner)}</button></div> : null}
    {deliveryReady && canArchive ? <div className="admin-archive-ready" role="status"><span>✓</span><div><strong>{c.deliveryConfirmed}</strong><button className="admin-primary-button" type="button" disabled={busy !== null} onClick={() => void archiveGame()}>{busy === 'archive' ? c.archiving : c.archive}</button></div></div> : null}
    {winners.length === 0 && game.status === 'completed' && resultSummary?.exactPredictions === 0 ? <button className="admin-secondary-button admin-delete-no-winner" type="button" disabled={busy !== null} onClick={() => void deleteCompletedWithoutWinner()}>{busy === 'delete' ? c.deletingNoWinner : `⌫ ${c.deleteNoWinner}`}</button> : null}
    {bannerUrl ? <a className="admin-winner-banner-preview" href={bannerUrl} target="_blank" rel="noreferrer"><img src={bannerUrl} alt={c.bannerReady} /><span>{c.bannerReady} ↗</span></a> : null}
    {message ? <p className="admin-form-error" role="status">{message}</p> : null}
  </section>;
}

function competitionNameAm(competition: ManualGamePublishPayload['competition']): string {
  if (competition === 'Premier League') return 'ፕሪሚየር ሊግ';
  if (competition === 'UEFA Champions League') return 'ዩኤፋ ሻምፒዮንስ ሊግ';
  return 'ላሊጋ';
}

function useKickoffCountdown(kickoffAt: string) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const id = window.setInterval(() => setNow(Date.now()), 1_000); return () => window.clearInterval(id); }, [kickoffAt]);
  const remaining = Math.max(0, Date.parse(kickoffAt) - now); const total = Math.floor(remaining / 1000);
  return { expired: remaining === 0, label: `${Math.floor(total / 86400)}d ${String(Math.floor(total % 86400 / 3600)).padStart(2, '0')}h ${String(Math.floor(total % 3600 / 60)).padStart(2, '0')}m ${String(total % 60).padStart(2, '0')}s` };
}
