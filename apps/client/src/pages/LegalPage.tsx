import { PublicFooter } from '../features/public-game/PublicFooter';
import { SiteHeader } from '../features/public-game/SiteHeader';
import { useI18n } from '../i18n';
import { legalDocument, type LegalDocumentKind } from './legal.copy';

export function LegalPage({ kind }: { kind: LegalDocumentKind }) {
  const { locale } = useI18n();
  const copy = legalDocument(locale, kind);

  return (
    <div className="public-page legal-page">
      <SiteHeader />
      <main className="legal-content">
        <a className="legal-back-link" href="/">← {copy.back}</a>

        <header className="legal-hero">
          <div>
            <p className="eyebrow">{copy.eyebrow}</p>
            <h1>{copy.title}</h1>
            <p>{copy.intro}</p>
          </div>
          <span>{copy.versionLabel}<strong>{copy.version}</strong></span>
        </header>

        <aside className="legal-review-note" role="note">
          <span aria-hidden="true">!</span>
          <div><strong>{copy.draftTitle}</strong><p>{copy.draftBody}</p></div>
        </aside>

        <div className="legal-layout">
          <nav className="legal-contents" aria-label={copy.contentsLabel}>
            <strong>{copy.contentsLabel}</strong>
            {copy.sections.map((section, index) => (
              <a key={section.title} href={`#legal-section-${index + 1}`}>
                <span>{`${index + 1}`.padStart(2, '0')}</span>{section.title}
              </a>
            ))}
          </nav>

          <article className="legal-document">
            {copy.sections.map((section, index) => (
              <section id={`legal-section-${index + 1}`} key={section.title}>
                <span>{`${index + 1}`.padStart(2, '0')}</span>
                <div>
                  <h2>{section.title}</h2>
                  {section.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
                  {section.bullets?.length ? (
                    <ul>{section.bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}</ul>
                  ) : null}
                </div>
              </section>
            ))}
          </article>
        </div>

        <section className="legal-contact-card">
          <span aria-hidden="true">?</span>
          <div><h2>{copy.questionsTitle}</h2><p>{copy.questionsBody}</p></div>
          <a href="/contact">{copy.contact} <span aria-hidden="true">→</span></a>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
