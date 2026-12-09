import type { StaffAccount } from '@kickoff/shared';
import { useEffect, useState } from 'react';
import { useI18n } from '../../i18n';
import { isDemoModeEnabled } from '../../lib/demo-mode';
import { AdminApiError, fetchCurrentStaff, loginStaff, logoutStaff } from './admin.api';
import { adminText } from './admin.copy';
import { previewStaff } from './admin.preview';
import { AdminLoginPage } from './AdminLoginPage';
import { AdminWorkspace } from './AdminWorkspace';

export function AdminApp() {
  const { locale } = useI18n();
  const preview = isDemoModeEnabled();
  const [staff, setStaff] = useState<StaffAccount | null>(preview ? previewStaff : null);
  const [checking, setChecking] = useState(!preview);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const previousTitle = document.title;
    document.title = 'all sport — Admin Workspace';
    return () => { document.title = previousTitle; };
  }, []);

  useEffect(() => {
    if (preview) return;
    const controller = new AbortController();
    fetchCurrentStaff(controller.signal)
      .then((account) => setStaff(account))
      .catch((caught) => {
        if ((caught as Error).name === 'AbortError') return;
        if (!(caught instanceof AdminApiError) || caught.status !== 401) {
          setError(adminText(locale, 'sessionError'));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setChecking(false);
      });
    return () => controller.abort();
  }, [locale, preview]);

  async function handleLogin(email: string, password: string) {
    setError(null);
    try {
      setStaff(preview ? previewStaff : await loginStaff(email, password));
    } catch (caught) {
      const key = caught instanceof AdminApiError && caught.code === 'AUTH_RATE_LIMITED'
        ? 'loginRateLimited'
        : caught instanceof AdminApiError && caught.code === 'RATE_LIMIT_UNAVAILABLE'
          ? 'loginProtectionUnavailable'
          : 'loginError';
      setError(adminText(locale, key));
    }
  }

  async function handleLogout() {
    if (!preview) await logoutStaff().catch(() => undefined);
    setStaff(null);
  }

  if (checking) {
    return (
      <main className="admin-session-loading">
        <img src="/assets/all-sport-logo.webp" alt="all sport" />
        <span className="admin-loader" />
        <p>{adminText(locale, 'loading')}</p>
      </main>
    );
  }

  if (!staff) return <AdminLoginPage error={error} onLogin={handleLogin} />;
  return <AdminWorkspace staff={staff} preview={preview} onLogout={handleLogout} />;
}
