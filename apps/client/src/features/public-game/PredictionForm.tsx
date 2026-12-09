import {
  competitionRulesVersion,
  privacyNoticeVersion,
  type GuestPredictionReceipt,
  type PublicPredictionGame,
} from '@kickoff/shared';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useI18n, type TranslationKey } from '../../i18n';
import { PublicApiError, submitPrediction } from './public-game.api';
import { useCountdown } from './useCountdown';

interface PredictionFormProps {
  game: PublicPredictionGame;
  previewMode?: boolean;
}

function createSubmissionKey(): string {
  return crypto.randomUUID();
}

function errorKey(error: unknown): TranslationKey {
  if (!(error instanceof PublicApiError)) return 'prediction.error.generic';
  const keys: Record<string, TranslationKey> = {
    INVALID_PHONE_NUMBER: 'prediction.error.phone',
    INVALID_PREDICTION_INPUT: 'prediction.error.input',
    ALREADY_PREDICTED: 'prediction.error.duplicate',
    PREDICTIONS_CLOSED: 'prediction.error.closed',
    SUBMISSION_RETRY: 'prediction.error.retry',
    CONSENT_VERSION_OUTDATED: 'prediction.error.consent',
    PREDICTION_RATE_LIMITED: 'prediction.error.rateLimited',
    RATE_LIMIT_UNAVAILABLE: 'prediction.error.protectionUnavailable',
  };
  return keys[error.code] ?? 'prediction.error.generic';
}

function ScoreControl({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  const { t } = useI18n();
  return (
    <div className="score-control">
      <span className="score-label">{label}</span>
      <div className="score-stepper">
        <button
          type="button"
          onClick={() => onChange(Math.max(0, value - 1))}
          disabled={value === 0}
          aria-label={t('prediction.decrease', { team: label })}
        >
          −
        </button>
        <output aria-live="polite">{value}</output>
        <button
          type="button"
          onClick={() => onChange(Math.min(20, value + 1))}
          disabled={value === 20}
          aria-label={t('prediction.increase', { team: label })}
        >
          +
        </button>
      </div>
    </div>
  );
}

export function PredictionForm({ game, previewMode = false }: PredictionFormProps) {
  const { locale, t } = useI18n();
  const [homeScore, setHomeScore] = useState(0);
  const [awayScore, setAwayScore] = useState(0);
  const [participantName, setParticipantName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState<GuestPredictionReceipt | null>(null);
  const [submitError, setSubmitError] = useState<TranslationKey | null>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const submissionKey = useRef(createSubmissionKey());
  const deadline = useCountdown(game.predictionDeadlineAt);
  const homeTeam = locale === 'am' && game.match.homeTeam.nameAm
    ? game.match.homeTeam.nameAm
    : game.match.homeTeam.name;
  const awayTeam = locale === 'am' && game.match.awayTeam.nameAm
    ? game.match.awayTeam.nameAm
    : game.match.awayTeam.name;
  const isClosed = game.status !== 'published' || deadline.isExpired;

  function closeSuccess() {
    setReceipt(null);
    setHomeScore(0);
    setAwayScore(0);
    setParticipantName('');
    setPhoneNumber('');
    setSubmitError(null);
    submissionKey.current = createSubmissionKey();
    window.requestAnimationFrame(() => nameInput.current?.focus());
  }

  useEffect(() => {
    if (!receipt) return;
    const previousOverflow = document.body.style.overflow;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeSuccess();
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [receipt]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isClosed || submitting) return;
    setSubmitError(null);
    setSubmitting(true);
    try {
      const prediction = previewMode
        ? {
            id: 'preview-receipt',
            predictionGameId: game.id,
            participantName: participantName.trim(),
            homeScore,
            awayScore,
            submittedAt: new Date().toISOString(),
          }
        : await submitPrediction(
            game.id,
            {
              participantName,
              phoneNumber,
              homeScore,
              awayScore,
              acceptedRulesVersion: competitionRulesVersion,
              acceptedPrivacyVersion: privacyNoticeVersion,
            },
            submissionKey.current,
          );
      setReceipt(prediction);
    } catch (error) {
      setSubmitError(errorKey(error));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <section
        className="prediction-card"
        aria-labelledby="prediction-title"
        aria-hidden={receipt ? 'true' : undefined}
        inert={receipt ? true : undefined}
      >
        <p className="section-kicker">{t('prediction.freeEntry')}</p>
        <h2 id="prediction-title">{t('prediction.title')}</h2>
        <p className="section-intro">{t('prediction.intro')}</p>

        <form onSubmit={handleSubmit}>
          <fieldset className="score-fieldset" disabled={isClosed || submitting}>
            <legend>{t('prediction.chooseScore')}</legend>
            <div className="score-grid">
              <ScoreControl label={homeTeam} value={homeScore} onChange={setHomeScore} />
              <span className="score-divider">:</span>
              <ScoreControl label={awayTeam} value={awayScore} onChange={setAwayScore} />
            </div>
          </fieldset>

          <div className="identity-fields">
            <label>
              <span>{t('prediction.name')}</span>
              <input
                ref={nameInput}
                name="participantName"
                autoComplete="name"
                minLength={2}
                maxLength={80}
                required
                value={participantName}
                onChange={(event) => setParticipantName(event.target.value)}
                placeholder={t('prediction.namePlaceholder')}
                disabled={isClosed || submitting}
              />
            </label>
            <label>
              <span>{t('prediction.phone')}</span>
              <input
                name="phoneNumber"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                minLength={7}
                maxLength={32}
                required
                value={phoneNumber}
                onChange={(event) => setPhoneNumber(event.target.value)}
                placeholder="09•• ••• ••••"
                disabled={isClosed || submitting}
              />
            </label>
          </div>

          {submitError && <p className="form-message form-message--error" role="alert">{t(submitError)}</p>}
          {isClosed && <p className="form-message" role="status">{t('prediction.closedMessage')}</p>}

          <button className="submit-prediction" type="submit" disabled={isClosed || submitting}>
            <span>{submitting ? t('prediction.submitting') : t('prediction.submit')}</span>
            <span aria-hidden="true">→</span>
          </button>
        </form>
      </section>

      {receipt ? <div className="prediction-success-overlay">
        <section
          className="prediction-success prediction-success-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="prediction-success-title"
          aria-describedby="prediction-success-message"
        >
          <button className="prediction-success-close" type="button" autoFocus onClick={closeSuccess} aria-label={t('prediction.closeSuccess')}>×</button>
          <span className="success-icon" aria-hidden="true">✓</span>
          <p className="section-kicker">{t('prediction.received')}</p>
          <h2 id="prediction-success-title">{t('prediction.successTitle', { name: receipt.participantName })}</h2>
          <div className="receipt-score">
            <span>{homeTeam}</span>
            <strong>{receipt.homeScore} – {receipt.awayScore}</strong>
            <span>{awayTeam}</span>
          </div>
          <p id="prediction-success-message">{t('prediction.successMessage')}</p>
          <ul className="prediction-success-details">
            <li><span aria-hidden="true">1</span>{t('prediction.onePhoneNotice')}</li>
            <li><span aria-hidden="true">⌛</span>{t('prediction.selectionNotice')}</li>
            <li><span aria-hidden="true">☎</span>{t('prediction.keepPhone')}</li>
          </ul>
          <p className="prediction-another-phone">{t('prediction.anotherPhone')}</p>
          <button className="prediction-success-action" type="button" onClick={closeSuccess}>{t('prediction.closeSuccess')} <span aria-hidden="true">→</span></button>
        </section>
      </div> : null}
    </>
  );
}
