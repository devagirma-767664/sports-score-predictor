import { useI18n } from '../../i18n';

export function PublicFooter() {
  const { t } = useI18n();

  return (
    <footer className="site-footer">
      <div className="footer-brand">
        <img src="/assets/all-sport-logo.webp" alt="all sport" />
        <span><small>{t('footer.byRadio')}</small></span>
      </div>
      <nav className="footer-links" aria-label={t('brand.home')}>
        <a className="footer-links__primary" href="/contact">{t('footer.sponsorWithUs')} <span aria-hidden="true">→</span></a>
      </nav>
      <p>{t('footer.disclaimer')}</p>
    </footer>
  );
}
