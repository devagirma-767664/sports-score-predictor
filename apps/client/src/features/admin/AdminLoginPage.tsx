import { type FormEvent, useState } from 'react';
import { LanguageSwitcher, useI18n } from '../../i18n';
import { adminText } from './admin.copy';

interface AdminLoginPageProps {
  error: string | null;
  onLogin: (email: string, password: string) => Promise<void>;
}

export function AdminLoginPage({ error, onLogin }: AdminLoginPageProps) {
  const { locale } = useI18n();
  const text = (key: Parameters<typeof adminText>[1]) => adminText(locale, key);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    try {
      await onLogin(email, password);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="admin-login-page">
      <section className="admin-login-brand" aria-label="all sport">
        <a href="/" className="admin-brand-link">
          <img src="/assets/all-sport-logo.webp" alt="all sport" />
        </a>
        <div>
          <span>{text('privateArea')}</span>
          <strong>{text('adminArea')}</strong>
        </div>
      </section>

      <section className="admin-login-card">
        <div className="admin-login-toolbar">
          <a href="/">← {text('publicSite')}</a>
          <LanguageSwitcher />
        </div>
        <div className="admin-login-heading">
          <span className="admin-login-access"><span aria-hidden="true">◆</span>{text('authorizedStaff')}</span>
          <span className="admin-eyebrow">{text('adminArea')}</span>
          <h1>{text('loginTitle')}</h1>
          <p>{text('loginIntro')}</p>
        </div>

        <form className="admin-login-form" onSubmit={submit}>
          <label>
            <span>{text('email')}</span>
            <input
              type="email"
              autoComplete="username"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </label>
          <label>
            <span>{text('password')}</span>
            <div className="admin-password-field">
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
              <button
                type="button"
                aria-pressed={showPassword}
                aria-label={showPassword ? text('hidePassword') : text('showPassword')}
                onClick={() => setShowPassword((current) => !current)}
              >
                {showPassword ? '⊘' : '◉'}
              </button>
            </div>
          </label>
          {error ? <p className="admin-form-error" role="alert" aria-live="polite">{error}</p> : null}
          <button className="admin-primary-button" type="submit" disabled={submitting}>
            {submitting ? text('signingIn') : text('signIn')}
          </button>
        </form>
        <p className="admin-secure-note"><span aria-hidden="true">●</span>{text('secureNote')}</p>
        <p className="admin-login-help">{text('loginHelp')}</p>
      </section>
    </main>
  );
}
