import type { BannerRenderSpec } from './banner-spec.js';

export interface BannerRenderJob {
  bannerId: string;
  predictionGameId: string;
  prizeWinnerId: string | null;
  processingAttempt: number;
  spec: BannerRenderSpec;
}

export interface BannerSponsorLogoAsset {
  sponsorId: string;
  body: Buffer;
}

/** Match crests are read from the configured private asset store by the worker. */
export interface BannerTeamCrestAssets {
  home: Buffer | null;
  away: Buffer | null;
}

export interface BannerRenderAssets {
  sponsorLogos: readonly BannerSponsorLogoAsset[];
  teamCrests?: BannerTeamCrestAssets;
}

export interface BannerRendererPort {
  render(spec: BannerRenderSpec, assets?: BannerRenderAssets): Promise<Buffer>;
}

export interface BannerStoragePort {
  readAsset(assetUrl: string, maximumBytes: number): Promise<Buffer>;
  writeBanner(input: {
    storageKey: string;
    body: Buffer;
    contentType: 'image/png';
    cacheControl: string;
  }): Promise<{ publicUrl: string }>;
}

export type BannerWorkerResult =
  | { kind: 'idle' }
  | { kind: 'ready'; bannerId: string; publicUrl: string }
  | { kind: 'failed'; bannerId: string; errorMessage: string };
