import { sponsorPlacementKeys, type SponsorPlacementKey } from '@kickoff/shared';
import { LanguageSwitcher, placementTranslationKey, useI18n } from '../i18n';

const defaultPromotionPhone = '+251930004144';
const defaultPromotionPhoneDisplay = '+251 93 000 4144';

const sponsorSpots = [
  {
    number: 1,
    tier: 'Title',
    tierClass: 'title',
    placement: 'home_hero',
    nameKey: 'package.titleName',
    descriptionKey: 'package.titleDescription',
  },
  {
    number: 2,
    tier: 'Gold',
    tierClass: 'gold',
    placement: 'match_native_card',
    nameKey: 'package.goldFeaturedName',
    descriptionKey: 'package.goldFeaturedDescription',
  },
  {
    number: 3,
    tier: 'Gold',
    tierClass: 'gold',
    placement: 'prize_sponsor',
    nameKey: 'package.goldBottomName',
    descriptionKey: 'package.goldBottomDescription',
  },
  {
    number: 4,
    tier: 'Silver',
    tierClass: 'silver',
    placement: 'partner_rail',
    nameKey: 'package.silverVerticalName',
    descriptionKey: 'package.silverVerticalDescription',
  },
] as const;

function readPlacement(value: string | null): SponsorPlacementKey | null {
  return value && sponsorPlacementKeys.includes(value as SponsorPlacementKey)
    ? (value as SponsorPlacementKey)
    : null;
}

export function ContactPage() {
  const { t } = useI18n();
  const query = new URLSearchParams(window.location.search);
  const isSponsorInquiry = query.get('interest') === 'sponsorship';
  const placement = readPlacement(query.get('placement'));
  const selectedSpot = sponsorSpots.find((spot) => spot.placement === placement);
  const placementLabel = selectedSpot && placement ? t(placementTranslationKey(placement)) : null;
  const promotionPhone = import.meta.env.VITE_PROMOTION_PHONE?.trim() || defaultPromotionPhone;
  const promotionPhoneDisplay = promotionPhone === defaultPromotionPhone
    ? defaultPromotionPhoneDisplay
    : promotionPhone;
  const phoneDigits = promotionPhone.replace(/\D/g, '');
  const promotionTelegramUrl = import.meta.env.VITE_PROMOTION_TELEGRAM_URL?.trim()
    || `https://t.me/+${phoneDigits}`;

  return (
    <main className="contact-page">
      <LanguageSwitcher />
      <a className="back-link" href="/">← {t('contact.back')}</a>
      <section className="contact-card" aria-labelledby="contact-title">
        <p className="eyebrow">{t('contact.eyebrow')}</p>
        <h1 id="contact-title">{t('contact.title')}</h1>
        <p className="intro">
          {isSponsorInquiry && placementLabel
            ? t('contact.sourceDescription', { placement: placementLabel })
            : t('contact.defaultDescription')}
        </p>

        <div className="contact-actions" aria-label={t('contact.actionsAria')}>
          <a className="contact-action contact-action--call" href={`tel:${promotionPhone}`}>
            <span className="contact-action__icon" aria-hidden="true">☎</span>
            <span><small>{t('contact.callAction')}</small><strong>{promotionPhoneDisplay}</strong></span>
          </a>
          <a
            className="contact-action contact-action--telegram"
            href={promotionTelegramUrl}
            target="_blank"
            rel="noreferrer"
          >
            <span className="contact-action__icon" aria-hidden="true">➤</span>
            <span><small>{t('contact.telegramAction')}</small><strong>{promotionPhoneDisplay}</strong></span>
          </a>
        </div>

        <section className="package-overview" aria-labelledby="package-title">
          <p className="eyebrow">{t('contact.packagesEyebrow')}</p>
          <h2 id="package-title">{t('contact.packagesTitle')}</h2>
          <p>{t('contact.packagesIntro')}</p>

          <div className="trail-inclusion">
            <span aria-hidden="true">↔</span>
            <div>
              <strong>{t('contact.trailTitle')}</strong>
              <p>{t('contact.trailDescription')}</p>
            </div>
          </div>

          <div className="package-list" aria-label={t('contact.packagesAria')}>
            {sponsorSpots.map((spot) => {
              const selected = selectedSpot?.placement === spot.placement;
              return (
                <article
                  className={`package-card package-card--${spot.tierClass}${selected ? ' is-selected' : ''}`}
                  key={spot.number}
                >
                  <div className="package-card__topline">
                    <span>{t('contact.spotNumber', { number: spot.number })}</span>
                    <strong>{spot.tier}</strong>
                  </div>
                  {selected && <span className="package-card__selected">{t('contact.selectedSpot')}</span>}
                  <h3>{t(spot.nameKey)}</h3>
                  <p>{t(spot.descriptionKey)}</p>
                </article>
              );
            })}
          </div>
        </section>

        <div className="contact-closing">
          <strong>{t('contact.closingTitle')}</strong>
          <span>{t('contact.closingText')}</span>
        </div>
      </section>
    </main>
  );
}
