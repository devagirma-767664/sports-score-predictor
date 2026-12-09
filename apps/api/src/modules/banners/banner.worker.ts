import { BannerRenderingError } from './banner-renderer.js';
import type { BannerWorkerRepository } from './banner-worker.repository.js';
import type { BannerRendererPort, BannerStoragePort, BannerWorkerResult } from './banner-worker.types.js';

const immutablePngCacheControl = 'public, max-age=31536000, immutable';
const maximumSponsorLogoBytes = 5 * 1_024 * 1_024;

export class BannerWorker {
  constructor(
    private readonly repository: BannerWorkerRepository,
    private readonly renderer: BannerRendererPort,
    private readonly storage: BannerStoragePort,
  ) {}

  async runOnce(): Promise<BannerWorkerResult> {
    const job = await this.repository.claimNext();
    if (!job) return { kind: 'idle' };
    try {
      const sponsorLogos = await Promise.all(job.spec.payload.sponsors.map(async (sponsor) => ({
        sponsorId: sponsor.sponsorId,
        body: await this.storage.readAsset(sponsor.logoUrl, maximumSponsorLogoBytes),
      })));
      const teamCrests = job.spec.type === 'winner_announcement'
        ? {
          home: await readOptionalTeamCrest(this.storage, job.spec.payload.homeTeamCrestUrl),
          away: await readOptionalTeamCrest(this.storage, job.spec.payload.awayTeamCrestUrl),
        }
        : undefined;
      const body = await this.renderer.render(job.spec, { sponsorLogos, teamCrests });
      const storageKey = createBannerStorageKey(job.predictionGameId, job.bannerId, job.spec.type);
      const stored = await this.storage.writeBanner({
        storageKey,
        body,
        contentType: 'image/png',
        cacheControl: immutablePngCacheControl,
      });
      if (!await this.repository.markReady(job.bannerId, storageKey, stored.publicUrl)) {
        throw new Error('The claimed banner changed before completion.');
      }
      return { kind: 'ready', bannerId: job.bannerId, publicUrl: stored.publicUrl };
    } catch (error) {
      const errorMessage = error instanceof BannerRenderingError
        ? error.safeMessage
        : 'Banner generation failed. Review the render payload and storage configuration.';
      if (!await this.repository.markFailed(job.bannerId, errorMessage.slice(0, 500))) throw error;
      return { kind: 'failed', bannerId: job.bannerId, errorMessage };
    }
  }
}

/** A missing legacy crest must never stop an announcement from being delivered. */
async function readOptionalTeamCrest(
  storage: BannerStoragePort,
  crestUrl: string | null,
): Promise<Buffer | null> {
  if (!crestUrl) return null;
  try {
    return await storage.readAsset(crestUrl, maximumSponsorLogoBytes);
  } catch {
    return null;
  }
}

export function createBannerStorageKey(gameId: string, bannerId: string, type: string): string {
  return `games/${gameId}/banners/${bannerId}/${type}-v1.png`;
}
