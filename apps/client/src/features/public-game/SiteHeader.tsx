import { LanguageSwitcher, useI18n } from '../../i18n';

export function SiteHeader() {
  const { t } = useI18n();
  const homeHref = new URLSearchParams(window.location.search).get('preview') === '1'
    ? '/?preview=1'
    : '/';

  return (
    <header className="site-header">
      <a className="brand" href={homeHref} aria-label={t('brand.home')}>
        <img className="brand-logo" src="/assets/all-sport-logo.webp" alt="all sport" />
      </a>

      <div className="header-actions">
        <LanguageSwitcher />
      </div>
    </header>
  );
}
