export function shouldUseDemoMode(input: {
  development: boolean;
  configured: boolean;
  portfolioPreview?: boolean;
  search: string;
}): boolean {
  return ((input.development && input.configured) || input.portfolioPreview === true)
    && new URLSearchParams(input.search).get('preview') === '1';
}

/**
 * A URL alone must never select mock data. The portfolio build can explicitly
 * enable a sample-only walkthrough without enabling it for operational builds.
 */
export function isDemoModeEnabled(search = window.location.search): boolean {
  return shouldUseDemoMode({
    development: import.meta.env.DEV,
    configured: import.meta.env.VITE_ENABLE_DEMO_MODE === 'true',
    portfolioPreview: import.meta.env.VITE_PORTFOLIO_PREVIEW_MODE === 'true',
    search,
  });
}

export function removeDisabledPreviewFlag(): void {
  if (isDemoModeEnabled()) return;
  const url = new URL(window.location.href);
  if (!url.searchParams.has('preview')) return;
  url.searchParams.delete('preview');
  window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
}
