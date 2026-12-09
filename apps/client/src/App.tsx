import { useEffect } from 'react';
import { AdminApp } from './features/admin/AdminApp';
import { PublicHomePage } from './features/public-game/PublicHomePage';
import { LanguageProvider } from './i18n';
import { removeDisabledPreviewFlag } from './lib/demo-mode';
import { ContactPage } from './pages/ContactPage';

function AppContent() {
  if (window.location.pathname.startsWith('/admin')) {
    return <AdminApp />;
  }
  if (window.location.pathname === '/contact') {
    return <ContactPage />;
  }
  return <PublicHomePage />;
}

export default function App() {
  useEffect(() => {
    removeDisabledPreviewFlag();
  }, []);

  return (
    <LanguageProvider>
      <AppContent />
    </LanguageProvider>
  );
}

