import type { AdminPredictionGame, StaffAccount } from '@kickoff/shared';
import { type FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { useI18n } from '../../i18n';
import {
  AdminApiError,
  configureTelegramBot,
  connectTelegramUsername,
  disconnectTelegram,
  fetchBannerOperations,
  fetchNotificationOperations,
  fetchTelegramSettings,
  queueTelegramTest,
  retryBannerOperation,
  retryNotificationOperation,
  type BannerOperationRecord,
  type NotificationOperationRecord,
  type TelegramSettingsRecord,
} from './admin.api';
import { telegramText } from './telegram.copy';
import { previewBannerOperations, previewNotificationOperations, previewTelegramSettings } from './telegram.preview';

interface TelegramPageProps {
  staff: StaffAccount;
  games: AdminPredictionGame[];
  preview: boolean;
}

type NotificationFilter = 'all' | NotificationOperationRecord['status'];
type BannerFilter = 'all' | BannerOperationRecord['status'];

export function TelegramPage({ staff, games, preview }: TelegramPageProps) {
  const { locale } = useI18n();
  const text = (key: Parameters<typeof telegramText>[1]) => telegramText(locale, key);
  const [settings, setSettings] = useState<TelegramSettingsRecord>({
    chatId: null,
    username: null,
    enabled: false,
    botConfigured: false,
    botUsername: null,
  });
  const [username, setUsername] = useState('');
  const [botUsername, setBotUsername] = useState('');
  const [botToken, setBotToken] = useState('');
  const [showBotToken, setShowBotToken] = useState(false);
  const [notifications, setNotifications] = useState<NotificationOperationRecord[]>([]);
  const [banners, setBanners] = useState<BannerOperationRecord[]>([]);
  const [notificationFilter, setNotificationFilter] = useState<NotificationFilter>('all');
  const [bannerFilter, setBannerFilter] = useState<BannerFilter>('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const dateLocale = locale === 'am' ? 'am-ET' : 'en-GB';

  const loadOperations = useCallback(async (signal?: AbortSignal) => {
    if (staff.role !== 'admin') return;
    if (preview) {
      setNotifications(previewNotificationOperations);
      setBanners(previewBannerOperations);
      return;
    }
    const [nextNotifications, nextBanners] = await Promise.all([
      fetchNotificationOperations(signal),
      fetchBannerOperations(signal),
    ]);
    setNotifications(nextNotifications);
    setBanners(nextBanners);
  }, [preview, staff.role]);

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      if (preview) {
        setSettings(previewTelegramSettings);
        setUsername(previewTelegramSettings.username ? `@${previewTelegramSettings.username}` : '');
        setBotUsername(previewTelegramSettings.botUsername ? `@${previewTelegramSettings.botUsername}` : '');
        await loadOperations(signal);
      } else {
        const nextSettings = await fetchTelegramSettings(signal);
        setSettings(nextSettings);
        setUsername(nextSettings.username ? `@${nextSettings.username}` : '');
        setBotUsername(nextSettings.botUsername ? `@${nextSettings.botUsername}` : '');
        await loadOperations(signal);
      }
    } catch (caught) {
      if ((caught as Error).name !== 'AbortError') setError(text('settingsError'));
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, [preview, loadOperations, locale]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  useEffect(() => {
    if (preview || staff.role !== 'admin') return;
    const timer = window.setInterval(() => void loadOperations(), 30_000);
    return () => window.clearInterval(timer);
  }, [loadOperations, preview, staff.role]);

  async function refreshOperationStatus() {
    setRefreshing(true);
    setError(null);
    try {
      await loadOperations();
    } catch {
      setError(text('jobError'));
    } finally {
      setRefreshing(false);
    }
  }

  const filteredNotifications = useMemo(
    () => notifications.filter((item) => notificationFilter === 'all' || item.status === notificationFilter),
    [notifications, notificationFilter],
  );
  const filteredBanners = useMemo(
    () => banners.filter((item) => bannerFilter === 'all' || item.status === bannerFilter),
    [banners, bannerFilter],
  );
  const pendingCount = notifications.filter((item) => item.status === 'pending').length
    + banners.filter((item) => item.status === 'queued' || item.status === 'generating').length;
  const failedCount = notifications.filter((item) => item.status === 'failed').length
    + banners.filter((item) => item.status === 'failed').length;
  const sentCount = notifications.filter((item) => item.status === 'sent').length;

  async function saveBotConfiguration(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy('bot');
    setError(null);
    setSuccess(null);
    try {
      const nextSettings = preview
        ? {
            ...previewTelegramSettings,
            botConfigured: true,
            botUsername: botUsername.trim().replace(/^@/u, '') || 'AllSportScoreBot',
          }
        : await configureTelegramBot({
            botUsername: botUsername.trim(),
            botToken: botToken.trim(),
          });
      setSettings(nextSettings);
      setBotUsername(nextSettings.botUsername ? `@${nextSettings.botUsername}` : '');
      setBotToken('');
      setShowBotToken(false);
      setSuccess(text('botConfiguredSuccess'));
    } catch (caught) {
      setError(caught instanceof AdminApiError ? caught.message : text('settingsError'));
    } finally {
      setBusy(null);
    }
  }

  async function connectTelegram(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy('connect');
    setError(null);
    setSuccess(null);
    try {
      const nextSettings = preview
        ? {
            ...previewTelegramSettings,
            username: username.trim().replace(/^@/u, '') || 'allsport_admin',
            enabled: true,
          }
        : await connectTelegramUsername(username.trim());
      setSettings(nextSettings);
      setUsername(nextSettings.username ? `@${nextSettings.username}` : '');
      setSuccess(text('saved'));
    } catch (caught) {
      setError(caught instanceof AdminApiError ? caught.message : text('settingsError'));
    } finally {
      setBusy(null);
    }
  }

  async function disconnect() {
    setBusy('disconnect');
    setError(null);
    setSuccess(null);
    try {
      const nextSettings = preview
        ? { ...previewTelegramSettings, chatId: null, username: null, enabled: false }
        : await disconnectTelegram();
      setSettings(nextSettings);
      setUsername('');
      setSuccess(text('disconnectedSuccess'));
    } catch (caught) {
      setError(caught instanceof AdminApiError ? caught.message : text('settingsError'));
    } finally {
      setBusy(null);
    }
  }

  async function sendTest() {
    setBusy('test');
    setError(null);
    setSuccess(null);
    try {
      if (!preview) await queueTelegramTest();
      if (preview) {
        setNotifications((current) => [{
          id: crypto.randomUUID(),
          staffDisplayName: staff.displayName,
          type: 'game_published',
          bannerId: null,
          status: 'pending',
          attempts: 0,
          nextAttemptAt: new Date().toISOString(),
          sentAt: null,
          errorMessage: null,
          createdAt: new Date().toISOString(),
        }, ...current]);
      }
      setSuccess(text('testQueued'));
    } catch {
      setError(text('testError'));
    } finally {
      setBusy(null);
    }
  }

  async function retryNotification(item: NotificationOperationRecord) {
    setBusy(item.id);
    setError(null);
    try {
      if (!preview) await retryNotificationOperation(item.id);
      setNotifications((current) => current.map((entry) => entry.id === item.id ? {
        ...entry, status: 'pending', attempts: 0, nextAttemptAt: new Date().toISOString(), errorMessage: null,
      } : entry));
    } catch {
      setError(text('jobError'));
    } finally {
      setBusy(null);
    }
  }

  async function retryBanner(item: BannerOperationRecord) {
    setBusy(item.id);
    setError(null);
    try {
      if (!preview) await retryBannerOperation(item.id);
      setBanners((current) => current.map((entry) => entry.id === item.id ? {
        ...entry, status: 'queued', errorMessage: null, updatedAt: new Date().toISOString(),
      } : entry));
    } catch {
      setError(text('jobError'));
    } finally {
      setBusy(null);
    }
  }

  function formatDate(value: string): string {
    return new Intl.DateTimeFormat(dateLocale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
  }

  function gameName(id: string): string {
    const game = games.find((item) => item.id === id);
    return game ? (locale === 'am' ? game.titleAm || game.title : game.title) : `#${id.slice(0, 8)}`;
  }

  const notificationType = (type: NotificationOperationRecord['type']) => text({
    game_published: 'gamePublished', winner_selected: 'winnerSelected', banner_ready: 'bannerReady', generation_failed: 'generationFailed',
  }[type] as Parameters<typeof telegramText>[1]);
  const bannerType = (type: BannerOperationRecord['type']) => text(type === 'game_promo' ? 'gamePromo' : 'winnerAnnouncement');
  const notificationStatus = (status: NotificationOperationRecord['status']) => text(status);
  const bannerStatus = (status: BannerOperationRecord['status']) => text(status);
  const connected = settings.enabled && Boolean(settings.chatId);
  const botLink = settings.botUsername ? `https://t.me/${settings.botUsername}` : null;

  return (
    <div className="admin-page-stack telegram-page">
      <header className="admin-page-heading admin-page-heading--actions">
        <div><span className="admin-eyebrow">{text('kicker')}</span><h1>{text('title')}</h1><p>{text('intro')}</p></div>
        {preview ? <span className="admin-preview-badge">● {text('preview')}</span> : null}
      </header>

      <section className="admin-stat-grid telegram-stat-grid" aria-label={text('operationsTitle')}>
        <article className="admin-stat-card admin-stat-card--cyan"><span>{connected ? text('connected') : text('disconnected')}</span><strong>{connected ? '✓' : '—'}</strong></article>
        <article className="admin-stat-card admin-stat-card--blue"><span>{text('pendingJobs')}</span><strong>{pendingCount}</strong></article>
        <article className="admin-stat-card admin-stat-card--gold"><span>{text('failedJobs')}</span><strong>{failedCount}</strong></article>
        <article className="admin-stat-card admin-stat-card--silver"><span>{text('sentToday')}</span><strong>{sentCount}</strong></article>
      </section>

      {error ? <div className="admin-inline-error" role="alert"><span>{error}</span><button type="button" onClick={() => setError(null)}>×</button></div> : null}
      {success ? <div className="telegram-success" role="status"><span>✓</span><strong>{success}</strong><button type="button" onClick={() => setSuccess(null)}>×</button></div> : null}
      {loading ? <div className="admin-loading-state"><span className="admin-loader" /><span>{text('refreshing')}</span></div> : null}

      {!loading ? (
        <div className="telegram-layout">
          <section className="admin-panel telegram-settings-panel">
            <div className="telegram-section-heading"><div><span className="admin-eyebrow">{text('connectionKicker')}</span><h2>{text('connectionTitle')}</h2><p>{text('connectionHelp')}</p></div><span className={`telegram-connection-badge${connected ? ' is-connected' : ''}`}>{connected ? '● ' + text('connected') : '○ ' + text('disconnected')}</span></div>
            <div className="telegram-security-note"><span>⌾</span><strong>{text('botTokenSafe')}</strong></div>
            <ol className="telegram-connect-steps"><li><span>1</span><p>{text('stepOne')}</p></li><li><span>2</span><p>{text('stepTwo')}</p></li><li><span>3</span><p>{text('stepThree')}</p></li></ol>
            {!settings.botConfigured ? <div className="telegram-configuration-warning" role="status">{text('botNotConfigured')}</div> : null}
            <div className="telegram-bot-actions">
              <a className="admin-secondary-button" href="https://t.me/BotFather" target="_blank" rel="noreferrer">{text('botFather')}</a>
              {botLink ? <a className="admin-secondary-button" href={botLink} target="_blank" rel="noreferrer">{text('openBot').replace('{bot}', settings.botUsername ?? '')}</a> : null}
            </div>
            {staff.role === 'admin' ? (
              <section className="telegram-bot-setup">
                <div className="telegram-bot-setup__heading">
                  <div><span className="admin-eyebrow">{text('botSetupKicker')}</span><h3>{text('botSetupTitle')}</h3><p>{text('botSetupHelp')}</p></div>
                  {settings.botConfigured && settings.botUsername ? <strong>✓ {text('botConfiguredAs').replace('{bot}', settings.botUsername)}</strong> : null}
                </div>
                <form className="telegram-bot-form" onSubmit={saveBotConfiguration}>
                  <label><span>{text('botUsername')}</span><input required pattern="@?[A-Za-z][A-Za-z0-9_]{1,28}[Bb][Oo][Tt]" placeholder="@AllSportScoreBot" value={botUsername} onChange={(event) => setBotUsername(event.target.value)} /><small>{text('botUsernameHelp')}</small></label>
                  <label><span>{text('botToken')}</span><div className="telegram-token-input"><input required type={showBotToken ? 'text' : 'password'} autoComplete="new-password" placeholder={settings.botConfigured ? '••••••••••••••••••••' : '123456789:AA...'} value={botToken} onChange={(event) => setBotToken(event.target.value)} /><button type="button" onClick={() => setShowBotToken((current) => !current)}>{showBotToken ? text('hideToken') : text('showToken')}</button></div><small>{text('botTokenHelp')}</small></label>
                  <button className="admin-primary-button" type="submit" disabled={busy === 'bot'}>{busy === 'bot' ? text('configuringBot') : text('configureBot')}</button>
                </form>
              </section>
            ) : null}
            <form className="telegram-settings-form" onSubmit={connectTelegram}>
              <label><span>{text('username')}</span><input required pattern="@?[A-Za-z][A-Za-z0-9_]{4,31}" placeholder="@girma_admin" value={username} onChange={(event) => setUsername(event.target.value)} disabled={connected} /><small>{connected && settings.username ? text('connectedAs').replace('{username}', settings.username) : text('usernameHelp')}</small></label>
              <div className="telegram-settings-actions">
                {!connected ? <button className="admin-primary-button" type="submit" disabled={!settings.botConfigured || busy === 'connect'}>{busy === 'connect' ? text('connecting') : text('connect')}</button> : <button className="admin-secondary-button" type="button" disabled={busy === 'disconnect'} onClick={() => void disconnect()}>{busy === 'disconnect' ? text('disconnecting') : text('disconnect')}</button>}
                <button className="admin-secondary-button" type="button" disabled={!connected || busy === 'test'} onClick={() => void sendTest()}>{busy === 'test' ? text('testing') : text('sendTest')}</button>
              </div>
            </form>
          </section>

          <aside className="admin-panel telegram-privacy-panel"><span>⌾</span><div><h2>{text('privacyTitle')}</h2><p>{text('privacyBody')}</p></div></aside>

          {staff.role === 'admin' ? (
            <section className="admin-panel telegram-operations-panel">
              <div className="telegram-section-heading telegram-section-heading--operations"><div><span className="admin-eyebrow">{text('operationsKicker')}</span><h2>{text('operationsTitle')}</h2><p>{text('operationsHelp')}</p></div><button className="admin-secondary-button" type="button" disabled={refreshing} onClick={() => void refreshOperationStatus()}>{refreshing ? text('refreshing') : `↻ ${text('refresh')}`}</button></div>
              <div className="telegram-operation-columns">
                <OperationColumn title={text('notifications')} filters={(['all', 'pending', 'sent', 'failed'] as NotificationFilter[])} selected={notificationFilter} onSelect={(value) => setNotificationFilter(value as NotificationFilter)} text={text}>
                  {filteredNotifications.length ? filteredNotifications.map((item) => (
                    <article className="telegram-job" key={item.id}>
                      <div className="telegram-job__heading"><span className={`telegram-job-status telegram-job-status--${item.status}`}>{notificationStatus(item.status)}</span><strong>{notificationType(item.type)}</strong></div>
                      <dl><div><dt>{text('staff')}</dt><dd>{item.staffDisplayName}</dd></div><div><dt>{text('attempts')}</dt><dd>{item.attempts}</dd></div><div><dt>{item.status === 'sent' ? text('delivered') : text('nextAttempt')}</dt><dd>{formatDate(item.sentAt ?? item.nextAttemptAt)}</dd></div></dl>
                      {item.errorMessage ? <p className="telegram-job-error">{item.errorMessage}</p> : null}
                      {item.status === 'failed' ? <button className="admin-secondary-button" type="button" disabled={busy === item.id} onClick={() => void retryNotification(item)}>{busy === item.id ? text('retrying') : `↻ ${text('retry')}`}</button> : null}
                    </article>
                  )) : <p className="telegram-empty">{text('noNotifications')}</p>}
                </OperationColumn>

                <OperationColumn title={text('banners')} filters={(['all', 'queued', 'generating', 'ready', 'failed'] as BannerFilter[])} selected={bannerFilter} onSelect={(value) => setBannerFilter(value as BannerFilter)} text={text}>
                  {filteredBanners.length ? filteredBanners.map((item) => (
                    <article className="telegram-job" key={item.id}>
                      <div className="telegram-job__heading"><span className={`telegram-job-status telegram-job-status--${item.status}`}>{bannerStatus(item.status)}</span><strong>{bannerType(item.type)}</strong></div>
                      <p className="telegram-job-game">{gameName(item.predictionGameId)}</p>
                      <dl><div><dt>{text('attempts')}</dt><dd>{item.processingAttempts}</dd></div><div><dt>{text('created')}</dt><dd>{formatDate(item.createdAt)}</dd></div></dl>
                      {item.errorMessage ? <p className="telegram-job-error">{item.errorMessage}</p> : null}
                      {item.status === 'failed' ? <button className="admin-secondary-button" type="button" disabled={busy === item.id} onClick={() => void retryBanner(item)}>{busy === item.id ? text('retrying') : `↻ ${text('retry')}`}</button> : null}
                    </article>
                  )) : <p className="telegram-empty">{text('noBanners')}</p>}
                </OperationColumn>
              </div>
            </section>
          ) : <section className="admin-panel telegram-admin-only"><span>⌾</span><p>{text('adminOnly')}</p></section>}
        </div>
      ) : null}
    </div>
  );
}

function OperationColumn({ title, filters, selected, onSelect, text, children }: {
  title: string;
  filters: string[];
  selected: string;
  onSelect: (value: string) => void;
  text: (key: Parameters<typeof telegramText>[1]) => string;
  children: React.ReactNode;
}) {
  return (
    <section className="telegram-operation-column">
      <div className="telegram-operation-column__top"><h3>{title}</h3><div className="telegram-filter-tabs">{filters.map((filter) => <button type="button" className={selected === filter ? 'is-active' : ''} onClick={() => onSelect(filter)} key={filter}>{text(filter as Parameters<typeof telegramText>[1])}</button>)}</div></div>
      <div className="telegram-job-list">{children}</div>
    </section>
  );
}
