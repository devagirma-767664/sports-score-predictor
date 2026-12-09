import type { SponsorPlacementResponse, SponsorSlot } from '@kickoff/shared';
import { useEffect, useRef, type ReactNode, type RefObject } from 'react';
import { recordSponsorEvent } from '../../features/public-game/public-game.api';
import { placementTranslationKey, useI18n } from '../../i18n';

interface SponsorPlacementProps {
  response: SponsorPlacementResponse;
  label?: string;
}

function SponsorContent({ item }: { item: SponsorSlot }) {
  const { t } = useI18n();

  return (
    <>
      <span className="sponsor-disclosure">{t('sponsor.sponsored')}</span>
      {item.creativeUrl ? (
        <img className="sponsor-creative" src={item.creativeUrl} alt={`${item.sponsorName} advertisement`} />
      ) : (
        <>
          <img className="sponsor-logo" src={item.logoUrl} alt={item.altText} />
          <span className="sponsor-name">{item.sponsorName}</span>
          <span className="sponsor-description">{item.sponsorDescription}</span>
        </>
      )}
    </>
  );
}

function SponsorItem({
  item,
  className = '',
  children,
}: {
  item: SponsorSlot;
  className?: string;
  children?: ReactNode;
}) {
  const itemRef = useRef<HTMLAnchorElement | HTMLDivElement>(null);

  useEffect(() => {
    const element = itemRef.current;
    if (!element || item.impressionId.startsWith('preview-')) return;
    let reported = false;
    const observer = new IntersectionObserver(([entry]) => {
      if (!reported && entry?.isIntersecting && entry.intersectionRatio >= 0.5) {
        reported = true;
        recordSponsorEvent('impression', item.impressionId);
        observer.disconnect();
      }
    }, { threshold: 0.5 });
    observer.observe(element);
    return () => observer.disconnect();
  }, [item.impressionId]);

  const content = children ?? <SponsorContent item={item} />;
  const itemClassName = `sponsor-item sponsor-item--active ${className}`.trim();
  return item.destinationUrl ? (
    <a
      ref={itemRef as RefObject<HTMLAnchorElement>}
      className={itemClassName}
      href={item.destinationUrl}
      target="_blank"
      rel="noreferrer sponsored"
      onClick={() => recordSponsorEvent('click', item.impressionId)}
    >
      {content}
    </a>
  ) : (
    <div ref={itemRef as RefObject<HTMLDivElement>} className={itemClassName}>
      {content}
    </div>
  );
}

export function ChallengePartner({ response }: { response: SponsorPlacementResponse }) {
  const { t } = useI18n();
  const item = response.items[0];
  if (!item) return null;

  if (item.kind === 'house_promotion') {
    return (
      <a className="challenge-partner challenge-partner--available" href={item.destinationUrl}>
        <span>{t('sponsor.broughtToYouBy')}</span>
        <strong>{t(item.headlineKey)}</strong>
        <i aria-hidden="true">→</i>
      </a>
    );
  }

  return (
    <SponsorItem item={item} className="challenge-partner">
      <span className="challenge-partner__label">{t('sponsor.broughtToYouBy')}</span>
      {item.creativeUrl ? <img className="challenge-partner__creative" src={item.creativeUrl} alt={`${item.sponsorName} advertisement`} /> : <img className="challenge-partner__logo" src={item.logoUrl} alt={item.altText} />}
      <strong className={item.creativeUrl ? 'visually-hidden' : 'challenge-partner__name'}>{item.sponsorName}</strong>
    </SponsorItem>
  );
}

export function SponsorPlacement({ response, label }: SponsorPlacementProps) {
  const { t } = useI18n();
  if (response.items.length === 0) return null;

  const placementLabel = t(placementTranslationKey(response.placement));

  const renderItem = (
    item: SponsorPlacementResponse['items'][number],
    key = item.kind === 'house_promotion'
      ? `available-${item.slotIndex}`
      : item.impressionId,
  ) => {
    if (item.kind === 'house_promotion') {
      return (
        <a
          className="sponsor-item sponsor-item--available"
          href={item.destinationUrl}
          key={key}
          aria-label={t('sponsor.advertiseIn', { placement: placementLabel })}
        >
          <span className="sponsor-availability">{t('sponsor.sponsorThisSpot')}</span>
          <strong>{t(item.headlineKey)}</strong>
          <span>{t(item.descriptionKey)}</span>
          <span className="sponsor-cta">{t(item.callToActionKey)} <span aria-hidden="true">→</span></span>
        </a>
      );
    }

    return <SponsorItem item={item} key={key} />;
  };

  const renderTrailCopy = (
    item: SponsorPlacementResponse['items'][number],
    key: string,
  ) => {
    if (item.kind === 'house_promotion') {
      return (
        <div className="sponsor-item sponsor-item--available" key={key} aria-hidden="true">
          <span className="sponsor-availability">{t('sponsor.sponsorThisSpot')}</span>
          <strong>{t(item.headlineKey)}</strong>
          <span>{t(item.descriptionKey)}</span>
          <span className="sponsor-cta">{t(item.callToActionKey)} <span aria-hidden="true">→</span></span>
        </div>
      );
    }

    return (
      <div className="sponsor-item sponsor-item--active" key={key} aria-hidden="true">
        <SponsorContent item={item} />
      </div>
    );
  };

  const items = response.items.map((item, index) => renderItem(item, `primary-${index}`));
  const trailLength = Math.max(3, response.items.length);
  const trailItems = Array.from(
    { length: trailLength },
    (_, index) => response.items[index % response.items.length]!,
  );

  return (
    <aside
      className={`sponsor-placement sponsor-placement--${response.placement}`}
      aria-label={label ?? t('sponsor.aria')}
      data-placement={response.placement}
    >
      {response.placement === 'partner_strip' ? (
        <div className="sponsor-marquee-track">
          <div className="sponsor-marquee-group">
            {trailItems.map((item, index) => (
              index < response.items.length
                ? renderItem(item, `trail-primary-${index}`)
                : renderTrailCopy(item, `trail-filler-${index}`)
            ))}
          </div>
          <div className="sponsor-marquee-group" aria-hidden="true">
            {trailItems.map((item, index) => renderTrailCopy(item, `trail-copy-${index}`))}
          </div>
        </div>
      ) : items}
    </aside>
  );
}
