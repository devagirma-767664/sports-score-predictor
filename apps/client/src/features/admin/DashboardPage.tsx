import type { AdminFixtureSummary, AdminPredictionGame } from '@kickoff/shared';
import { useI18n } from '../../i18n';
import { adminText } from './admin.copy';

interface DashboardPageProps {
  games: AdminPredictionGame[];
  fixtures: AdminFixtureSummary[];
  preview: boolean;
  onOpenGames: () => void;
}

export function DashboardPage({ games, fixtures, preview, onOpenGames }: DashboardPageProps) {
  const { locale } = useI18n();
  const text = (key: Parameters<typeof adminText>[1]) => adminText(locale, key);
  const currentGame = games.find((game) => game.status === 'published');
  const dateLocale = locale === 'am' ? 'am-ET' : 'en-GB';
  const stats = [
    { label: text('totalGames'), value: games.length, tone: 'blue' },
    { label: text('openChallenges'), value: games.filter((game) => game.status === 'published').length, tone: 'cyan' },
    { label: text('draftGames'), value: games.filter((game) => game.status === 'draft').length, tone: 'gold' },
    { label: text('availableFixtures'), value: fixtures.filter((fixture) => fixture.status === 'scheduled').length, tone: 'silver' },
  ];

  return (
    <div className="admin-page-stack">
      <header className="admin-page-heading">
        <div>
          <span className="admin-eyebrow">{text('overviewKicker')}</span>
          <h1>{text('overviewTitle')}</h1>
          <p>{text('overviewIntro')}</p>
        </div>
        {preview ? <span className="admin-preview-badge">● {text('previewMode')}</span> : null}
      </header>

      <section className="admin-stat-grid" aria-label={text('dashboard')}>
        {stats.map((stat) => (
          <article className={`admin-stat-card admin-stat-card--${stat.tone}`} key={stat.label}>
            <span>{stat.label}</span>
            <strong>{stat.value.toLocaleString(dateLocale)}</strong>
          </article>
        ))}
      </section>

      <section className="admin-dashboard-grid">
        <article className="admin-panel admin-current-game">
          <div className="admin-panel-heading">
            <div>
              <span className="admin-eyebrow">{text('currentChallenge')}</span>
              <h2>{currentGame?.titleAm || currentGame?.title || text('noCurrentChallenge')}</h2>
            </div>
            {currentGame ? <span className="admin-status admin-status--published">{text('statusPublished')}</span> : null}
          </div>

          {currentGame ? (
            <>
              <div className="admin-matchup">
                <strong>{locale === 'am' ? currentGame.match.homeTeam.nameAm || currentGame.match.homeTeam.name : currentGame.match.homeTeam.name}</strong>
                <span>VS</span>
                <strong>{locale === 'am' ? currentGame.match.awayTeam.nameAm || currentGame.match.awayTeam.name : currentGame.match.awayTeam.name}</strong>
              </div>
              <dl className="admin-game-meta">
                <div><dt>{text('kickoff')}</dt><dd>{new Date(currentGame.match.kickoffAt).toLocaleString(dateLocale, { dateStyle: 'medium', timeStyle: 'short' })}</dd></div>
                <div><dt>{text('deadline')}</dt><dd>{new Date(currentGame.predictionDeadlineAt).toLocaleString(dateLocale, { dateStyle: 'medium', timeStyle: 'short' })}</dd></div>
              </dl>
            </>
          ) : <p className="admin-empty-copy">{text('noCurrentChallenge')}</p>}

          <button className="admin-secondary-button" type="button" onClick={onOpenGames}>{text('openGameManager')} →</button>
        </article>

        <article className="admin-panel admin-checklist">
          <div className="admin-panel-heading">
            <div>
              <span className="admin-eyebrow">01—04</span>
              <h2>{text('workflow')}</h2>
            </div>
          </div>
          <ol>
            <li><span>1</span><strong>{text('workflowFixture')}</strong></li>
            <li><span>2</span><strong>{text('workflowCopy')}</strong></li>
            <li><span>3</span><strong>{text('workflowSponsors')}</strong></li>
            <li><span>4</span><strong>{text('workflowPublish')}</strong></li>
          </ol>
        </article>
      </section>

      <section className="admin-panel admin-system-panel">
        <div className="admin-panel-heading">
          <div>
            <span className="admin-eyebrow">{text('systemStatus')}</span>
            <h2>{text('systemStatus')}</h2>
          </div>
        </div>
        <div className="admin-system-list">
          {[text('apiReady'), text('bannerReady'), text('telegramReady')].map((item) => (
            <span key={item}><i aria-hidden="true">✓</i>{item}</span>
          ))}
        </div>
      </section>
    </div>
  );
}
