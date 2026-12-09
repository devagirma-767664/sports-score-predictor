import type { PublicPredictionGame, SponsorPlacementResponse } from '@kickoff/shared';
import { ChallengePartner } from '../../components/sponsors/SponsorPlacement';
import { useI18n } from '../../i18n';
import { useCountdown } from './useCountdown';

function teamLabel(
  locale: 'am' | 'en',
  team: PublicPredictionGame['match']['homeTeam'],
): string {
  return locale === 'am' && team.nameAm ? team.nameAm : team.name;
}

function TeamBadge({
  team,
  label,
}: {
  team: PublicPredictionGame['match']['homeTeam'];
  label: string;
}) {
  const initials = team.name
    .split(/\s+/u)
    .slice(0, 2)
    .map((part) => part[0])
    .join('');

  return (
    <div className="team">
      <div className="team-crest">
        {team.crestUrl ? <img src={team.crestUrl} alt="" /> : <span>{initials}</span>}
      </div>
      <strong>{label}</strong>
    </div>
  );
}

export function MatchHero({
  game,
  partner,
}: {
  game: PublicPredictionGame;
  partner: SponsorPlacementResponse;
}) {
  const { locale, t } = useI18n();
  const countdown = useCountdown(game.predictionDeadlineAt);
  const competition = locale === 'am' && game.match.competitionNameAm
    ? game.match.competitionNameAm
    : game.match.competitionName;
  const title = locale === 'am' && game.titleAm ? game.titleAm : game.title;
  const kickoff = new Intl.DateTimeFormat(locale === 'am' ? 'am-ET' : 'en-GB', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Africa/Addis_Ababa',
  }).format(new Date(game.match.kickoffAt));

  return (
    <section className="match-hero" aria-labelledby="match-title">
      <div className="match-hero-topline">
        <span className="competition-pill">{competition}</span>
        <span className={`game-state game-state--${game.status}`}>{t(`game.status.${game.status}`)}</span>
      </div>
      <p className="match-kicker">{t('game.weeklyChallenge')}</p>
      <h1 id="match-title">{title}</h1>

      <div className="teams-row">
        <TeamBadge team={game.match.homeTeam} label={teamLabel(locale, game.match.homeTeam)} />
        <div className="versus">
          <span>{t('game.versus')}</span>
          <small>{kickoff}</small>
        </div>
        <TeamBadge team={game.match.awayTeam} label={teamLabel(locale, game.match.awayTeam)} />
      </div>

      <div className="deadline-panel" aria-label={t('game.deadlineAria')}>
        <div>
          <span>{countdown.isExpired ? t('game.predictionsClosed') : t('game.predictionsCloseIn')}</span>
          {!countdown.isExpired && <strong>{t('game.submitEarly')}</strong>}
        </div>
        {!countdown.isExpired && (
          <div className="countdown" aria-live="polite">
            {([
              [countdown.days, t('time.days')],
              [countdown.hours, t('time.hours')],
              [countdown.minutes, t('time.minutes')],
              [countdown.seconds, t('time.seconds')],
            ] as const).map(([value, label]) => (
              <span className="countdown-unit" key={label}>
                <strong>{String(value).padStart(2, '0')}</strong>
                <small>{label}</small>
              </span>
            ))}
          </div>
        )}
      </div>

      <ChallengePartner response={partner} />
    </section>
  );
}
